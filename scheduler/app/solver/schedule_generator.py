from calendar import monthrange
from datetime import date, timedelta
from ortools.sat.python import cp_model
from app.models.input_models import GenerateRequest
from app.models.output_models import DayAssignment, GenerateResponse
from app.solver.hard_constraints import add_hard_constraints
from app.validation.feasibility import validate_roster
from app.validation.input_validator import validate_input

def generate_schedule(request: GenerateRequest) -> GenerateResponse:
    errors = validate_input(request)
    if errors:
        return GenerateResponse(status="invalid_input", message="Resolve the input validation issues before generating.", validation_errors=errors)
    active = [m for m in request.members if m.active]
    first = date(request.year, request.month, 1)
    dates = [first + timedelta(days=i) for i in range(monthrange(request.year, request.month)[1])]
    model = cp_model.CpModel()
    l1 = {(p, d): model.new_bool_var(f"l1_{p}_{d}") for p in range(len(active)) for d in range(len(dates))}
    l2 = {(p, d): model.new_bool_var(f"l2_{p}_{d}") for p in range(len(active)) for d in range(len(dates))}
    add_hard_constraints(model, request, l1, l2, dates, active)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = request.time_limit_seconds
    solver.parameters.num_search_workers = 8
    status = solver.solve(model)
    status_name = solver.status_name(status)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        is_unknown = status == cp_model.UNKNOWN
        return GenerateResponse(status="timeout" if is_unknown else "infeasible", solver_status=status_name,
            message=("No valid roster was established within the time limit. Try a longer limit or review the constraints." if is_unknown else "No schedule satisfies all hard constraints. Review quotas, leave, and recovery restrictions."))
    assignments: dict[date, tuple[str, str]] = {}
    output: list[DayAssignment] = []
    for d, day in enumerate(dates):
        p1 = next(p for p in range(len(active)) if solver.value(l1[p, d]))
        p2 = next(p for p in range(len(active)) if solver.value(l2[p, d]))
        assignments[day] = (active[p1].id, active[p2].id)
        output.append(DayAssignment(date=day, weekday=day.strftime("%A"), l1=active[p1].name, l2=active[p2].name, weekend=day.weekday() in request.weekend_weekdays))
    violations = validate_roster(request, assignments)
    if violations:
        return GenerateResponse(status="internal_validation_error", solver_status=status_name, message="The independent hard-constraint check rejected the solver result.", hard_constraint_violations=violations)
    # This phase solves feasibility only; avoid presenting CP-SAT's OPTIMAL
    # feasibility status as a claim that the roster's quality is optimized.
    return GenerateResponse(status="valid", solver_status="FEASIBLE", message="A valid roster was generated and independently checked.", days=output)

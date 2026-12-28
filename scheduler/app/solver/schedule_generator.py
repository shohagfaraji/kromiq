from calendar import monthrange
from datetime import date, timedelta
from time import monotonic
from ortools.sat.python import cp_model
from app.models.input_models import GenerateRequest
from app.models.output_models import DayAssignment, GenerateResponse
from app.solver.hard_constraints import add_hard_constraints
from app.validation.feasibility import validate_roster
from app.validation.input_validator import validate_input
from app.solver.objectives import add_l1_spacing_objective, add_leave_proximity_objective
from app.scoring.penalty_calculator import score_roster
from app.scoring.workload_analyzer import analyze_workload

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
    spacing_objective = add_l1_spacing_objective(model, l1, dates, active)
    leave_objective = add_leave_proximity_objective(model, request, l1, l2, dates, active)

    started = monotonic()
    model.minimize(spacing_objective)
    spacing_solver = cp_model.CpSolver()
    spacing_solver.parameters.max_time_in_seconds = request.time_limit_seconds
    spacing_solver.parameters.num_search_workers = 8
    spacing_status = spacing_solver.solve(model)
    if spacing_status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        is_unknown = spacing_status == cp_model.UNKNOWN
        return GenerateResponse(status="timeout" if is_unknown else "infeasible", solver_status=spacing_solver.status_name(spacing_status),
            message=("No valid roster was established within the time limit. Try a longer limit or review the constraints." if is_unknown else "No schedule satisfies all hard constraints. Review quotas, leave, and recovery restrictions."))

    selected_solver = spacing_solver
    fully_optimal = spacing_status == cp_model.OPTIMAL
    if not isinstance(leave_objective, int):
        spacing_value = spacing_solver.value(spacing_objective)
        model.add(spacing_objective == spacing_value)
        for variables in (l1, l2):
            for variable in variables.values():
                model.add_hint(variable, spacing_solver.value(variable))
        remaining = request.time_limit_seconds - (monotonic() - started)
        if remaining > 0.05:
            model.minimize(leave_objective)
            leave_solver = cp_model.CpSolver()
            leave_solver.parameters.max_time_in_seconds = remaining
            leave_solver.parameters.num_search_workers = 8
            leave_status = leave_solver.solve(model)
            if leave_status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                selected_solver = leave_solver
                fully_optimal = fully_optimal and leave_status == cp_model.OPTIMAL
            else:
                fully_optimal = False
        else:
            fully_optimal = False
    status_name = "OPTIMAL" if fully_optimal else "FEASIBLE"
    assignments: dict[date, tuple[str, str]] = {}
    output: list[DayAssignment] = []
    for d, day in enumerate(dates):
        p1 = next(p for p in range(len(active)) if selected_solver.value(l1[p, d]))
        p2 = next(p for p in range(len(active)) if selected_solver.value(l2[p, d]))
        assignments[day] = (active[p1].id, active[p2].id)
        output.append(DayAssignment(date=day, weekday=day.strftime("%A"), l1=active[p1].name, l2=active[p2].name, weekend=day.weekday() in request.weekend_weekdays))
    violations = validate_roster(request, assignments)
    if violations:
        return GenerateResponse(status="internal_validation_error", solver_status=status_name, message="The independent hard-constraint check rejected the solver result.", hard_constraint_violations=violations)
    penalties = score_roster(request, assignments)
    workloads = analyze_workload(request, assignments)
    return GenerateResponse(status="valid", solver_status=status_name,
        message="A valid roster was generated, independently checked, and scored.", days=output, penalties=penalties,
        quality_optimality_proven=fully_optimal, workloads=workloads)

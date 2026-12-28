from datetime import date, timedelta
from app.models.input_models import GenerateRequest, Member, PreviousAssignment
from app.solver.schedule_generator import generate_schedule
from app.validation.feasibility import validate_roster
from app.validation.input_validator import validate_input

def request_28():
    # February 2027 has 28 days and 8 Fri/Sat slots. Quotas spread exactly.
    members = []
    for i in range(14):
        members.append(Member(id=f'p{i}', name=f'Person {i}', l1_quota=2, l2_quota=2, weekend_quota=1 if i < 8 else 0))
    return GenerateRequest(year=2027, month=2, members=members)

def test_global_quota_mismatch_blocks_generation():
    req = request_28()
    req.members[0].l1_quota = 1
    assert any('L1 quotas total' in error for error in validate_input(req))
    assert generate_schedule(req).status == 'invalid_input'

def test_l2_global_quota_mismatch_blocks_generation():
    req = request_28()
    req.members[0].l2_quota = 1
    assert any('L2 quotas total' in error for error in validate_input(req))
    assert generate_schedule(req).status == 'invalid_input'

def test_solver_output_passes_independent_hard_rule_validation():
    req = request_28()
    result = generate_schedule(req)
    assert result.status == 'valid', result.message + str(result.validation_errors)
    by_name = {m.name: m.id for m in req.members}
    assignments = {d.date: (by_name[d.l1], by_name[d.l2]) for d in result.days}
    assert validate_roster(req, assignments) == []
    assert len(result.days) == 28
    assert result.penalties is not None
    assert result.penalties.total == result.penalties.l1_spacing.penalty + result.penalties.leave_proximity.penalty
    assert isinstance(result.quality_optimality_proven, bool)
    assert len(result.workloads) == 14
    assert all(person.l1_count == person.l1_quota for person in result.workloads)
    assert all(person.l2_count == person.l2_quota for person in result.workloads)
    assert sum(person.combined_assignments for person in result.workloads) == 56

def test_weekend_recovery_checks_actual_tuesday_and_wednesday():
    # A Saturday Feb 7 L1 blocks Tuesday Feb 10 and Wednesday Feb 11.
    req = request_28()
    person = req.members[0]
    assignments = {}
    start = date(2027, 2, 1)
    for i in range(28):
        day = start + timedelta(days=i)
        assignments[day] = (req.members[i % 14].id, req.members[(i + 1) % 14].id)
    assignments[date(2027, 2, 6)] = (person.id, req.members[1].id)
    assignments[date(2027, 2, 9)] = (person.id, req.members[2].id)
    issues = validate_roster(req, assignments)
    assert any('weekend recovery' in issue and '2027-02-09' in issue for issue in issues)

def test_previous_month_weekend_recovery_is_enforced():
    req = request_28()
    req.previous_assignments = [PreviousAssignment(date=date(2027, 1, 30), l1='p0')]
    assert any('Previous assignment' not in x for x in validate_input(req)) is False
    # Jan 30 is Saturday; Feb 2 and 3 are the following Tuesday/Wednesday.
    from app.solver.hard_constraints import add_hard_constraints
    from ortools.sat.python import cp_model
    model = cp_model.CpModel()
    days = [date(2027,2,1) + timedelta(days=i) for i in range(28)]
    active = req.members
    l1={(p,d):model.new_bool_var(f'a{p}_{d}') for p in range(14) for d in range(28)}
    l2={(p,d):model.new_bool_var(f'b{p}_{d}') for p in range(14) for d in range(28)}
    add_hard_constraints(model, req, l1, l2, days, active)
    model.add(l1[0, 1] == 1)  # p0 on Tue Feb 2 contradicts Jan 30 weekend recovery.
    solver = cp_model.CpSolver()
    assert solver.solve(model) == cp_model.INFEASIBLE

def test_leave_and_same_day_double_assignment_are_rejected():
    req = request_28()
    req.members[0].leave_dates = [date(2027, 2, 1)]
    assignments = {date(2027, 2, 1): ('p0', 'p0')}
    issues = validate_roster(req, assignments)
    assert any('on leave (H3)' in issue for issue in issues)
    assert any('same person' in issue and 'H4' in issue for issue in issues)

def test_consecutive_same_and_cross_duty_assignments_are_rejected():
    req = request_28()
    assignments = {
        date(2027, 2, 1): ('p0', 'p1'),
        date(2027, 2, 2): ('p0', 'p1'),
        date(2027, 2, 3): ('p2', 'p0'),
    }
    issues = validate_roster(req, assignments)
    assert any('consecutive duties (H5–H7)' in issue for issue in issues)

def test_immediate_previous_month_boundary_blocks_both_duty_types():
    req = request_28()
    req.previous_assignments = [PreviousAssignment(date=date(2027, 1, 31), l1='p0')]
    assignments = {date(2027, 2, 1): ('p1', 'p0')}
    issues = validate_roster(req, assignments)
    assert any('previous-month consecutive-duty boundary (H12)' in issue for issue in issues)

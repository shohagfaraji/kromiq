from datetime import date, timedelta
from app.models.input_models import GenerateRequest

def validate_roster(request: GenerateRequest, assignments: dict[date, tuple[str, str]]) -> list[str]:
    """Independently validate every hard rule before returning solver output."""
    errors: list[str] = []
    active = [m for m in request.members if m.active]
    members = {m.id: m for m in active}
    first = date(request.year, request.month, 1)
    from calendar import monthrange
    dates = [first + timedelta(days=i) for i in range(monthrange(request.year, request.month)[1])]
    previous = {item.date: item for item in request.previous_assignments}
    counts = {m.id: 0 for m in active}
    weekends = {m.id: 0 for m in active}
    l2_counts = {m.id: 0 for m in active}
    for day in dates:
        if day not in assignments:
            errors.append(f"{day}: assignment is missing.")
            continue
        p1, p2 = assignments[day]
        if p1 not in members or p2 not in members:
            errors.append(f"{day}: unknown or inactive assignee.")
            continue
        if p1 == p2: errors.append(f"{day}: same person is assigned to L1 and L2 (H4).")
        for person in (p1, p2):
            if day in members[person].leave_dates: errors.append(f"{day}: {members[person].name} is on leave (H3).")
        counts[p1] += 1
        l2_counts[p2] += 1
        if day.weekday() in request.weekend_weekdays: weekends[p1] += 1
        prior = assignments.get(day - timedelta(days=1))
        if prior and (p1 in prior or p2 in prior): errors.append(f"{day}: {members[p1 if p1 in prior else p2].name} has consecutive duties (H5–H7).")
        elif day - timedelta(days=1) in previous:
            prev = previous[day - timedelta(days=1)]
            if p1 in (prev.l1, prev.l2) or p2 in (prev.l1, prev.l2): errors.append(f"{day}: assignment violates previous-month consecutive-duty boundary (H12).")
    for m in active:
        if counts[m.id] != m.l1_quota: errors.append(f"{m.name}: L1 total {counts[m.id]} does not match quota {m.l1_quota} (H8).")
        if weekends[m.id] != m.weekend_quota: errors.append(f"{m.name}: weekend total {weekends[m.id]} does not match quota {m.weekend_quota} (H9).")
        if l2_counts[m.id] != m.l2_quota: errors.append(f"{m.name}: L2 total {l2_counts[m.id]} does not match quota {m.l2_quota}.")
        if m.l2_minimum is not None and l2_counts[m.id] < m.l2_minimum: errors.append(f"{m.name}: L2 total is below minimum {m.l2_minimum}.")
        if m.l2_maximum is not None and l2_counts[m.id] > m.l2_maximum: errors.append(f"{m.name}: L2 total exceeds maximum {m.l2_maximum}.")
    for day, (person, _) in assignments.items():
        if day.weekday() not in request.weekend_weekdays: continue
        for offset in range(1, 6):
            recovery = day + timedelta(days=offset)
            if recovery.weekday() in (1, 2) and recovery in assignments and person in assignments[recovery]: errors.append(f"{recovery}: {members[person].name} violates weekend recovery from {day} (H11).")
    for item in request.previous_assignments:
        if item.l1 is None: continue
        for offset in range(1, 6):
            recovery = item.date + timedelta(days=offset)
            if item.date.weekday() in request.weekend_weekdays and recovery.weekday() in (1, 2) and recovery in assignments and item.l1 in assignments[recovery]: errors.append(f"{recovery}: {members[item.l1].name} violates previous-month weekend recovery from {item.date} (H11).")
    return errors

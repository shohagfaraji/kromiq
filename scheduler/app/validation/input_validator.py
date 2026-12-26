from calendar import monthrange
from datetime import date, timedelta
from app.models.input_models import GenerateRequest

def validate_input(request: GenerateRequest) -> list[str]:
    days = monthrange(request.year, request.month)[1]
    start = date(request.year, request.month, 1)
    calendar = [start + timedelta(days=i) for i in range(days)]
    weekend_dates = [d for d in calendar if d.weekday() in request.weekend_weekdays]
    active = [m for m in request.members if m.active]
    errors: list[str] = []
    if sum(m.l1_quota for m in active) != days:
        errors.append(f"L1 quotas total {sum(m.l1_quota for m in active)}, but {days} daily L1 slots must be covered exactly.")
    if sum(m.l2_quota for m in active) != days:
        errors.append(f"L2 quotas total {sum(m.l2_quota for m in active)}, but {days} daily L2 slots must be covered exactly.")
    if sum(m.weekend_quota for m in active) != len(weekend_dates):
        errors.append(f"Weekend quotas total {sum(m.weekend_quota for m in active)}, but there are {len(weekend_dates)} weekend L1 slots. Exact quotas must cover every weekend date.")
    ids = {m.id for m in active}
    for m in active:
        available_dates = sum(day not in m.leave_dates for day in calendar)
        if m.l1_quota > available_dates:
            errors.append(f"{m.name}: L1 quota exceeds available non-leave dates.")
        if m.l2_quota > available_dates:
            errors.append(f"{m.name}: L2 quota exceeds available non-leave dates.")
        if m.weekend_quota > sum(d not in m.leave_dates for d in weekend_dates):
            errors.append(f"{m.name}: weekend quota exceeds available weekend dates after leave.")
        if m.l2_minimum is not None and m.l2_maximum is not None and m.l2_minimum > m.l2_maximum:
            errors.append(f"{m.name}: L2 minimum is greater than L2 maximum.")
    for previous in request.previous_assignments:
        for person_id in (previous.l1, previous.l2):
            if person_id is not None and person_id not in ids:
                errors.append(f"Previous assignment on {previous.date} refers to unknown or inactive member ID '{person_id}'.")
    return errors

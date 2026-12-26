from datetime import date, timedelta
from ortools.sat.python import cp_model
from app.models.input_models import GenerateRequest

def add_hard_constraints(model: cp_model.CpModel, request: GenerateRequest, l1, l2, dates: list[date], active):
    """Add H1–H12 using one Boolean per active person, day, and duty."""
    by_id = {m.id: i for i, m in enumerate(active)}
    n, count = len(active), len(dates)
    weekend_set = set(request.weekend_weekdays)
    previous = {item.date: item for item in request.previous_assignments}
    for d in range(count):
        model.add(sum(l1[p, d] for p in range(n)) == 1)  # H1
        model.add(sum(l2[p, d] for p in range(n)) == 1)  # H2
        for p, member in enumerate(active):
            if dates[d] in member.leave_dates:
                model.add(l1[p, d] == 0)  # H3
                model.add(l2[p, d] == 0)
            model.add(l1[p, d] + l2[p, d] <= 1)  # H4
            if d + 1 < count:
                model.add(l1[p, d] + l1[p, d + 1] <= 1)  # H5
                model.add(l2[p, d] + l2[p, d + 1] <= 1)  # H6
                model.add(l1[p, d] + l2[p, d + 1] <= 1)  # H7
                model.add(l2[p, d] + l1[p, d + 1] <= 1)
            # Previous-month final assignments participate in the first-day boundary.
            prev = previous.get(dates[d] - timedelta(days=1))
            if d == 0 and prev:
                if prev.l1 == member.id:
                    model.add(l1[p, d] == 0)
                    model.add(l2[p, d] == 0)
                if prev.l2 == member.id:
                    model.add(l1[p, d] == 0)
                    model.add(l2[p, d] == 0)
            # H11: a weekend L1 blocks the next Tuesday and Wednesday,
            # calculated by actual dates (offsets differ for Friday/Saturday).
            if dates[d].weekday() in weekend_set:
                for future in dates[d] + timedelta(days=1), dates[d] + timedelta(days=2), dates[d] + timedelta(days=3), dates[d] + timedelta(days=4), dates[d] + timedelta(days=5):
                    if future.weekday() not in (1, 2):
                        continue
                    recovery_idx = next((j for j, day in enumerate(dates) if day == future), None)
                    if recovery_idx is not None:
                        model.add(l1[p, d] + l1[p, recovery_idx] <= 1)
                        model.add(l1[p, d] + l2[p, recovery_idx] <= 1)
            for prior_day, prior in previous.items():
                if prior.l1 == member.id and prior_day.weekday() in weekend_set and dates[d] in (prior_day + timedelta(days=1), prior_day + timedelta(days=2), prior_day + timedelta(days=3), prior_day + timedelta(days=4), prior_day + timedelta(days=5)) and dates[d].weekday() in (1, 2):
                    model.add(l1[p, d] == 0)
                    model.add(l2[p, d] == 0)
    for p, member in enumerate(active):
        model.add(sum(l1[p, d] for d in range(count)) == member.l1_quota)  # H8
        model.add(sum(l2[p, d] for d in range(count)) == member.l2_quota)  # H2 exact L2 quota
        weekend_indices = [d for d, day in enumerate(dates) if day.weekday() in weekend_set]
        model.add(sum(l1[p, d] for d in weekend_indices) == member.weekend_quota)  # H9/H10
        if member.l2_minimum is not None:
            model.add(sum(l2[p, d] for d in range(count)) >= member.l2_minimum)
        if member.l2_maximum is not None:
            model.add(sum(l2[p, d] for d in range(count)) <= member.l2_maximum)

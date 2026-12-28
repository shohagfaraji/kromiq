from datetime import date, timedelta
from app.models.input_models import GenerateRequest


def analyze_workload(request: GenerateRequest, assignments: dict[date, tuple[str, str]]) -> list[dict]:
    """Summarize each active member's assignment counts and spacing."""
    first = date(request.year, request.month, 1)
    day_count = (date(request.year + (request.month == 12), request.month % 12 + 1, 1) - first).days
    dates = [first + timedelta(days=offset) for offset in range(day_count)]
    results = []
    for member in request.members:
        if not member.active:
            continue
        l1_dates = [day for day in dates if day in assignments and assignments[day][0] == member.id]
        l2_dates = [day for day in dates if day in assignments and assignments[day][1] == member.id]
        weekend_count = sum(
            1 for day in l1_dates if day.weekday() in request.weekend_weekdays
        )
        gaps = [(l1_dates[index + 1] - l1_dates[index]).days for index in range(len(l1_dates) - 1)]
        leave_penalty = 0
        for day in dates:
            assignment = assignments.get(day)
            if assignment is None:
                continue
            distance = min((abs((day - leave).days) for leave in member.leave_dates), default=99)
            if distance == 1:
                l1_weight, l2_weight = request.leave_weights.l1_one_day, request.leave_weights.l2_one_day
            elif distance == 2:
                l1_weight, l2_weight = request.leave_weights.l1_two_days, request.leave_weights.l2_two_days
            else:
                continue
            if assignment[0] == member.id:
                leave_penalty += l1_weight
            if assignment[1] == member.id:
                leave_penalty += l2_weight
        results.append({
            "id": member.id,
            "name": member.name,
            "role": member.role.value,
            "l1_quota": member.l1_quota,
            "l1_count": len(l1_dates),
            "l2_quota": member.l2_quota,
            "l2_count": len(l2_dates),
            "weekend_quota": member.weekend_quota,
            "weekend_count": weekend_count,
            "combined_assignments": len(l1_dates) + len(l2_dates),
            "average_l1_gap": round(sum(gaps) / len(gaps), 1) if gaps else None,
            "minimum_l1_gap": min(gaps) if gaps else None,
            "leave_proximity_penalty": leave_penalty,
        })
    return results

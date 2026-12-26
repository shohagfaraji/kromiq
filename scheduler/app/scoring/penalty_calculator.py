from datetime import date, timedelta
from app.models.input_models import GenerateRequest
from app.models.output_models import PenaltyBreakdown, PenaltyCategory, PenaltyDetail


def _spacing_penalty(gap: int, day_count: int, quota: int) -> int:
    # Independently recomputed from the solver's element table.
    numerator = (gap * (quota - 1) - (day_count - 1)) ** 2 * 10_000
    denominator = (day_count - 1) ** 2 * (quota - 1)
    return round(numerator / denominator)


def score_roster(request: GenerateRequest, assignments: dict[date, tuple[str, str]]) -> PenaltyBreakdown:
    day_count = (date(request.year + (request.month == 12), request.month % 12 + 1, 1) - date(request.year, request.month, 1)).days
    first = date(request.year, request.month, 1)
    dates = [first + timedelta(days=offset) for offset in range(day_count)]
    members = [member for member in request.members if member.active]
    spacing_details: list[PenaltyDetail] = []
    leave_details: list[PenaltyDetail] = []
    for member in members:
        l1_days = [day for day in dates if day in assignments and assignments[day][0] == member.id]
        if len(l1_days) > 1:
            gaps = [(l1_days[index + 1] - l1_days[index]).days for index in range(len(l1_days) - 1)]
            cost = sum(_spacing_penalty(gap, day_count, len(l1_days)) for gap in gaps)
            spacing_details.append(PenaltyDetail(description=f"{member.name}: gaps {', '.join(map(str, gaps))} days", penalty=cost))
        for day in dates:
            if day not in assignments:
                continue
            distance = min((abs((day - leave).days) for leave in member.leave_dates), default=99)
            if distance not in (1, 2):
                continue
            if distance == 1:
                l1_weight, l2_weight = request.leave_weights.l1_one_day, request.leave_weights.l2_one_day
            else:
                l1_weight, l2_weight = request.leave_weights.l1_two_days, request.leave_weights.l2_two_days
            l1, l2 = assignments[day]
            cost = (l1_weight if l1 == member.id else 0) + (l2_weight if l2 == member.id else 0)
            if cost:
                leave_details.append(PenaltyDetail(description=f"{member.name}: assignment on {day.isoformat()}, {distance} day(s) from leave", penalty=cost))
    spacing_total = sum(detail.penalty for detail in spacing_details)
    leave_total = sum(detail.penalty for detail in leave_details)
    return PenaltyBreakdown(total=spacing_total + leave_total,
        l1_spacing=PenaltyCategory(penalty=spacing_total, details=spacing_details),
        leave_proximity=PenaltyCategory(penalty=leave_total, details=leave_details))

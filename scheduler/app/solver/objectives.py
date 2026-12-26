from datetime import date
from ortools.sat.python import cp_model
from app.models.input_models import GenerateRequest


def add_l1_spacing_objective(model: cp_model.CpModel, l1, dates: list[date], active):
    """Build a normalized squared-gap objective with ordered duty positions."""
    day_count = len(dates)
    total = []
    for person_index, member in enumerate(active):
        quota = member.l1_quota
        if quota < 2:
            continue
        position_by_rank: list[list] = []
        rank_days = []
        for rank in range(quota):
            row = [model.new_bool_var(f"l1_order_{person_index}_{rank}_{day}") for day in range(day_count)]
            model.add(sum(row) == 1)
            day_index = model.new_int_var(0, day_count - 1, f"l1_day_{person_index}_{rank}")
            model.add(day_index == sum(day * row[day] for day in range(day_count)))
            if rank:
                model.add(rank_days[-1] < day_index)
            rank_days.append(day_index)
            position_by_rank.append(row)
        for day in range(day_count):
            model.add(sum(position_by_rank[rank][day] for rank in range(quota)) == l1[person_index, day])
        for gap_index in range(quota - 1):
            gap = model.new_int_var(1, day_count - 1, f"l1_gap_{person_index}_{gap_index}")
            model.add(gap == rank_days[gap_index + 1] - rank_days[gap_index])
            scale = (day_count - 1) ** 2 * (quota - 1)
            costs = [0]
            for actual_gap in range(1, day_count):
                deviation = actual_gap * (quota - 1) - (day_count - 1)
                costs.append(round(10_000 * deviation * deviation / scale))
            penalty = model.new_int_var(0, max(costs), f"l1_spacing_cost_{person_index}_{gap_index}")
            model.add_element(gap, costs, penalty)
            total.append(penalty)
    return sum(total) if total else 0


def add_leave_proximity_objective(model: cp_model.CpModel, request: GenerateRequest, l1, l2, dates: list[date], active):
    """Minimize weighted assignments one or two days from a leave date."""
    total = []
    for person_index, member in enumerate(active):
        for day_index, day in enumerate(dates):
            nearest_distance = min((abs((day - leave).days) for leave in member.leave_dates), default=99)
            if nearest_distance == 1:
                l1_weight = request.leave_weights.l1_one_day
                l2_weight = request.leave_weights.l2_one_day
            elif nearest_distance == 2:
                l1_weight = request.leave_weights.l1_two_days
                l2_weight = request.leave_weights.l2_two_days
            else:
                continue
            if l1_weight:
                total.append(l1_weight * l1[person_index, day_index])
            if l2_weight:
                total.append(l2_weight * l2[person_index, day_index])
    return sum(total) if total else 0

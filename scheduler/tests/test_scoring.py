from datetime import date
from app.models.input_models import GenerateRequest, Member
from app.scoring.penalty_calculator import score_roster


def basic_request():
    members = [Member(id=f'p{i}', name=f'Person {i}', l1_quota=2, l2_quota=2, weekend_quota=0) for i in range(14)]
    return GenerateRequest(year=2027, month=2, members=members)


def test_spacing_breakdown_reports_gaps_and_matches_total():
    request = basic_request()
    assignments = {
        date(2027, 2, 1): ('p0', 'p1'),
        date(2027, 2, 16): ('p0', 'p2'),
        date(2027, 2, 28): ('p0', 'p3'),
    }
    score = score_roster(request, assignments)
    assert score.l1_spacing.details[0].description == 'Person 0: gaps 15, 12 days'
    assert score.l1_spacing.penalty == 124
    assert score.total == score.l1_spacing.penalty + score.leave_proximity.penalty


def test_leave_windows_use_nearest_date_once_for_l1_and_l2():
    request = basic_request()
    request.members[0].leave_dates = [date(2027, 2, 10), date(2027, 2, 11)]
    assignments = {
        date(2027, 2, 9): ('p0', 'p1'),
        date(2027, 2, 12): ('p1', 'p0'),
    }
    score = score_roster(request, assignments)
    assert score.leave_proximity.penalty == 20
    assert len(score.leave_proximity.details) == 2
    assert score.total == score.l1_spacing.penalty + 20

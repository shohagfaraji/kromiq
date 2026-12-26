from app.parser.excel_parser import parse_team_paste

def test_excel_tabs_blank_leave_dates_and_leading_zeroes():
    parsed = parse_team_paste('WeekendQuota\tL1Quota\tL2Quota\tName\tLeaveDates\r\n0\t5\t2\tAlice Smith\t03 12 13\r\n1\t2\t3\tBob\t\r\n', 2027, 2)
    assert len(parsed.rows) == 2
    assert parsed.rows[0].leave_days == [3, 12, 13]
    assert parsed.rows[1].leave_days == []
    assert parsed.rows[0].l1_quota == 5
    assert parsed.rows[0].l2_quota == 2

def test_invalid_month_date_and_duplicate_name_are_reported():
    parsed = parse_team_paste('0\t1\t1\tAlice\t30\n0\t1\t1\tALICE', 2027, 2)
    assert any('outside this month' in error for error in parsed.rows[0].errors)
    assert any('Duplicate name' in error for error in parsed.rows[1].errors)

def test_multiple_space_format_is_supported():
    parsed = parse_team_paste('0  2  1  Casey Reed  04 05', 2027, 4)
    assert parsed.rows[0].name == 'Casey Reed'
    assert parsed.rows[0].leave_days == [4, 5]

def test_missing_l2_column_is_reported_as_input_error():
    parsed = parse_team_paste('0\t1\tAlice\t03 04', 2027, 2)
    assert any('L2 quota' in error for error in parsed.rows[0].errors)

def test_optional_header_after_blank_lines_is_skipped():
    parsed = parse_team_paste('\n\nWeekendQuota\tL1Quota\tL2Quota\tName\n0\t1\t1\tAlice', 2027, 2)
    assert len(parsed.rows) == 1
    assert parsed.rows[0].name == 'Alice'

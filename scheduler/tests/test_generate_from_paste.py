from app.main import GeneratePasteRequest, generate_from_paste


def valid_rows():
    rows = []
    for index in range(14):
        weekend_quota = 1 if index < 8 else 0
        rows.append(f"{weekend_quota}\t2\t2\tPerson {index}")
    return "\n".join(rows)


def test_generate_from_paste_returns_roster_without_preview_step():
    result = generate_from_paste(GeneratePasteRequest(text=valid_rows(), year=2027, month=2))
    assert result.status == 'valid'
    assert len(result.days) == 28
    assert result.penalties is not None


def test_generate_from_paste_reports_missing_l2_column():
    result = generate_from_paste(GeneratePasteRequest(text='0\t1\tAlice', year=2027, month=2))
    assert result.status == 'invalid_input'
    assert any('L2 quota' in error for error in result.validation_errors)

import re
from calendar import monthrange
from datetime import date
from pydantic import BaseModel

class ParsedRow(BaseModel):
    row: int
    weekend_quota: int | None = None
    l1_quota: int | None = None
    l2_quota: int | None = None
    name: str = ""
    leave_days: list[int] = []
    errors: list[str] = []

class ParseResult(BaseModel):
    rows: list[ParsedRow]
    errors: list[str] = []

HEADER_WORDS = {"weekendquota", "l1quota", "l2quota", "name", "leavedates", "weekend", "l1", "l2"}

def parse_team_paste(text: str, year: int, month: int) -> ParseResult:
    """Parse Excel rows: WeekendQuota, L1Quota, L2Quota, Name, then leave day cells."""
    max_day = monthrange(year, month)[1]
    rows: list[ParsedRow] = []
    seen: dict[str, int] = {}
    first_data_row = True
    for line_no, raw in enumerate(text.splitlines(), 1):
        if not raw.strip():
            continue
        fields = raw.split("\t") if "\t" in raw else re.split(r"\s{2,}", raw.strip())
        fields = [f.strip() for f in fields]
        if first_data_row and len(fields) >= 3 and fields[0].casefold().replace(" ", "") in HEADER_WORDS:
            first_data_row = False
            continue
        first_data_row = False
        row = ParsedRow(row=line_no)
        if len(fields) < 4:
            row.errors.append("Expected weekend quota, L1 quota, L2 quota, and a name.")
            rows.append(row)
            continue
        for idx, label, field_name in ((0, "Weekend quota", "weekend_quota"), (1, "L1 quota", "l1_quota"), (2, "L2 quota", "l2_quota")):
            try:
                value = int(fields[idx])
                if value < 0:
                    raise ValueError
                setattr(row, field_name, value)
            except ValueError:
                row.errors.append(f"{label} must be a non-negative whole number.")
        row.name = fields[3]
        if not row.name:
            row.errors.append("Name is required.")
        normalized = row.name.casefold()
        if normalized in seen:
            row.errors.append(f"Duplicate name (also row {seen[normalized]}).")
        elif row.name:
            seen[normalized] = line_no
        leave_tokens = []
        for cell in fields[4:]:
            leave_tokens.extend(t for t in re.split(r"[,;\s]+", cell) if t)
        for token in leave_tokens:
            if not token.isdigit():
                row.errors.append(f"Leave date '{token}' is not a day number.")
                continue
            day = int(token)
            if day < 1 or day > max_day:
                row.errors.append(f"Leave day {token} is outside this month (1–{max_day}).")
            elif day in row.leave_days:
                row.errors.append(f"Leave day {token} is duplicated.")
            else:
                row.leave_days.append(day)
        rows.append(row)
    return ParseResult(rows=rows)

from datetime import date
from pydantic import BaseModel

class DayAssignment(BaseModel):
    date: date
    weekday: str
    l1: str
    l2: str
    weekend: bool

class GenerateResponse(BaseModel):
    status: str
    message: str
    days: list[DayAssignment] = []
    validation_errors: list[str] = []
    solver_status: str | None = None
    hard_constraint_violations: list[str] = []

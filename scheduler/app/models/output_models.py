from datetime import date
from pydantic import BaseModel, Field

class DayAssignment(BaseModel):
    date: date
    weekday: str
    l1: str
    l2: str
    weekend: bool

class PenaltyDetail(BaseModel):
    description: str
    penalty: int = Field(ge=0)

class PenaltyCategory(BaseModel):
    penalty: int = Field(ge=0)
    details: list[PenaltyDetail] = Field(default_factory=list)

class PenaltyBreakdown(BaseModel):
    total: int = Field(ge=0)
    l1_spacing: PenaltyCategory
    leave_proximity: PenaltyCategory

class PersonWorkload(BaseModel):
    id: str
    name: str
    role: str
    l1_quota: int
    l1_count: int
    l2_quota: int
    l2_count: int
    weekend_quota: int
    weekend_count: int
    combined_assignments: int
    average_l1_gap: float | None = None
    minimum_l1_gap: int | None = None
    leave_proximity_penalty: int

class GenerateResponse(BaseModel):
    status: str
    message: str
    days: list[DayAssignment] = Field(default_factory=list)
    validation_errors: list[str] = Field(default_factory=list)
    solver_status: str | None = None
    hard_constraint_violations: list[str] = Field(default_factory=list)
    penalties: PenaltyBreakdown | None = None
    quality_optimality_proven: bool = False
    workloads: list[PersonWorkload] = Field(default_factory=list)

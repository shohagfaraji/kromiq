from datetime import date
from enum import Enum
from pydantic import BaseModel, Field, model_validator

class Role(str, Enum):
    JUNIOR = "Junior"
    SPECIALIST = "Specialist"
    SENIOR = "Senior"
    MANAGER = "Manager"
    CUSTOM = "Custom"

class Member(BaseModel):
    id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    role: Role = Role.CUSTOM
    l1_quota: int = Field(ge=0)
    l2_quota: int = Field(ge=0)
    weekend_quota: int = Field(ge=0)
    leave_dates: list[date] = Field(default_factory=list)
    active: bool = True
    l2_minimum: int | None = Field(default=None, ge=0)
    l2_maximum: int | None = Field(default=None, ge=0)

class PreviousAssignment(BaseModel):
    date: date
    l1: str | None = None
    l2: str | None = None

class LeaveWeights(BaseModel):
    l1_one_day: int = Field(default=10, ge=0)
    l1_two_days: int = Field(default=2, ge=0)
    l2_one_day: int = Field(default=10, ge=0)
    l2_two_days: int = Field(default=2, ge=0)

class GenerateRequest(BaseModel):
    year: int = Field(ge=1900, le=2200)
    month: int = Field(ge=1, le=12)
    members: list[Member] = Field(min_length=1)
    weekend_weekdays: list[int] = Field(default_factory=lambda: [4, 5])
    time_limit_seconds: int = Field(default=10, ge=1, le=60)
    previous_assignments: list[PreviousAssignment] = Field(default_factory=list)
    leave_weights: LeaveWeights = Field(default_factory=LeaveWeights)

    @model_validator(mode="after")
    def unique_members_and_dates(self):
        ids = [m.id for m in self.members]
        names = [m.name.strip().casefold() for m in self.members]
        if len(ids) != len(set(ids)):
            raise ValueError("Member IDs must be unique.")
        if len(names) != len(set(names)):
            raise ValueError("Member names must be unique.")
        if any(not day.strip() for day in (m.name for m in self.members)):
            raise ValueError("Member names cannot be empty.")
        if any(w not in range(7) for w in self.weekend_weekdays):
            raise ValueError("Weekend weekdays must use values 0 through 6.")
        if len(set(self.weekend_weekdays)) != len(self.weekend_weekdays):
            raise ValueError("Weekend weekdays cannot repeat.")
        return self

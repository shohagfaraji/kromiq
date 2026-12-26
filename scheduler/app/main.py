from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from datetime import date
from app.models.input_models import GenerateRequest, Member
from app.models.output_models import GenerateResponse
from app.parser.excel_parser import parse_team_paste
from app.solver.schedule_generator import generate_schedule
from pydantic import BaseModel, Field

app = FastAPI(title="Kromiq Scheduling Service", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class GeneratePasteRequest(BaseModel):
    text: str
    year: int = Field(ge=1900, le=2200)
    month: int = Field(ge=1, le=12)
    weekend_weekdays: list[int] = Field(default_factory=lambda: [4, 5])
    time_limit_seconds: int = Field(default=10, ge=1, le=60)

@app.get("/health")
def health(): return {"status": "ok"}

@app.post("/generate", response_model=GenerateResponse)
def generate(request: GenerateRequest):
    return generate_schedule(request)

@app.post("/generate-from-paste", response_model=GenerateResponse)
def generate_from_paste(request: GeneratePasteRequest):
    parsed = parse_team_paste(request.text, request.year, request.month)
    errors = [f"Row {row.row}: {message}" for row in parsed.rows for message in row.errors]
    if not parsed.rows:
        errors.append("Paste at least one team member row.")
    if errors:
        return GenerateResponse(
            status="invalid_input",
            message="Fix the input issues below and generate again.",
            validation_errors=errors,
        )

    members = [
        Member(
            id=f"person-{index + 1}",
            name=row.name,
            l1_quota=row.l1_quota,
            l2_quota=row.l2_quota,
            weekend_quota=row.weekend_quota,
            leave_dates=[date(request.year, request.month, day) for day in row.leave_days],
        )
        for index, row in enumerate(parsed.rows)
    ]
    schedule_request = GenerateRequest(
        year=request.year,
        month=request.month,
        members=members,
        weekend_weekdays=request.weekend_weekdays,
        time_limit_seconds=request.time_limit_seconds,
    )
    return generate_schedule(schedule_request)

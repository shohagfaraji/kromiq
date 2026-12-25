from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.models.input_models import GenerateRequest
from app.models.output_models import GenerateResponse
from app.parser.excel_parser import parse_team_paste
from app.solver.schedule_generator import generate_schedule
from pydantic import BaseModel, Field

app = FastAPI(title="Kromiq Scheduling Service", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class ParseRequest(BaseModel):
    text: str
    year: int = Field(ge=1900, le=2200)
    month: int = Field(ge=1, le=12)

@app.get("/health")
def health(): return {"status": "ok"}

@app.post("/parse")
def parse(request: ParseRequest):
    return parse_team_paste(request.text, request.year, request.month)

@app.post("/generate", response_model=GenerateResponse)
def generate(request: GenerateRequest):
    return generate_schedule(request)

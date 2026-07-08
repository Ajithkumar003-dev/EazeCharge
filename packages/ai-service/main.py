"""EazeCharge AI Service — LangChain Trip Planner + VoltScore API"""
import os
import json
import asyncio
from typing import AsyncGenerator
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, HTTPException, Header, Depends, Request
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv

from agents.trip_planner import TripPlannerAgent
from services.db import Database

load_dotenv()

# ── App Setup ──────────────────────────────────────────────────────────────────
db: Database | None = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    global db
    db = Database(os.environ["DATABASE_URL"])
    await db.connect()
    print("✅ AI Service started — DB connected")
    yield
    if db:
        await db.disconnect()
    print("AI Service shutting down")

app = FastAPI(
    title="EazeCharge AI Service",
    description="LangChain-powered trip planner and range calculator",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Auth dependency ────────────────────────────────────────────────────────────
def verify_service_secret(x_service_secret: str = Header(...)):
    if x_service_secret != os.environ.get("AI_SERVICE_SECRET", "dev-secret"):
        raise HTTPException(status_code=401, detail="Invalid service secret")
    return True


# ── Request Models ─────────────────────────────────────────────────────────────
class VehicleContext(BaseModel):
    make: str
    model: str
    battery_kwh: float | None = None
    max_range_km: int | None = None
    connector_types: list[str] = Field(default_factory=list)
    vehicle_type: str = "car"

class TripPlanRequest(BaseModel):
    message: str
    conversation_history: list[dict] = Field(default_factory=list)
    vehicle_context: VehicleContext | None = None
    user_id: str | None = None
    conversation_id: str | None = None
    stream: bool = True


# ── Routes ─────────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "ok", "service": "eazecharge-ai"}


@app.post("/plan")
async def plan_trip(
    request: TripPlanRequest,
    _: bool = Depends(verify_service_secret),
):
    """AI Trip Planner — streaming SSE or JSON response"""

    agent = TripPlannerAgent(
        db=db,
        vehicle_context=request.vehicle_context,
        conversation_history=request.conversation_history,
    )

    if request.stream:
        return StreamingResponse(
            agent.stream(request.message, request.conversation_id),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )
    else:
        result = await agent.invoke(request.message, request.conversation_id)
        return result


@app.post("/classify-intent")
async def classify_intent_endpoint(
    body: dict,
    _: bool = Depends(verify_service_secret),
):
    """Classify EV-specific intents"""
    from agents.intent_classifier import classify_intent
    intent = await classify_intent(body.get("text", ""), body.get("history", []))
    return {"intent": intent}


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 8000)),
        reload=os.environ.get("ENV", "development") == "development",
        log_level="info",
    )

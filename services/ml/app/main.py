"""AyurCare ML service: Prakriti (dosha) prediction from the questionnaire."""

from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import joblib
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from app.questionnaire import DOSHAS, FEATURES, QUESTIONS, trait_distribution, validate_answers

MODEL_DIR = Path(os.getenv("MODEL_DIR", Path(__file__).resolve().parent.parent / "models"))
API_KEY = os.getenv("ML_API_KEY", "")

state: dict = {}


@asynccontextmanager
async def lifespan(_: FastAPI):
    bundle = joblib.load(MODEL_DIR / "prakriti_model.joblib")
    state["bundle"] = bundle
    metrics_path = MODEL_DIR / "metrics.json"
    state["metrics"] = json.loads(metrics_path.read_text()) if metrics_path.exists() else {}
    yield
    state.clear()


app = FastAPI(title="AyurCare ML", version="2.0.0", lifespan=lifespan)


def require_key(x_internal_key: Annotated[str | None, Header()] = None) -> None:
    """The API gateway shares a key with this service; skipped when unset (local dev)."""
    if API_KEY and x_internal_key != API_KEY:
        raise HTTPException(status_code=401, detail="invalid internal key")


class PredictRequest(BaseModel):
    answers: dict[str, str] = Field(..., description="question id -> chosen option value")


class PredictResponse(BaseModel):
    prakriti: str
    dominant_dosha: str
    confidence: float
    probabilities: dict[str, float]
    percentages: dict[str, float]
    trait_distribution: dict[str, float]
    model_version: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model_loaded": "bundle" in state}


@app.get("/questionnaire")
def questionnaire() -> dict:
    return {"version": state["bundle"]["version"], "questions": QUESTIONS}


@app.get("/model", dependencies=[Depends(require_key)])
def model_info() -> dict:
    m = state["metrics"]
    return {
        "model_version": m.get("model_version"),
        "trained_at": m.get("trained_at"),
        "selected_model": m.get("selected_model"),
        "dataset": m.get("dataset"),
        "cv_comparison": m.get("cv_comparison"),
        "test": {k: v for k, v in m.get("test", {}).items() if k != "report"},
    }


@app.post("/predict", response_model=PredictResponse, dependencies=[Depends(require_key)])
def predict(req: PredictRequest) -> PredictResponse:
    problems = validate_answers(req.answers)
    if problems:
        raise HTTPException(status_code=422, detail=problems)

    bundle = state["bundle"]
    row = pd.DataFrame([{f: req.answers[f] for f in FEATURES}])

    clf = bundle["classifier"]
    proba = clf.predict_proba(row)[0]
    classes = list(clf.classes_)
    best = int(np.argmax(proba))

    mix = np.clip(bundle["regressor"].predict(row)[0], 0.01, None)
    mix = mix / mix.sum()
    percentages = {d: round(float(v) * 100, 1) for d, v in zip(DOSHAS, mix)}

    return PredictResponse(
        prakriti=classes[best],
        dominant_dosha=max(percentages, key=percentages.get),
        confidence=round(float(proba[best]), 4),
        probabilities={c: round(float(p), 4) for c, p in zip(classes, proba)},
        percentages=percentages,
        trait_distribution=trait_distribution(req.answers),
        model_version=bundle["version"],
    )

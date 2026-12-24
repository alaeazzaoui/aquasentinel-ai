"""API REST AquaSentinel AI.

    uvicorn api.main:app --reload --port 8000
Documentation interactive : http://localhost:8000/docs (Swagger) et /redoc
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from api.deps import cors_origin_regex, cors_origins, get_engine, get_model
from api.routers import alerts, dashboard, mlops, predictions, stations
from api.schemas import DISCLAIMER

app = FastAPI(
    title="AquaSentinel AI — API",
    version="1.0.0",
    description=(
        "API de la plateforme de surveillance de l'eau (qualité, fuites, niveaux) basée sur un "
        f"réseau IoT simulé.\n\n**Avertissement :** {DISCLAIMER}"
    ),
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_origin_regex=cors_origin_regex(),
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)

for r in (dashboard, stations, alerts, predictions, mlops):
    app.include_router(r.router)


@app.get("/health", tags=["Santé"], summary="Vérification de santé de l'API")
def health():
    checks = {}
    try:
        with get_engine().connect() as c:
            c.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as exc:
        checks["database"] = f"error: {str(exc).splitlines()[0][:120]}"
    try:
        m = get_model()
        checks["model"] = f"ok (v{m.version})"
    except Exception as exc:
        checks["model"] = f"error: {exc}"
    ok = all(v.startswith("ok") for v in checks.values())
    return {"status": "ok" if ok else "degraded", "checks": checks}

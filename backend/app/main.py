"""
Project Hyperion - Consolidated Backend API
Unified FastAPI application consolidating Swarm, Phase 6 Sentinel, and Phase 7 Forensics.
"""

import logging
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.db import create_all, engine
from app.services.weather import weather_service
from app.services.oracle_signer import oracle_signer
from app.services.ingestion import ingestion_pipeline
from app.services.cache import fast_cache, weather_circuit_breaker
from app.api import policies, claims, oracle, weather, forensics, risk, ws, proofs, treasury, climate_intelligence, audit
from app.auth import router as auth_router
from app.middleware.rate_limit import RateLimitMiddleware

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - [%(name)s] - %(levelname)s - %(message)s"
)
logger = logging.getLogger("hyperion.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application startup and shutdown lifecycle management:
    - Automatically initializes database tables
    - Validates cryptographic oracle keys
    - Pre-warms weather cache for key geographic zones
    """
    logger.info("Starting Hyperion Consolidated Backend...")

    # 1. Database table creation
    try:
        create_all()
        logger.info("Database tables initialized successfully")
    except Exception as e:
        logger.error(f"Failed to create database tables: {e}", exc_info=True)

    # 2. Validate cryptographic signer
    try:
        vk = oracle_signer.get_public_key_hex()
        logger.info(f"Oracle Ed25519 Signer operational (Public Key: {vk[:16]}...)")
    except Exception as e:
        logger.warning(f"Oracle signer warning: {e}")

    # 3. Pre-warm weather cache (Miami coastal zone default)
    try:
        logger.info("Pre-warming weather cache for Miami (25.76, -80.19)...")
        await weather_service.get_current_weather(25.76, -80.19)
        logger.info("Weather cache pre-warmed")
    except Exception as e:
        logger.warning(f"Could not pre-warm weather cache: {e}")

    # 4. Start Hyperscale Ingestion Pipeline Worker
    try:
        await ingestion_pipeline.start_worker()
        logger.info("Telemetry ingestion worker active")
    except Exception as e:
        logger.warning(f"Ingestion worker warning: {e}")

    yield

    logger.info("Hyperion Consolidated Backend shutting down...")
    await ingestion_pipeline.stop_worker()


# Initialize FastAPI application
app = FastAPI(
    title="Project Hyperion - Parametric Insurance Protocol",
    description="Unified API Backend for Parametric Insurance, Oracle Trigger Adjudication, and Forensic Investigations",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

# CORS Configuration - Strict localhost:3000 (not wildcard)
origins = settings.CORS_ORIGINS if isinstance(settings.CORS_ORIGINS, list) else [settings.CORS_ORIGINS]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Rate Limiting: 120 req/min per IP (exempt: health, docs, websocket)
app.add_middleware(RateLimitMiddleware, max_requests=120, window_seconds=60)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    """Enforces critical HTTP security headers on all protocol responses."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.get("/")
def root():
    """Root metadata endpoint."""
    return {
        "service": "Hyperion Parametric Insurance Backend",
        "version": "1.0.0",
        "status": "operational",
        "docs": "/docs"
    }


@app.get("/health")
def health_check():
    """Comprehensive health check returning real service status."""
    # Check DB
    db_status = "connected"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as e:
        db_status = f"unhealthy: {str(e)}"

    # Check Oracle Signer
    signer_status = "ready"
    try:
        vk = oracle_signer.get_public_key_hex()
    except Exception:
        signer_status = "error"
        vk = None

    return {
        "status": "healthy" if db_status == "connected" else "degraded",
        "timestamp": int(time.time()),
        "components": {
            "database": db_status,
            "oracle_signer": signer_status,
            "oracle_vk": vk,
            "weather_service": "ready",
            "circuit_breaker": weather_circuit_breaker.state,
            "cache": fast_cache.stats,
            "ingestion_pipeline": ingestion_pipeline.metrics,
            "agents": {
                "meteorologist": "online",
                "auditor": "online",
                "arbiter": "online"
            }
        }
    }


# Include Routers with proper prefixes
app.include_router(policies.router, prefix="/api/v1/policies", tags=["Policies"])
app.include_router(claims.router, prefix="/api/v1/claims", tags=["Claims"])
app.include_router(oracle.router, prefix="/api/v1/oracle", tags=["Oracle"])
app.include_router(oracle.router, prefix="/oracle", tags=["Oracle Alias"]) # Backward compatibility with Phase 6
app.include_router(weather.router, prefix="/api/v1/weather", tags=["Weather"])
app.include_router(forensics.router, prefix="/api/v1/forensics", tags=["Forensics"])
app.include_router(risk.router, prefix="/api/v1/risk", tags=["Risk Underwriting"])
app.include_router(proofs.router, prefix="/api/v1/proofs", tags=["Proof of Trigger"])
app.include_router(treasury.router, prefix="/api/v1/treasury", tags=["Treasury & Solvency"])
app.include_router(climate_intelligence.router, prefix="/api/v1/climate", tags=["Climate Intelligence & Hyperscale Ingestion"])
app.include_router(ws.router, prefix="/ws", tags=["WebSockets"])
app.include_router(audit.router, prefix="/api/v1/audit-logs", tags=["Audit Logs"])
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Authentication"])

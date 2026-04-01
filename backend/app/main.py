"""FastAPI application entry point for SPADM."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import create_tables
from app.routers import auth, experiments


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle management."""
    await create_tables()
    from app.seed import seed_database
    await seed_database()
    yield


app = FastAPI(
    title="SPADM API",
    description="Scenario Planning & Decision Making Platform by Material+",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:7777",
        "http://127.0.0.1:7777",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(experiments.router, prefix="/api/experiments", tags=["Experiments"])


@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "service": "SPADM API"}

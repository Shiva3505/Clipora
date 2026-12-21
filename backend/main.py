"""FastAPI entry point for Clipora."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from routes.video import router as video_router
from services.job_manager import job_manager
from utils.cleanup import cleanup_temp_directory

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


async def _periodic_cleanup() -> None:
    while True:
        try:
            job_manager.cleanup_expired_jobs()
            cleanup_temp_directory()
        except Exception as exc:
            logger.warning("Periodic cleanup encountered an error: %s", exc)
        await asyncio.sleep(settings.CLEANUP_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    cleanup_temp_directory()
    cleanup_task = asyncio.create_task(_periodic_cleanup())
    logger.info("Clipora backend started.")
    try:
        yield
    finally:
        cleanup_task.cancel()
        try:
            await cleanup_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Clipora API",
    description="Your Video. Your Moment. Your Clip. Backend API for trimming permitted YouTube videos and uploaded video files using FFmpeg.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(video_router)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": "Clipora API",
        "tagline": "Your Video. Your Moment. Your Clip.",
        "status": "running",
        "health": "/api/health",
    }

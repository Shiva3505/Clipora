"""REST API routes for video metadata, trimming, upload fallback, status, and download."""

from __future__ import annotations

import logging
import threading
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from config import settings
from services.ffmpeg_service import (
    FFmpegError,
    is_ffmpeg_available,
    probe_media_duration,
    trim_video,
)
from services.job_manager import job_manager
from services.youtube_service import (
    YouTubeServiceError,
    download_source_video,
    fetch_video_info,
    is_ytdlp_available,
)
from utils.cleanup import safe_unlink
from utils.validation import (
    extract_youtube_video_id,
    format_timestamp,
    parse_timestamp,
    sanitize_filename,
    validate_trim_range,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["video"])


class VideoInfoRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=2048)


class TrimVideoRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=2048)
    start_time: str = Field(..., description="Start timestamp in HH:MM:SS format")
    end_time: str = Field(..., description="End timestamp in HH:MM:SS format")
    accurate: bool = Field(default=True, description="Re-encode for frame-accurate cuts")


@router.get("/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "ffmpeg_available": is_ffmpeg_available(),
        "ytdlp_available": is_ytdlp_available(),
        "active_jobs": job_manager.count_active(),
        "max_concurrent_jobs": settings.MAX_CONCURRENT_JOBS,
        "max_upload_size_mb": settings.MAX_UPLOAD_SIZE_MB,
    }


@router.post("/video/info")
def get_video_info(payload: VideoInfoRequest) -> dict[str, Any]:
    try:
        video_id = extract_youtube_video_id(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        info = fetch_video_info(video_id)
    except YouTubeServiceError as exc:
        raise HTTPException(
            status_code=422,
            detail={
                "message": str(exc),
                "can_use_upload_fallback": exc.can_use_upload_fallback,
            },
        ) from exc

    return info


def _process_youtube_trim_job(
    job_id: str,
    video_id: str,
    start_seconds: float,
    end_seconds: float,
    accurate: bool,
) -> None:
    source_path: Path | None = None
    output_path = settings.TEMP_DIR / f"{job_id}_output.mp4"

    try:
        job_manager.update_job(
            job_id,
            status="preparing",
            message="Preparing video...",
            clear_progress=True,
        )

        # Verify metadata and duration server-side before downloading
        info = fetch_video_info(video_id)
        source_duration = float(info["duration"])
        validate_trim_range(
            start_seconds,
            end_seconds,
            source_duration=source_duration,
            max_clip_duration=settings.MAX_CLIP_DURATION_SECONDS,
        )

        clip_label = f"{format_timestamp(start_seconds).replace(':', '-')}_to_{format_timestamp(end_seconds).replace(':', '-')}"
        output_filename = sanitize_filename(f"{info['title']}_{clip_label}", fallback="trimmed_video")
        job_manager.update_job(
            job_id,
            title=info["title"],
            output_filename=output_filename,
            status="retrieving",
            message="Retrieving video...",
            progress=0.0,
        )

        source_path, _ = download_source_video(
            video_id,
            settings.TEMP_DIR,
            job_id,
            progress_callback=lambda pct: job_manager.update_job(
                job_id,
                status="retrieving",
                message="Retrieving video...",
                progress=pct,
            ),
        )
        job_manager.update_job(job_id, source_path=source_path)

        job_manager.update_job(
            job_id,
            status="trimming",
            message="Trimming video...",
            progress=0.0,
        )

        trim_video(
            source_path,
            output_path,
            start_seconds,
            end_seconds,
            accurate=accurate,
            progress_callback=lambda pct: job_manager.update_job(
                job_id,
                status="trimming",
                message="Trimming video...",
                progress=pct,
            ),
        )

        job_manager.update_job(
            job_id,
            status="finalizing",
            message="Finalizing output...",
            progress=100.0,
        )

        file_size = output_path.stat().st_size
        actual_duration = probe_media_duration(output_path)
        job_manager.update_job(
            job_id,
            status="completed",
            message="Video ready!",
            progress=100.0,
            output_path=output_path,
            file_size_bytes=file_size,
        )
        if actual_duration is not None:
            job = job_manager.get_job(job_id)
            if job:
                job.clip_duration = round(actual_duration, 2)

    except (ValueError, YouTubeServiceError, FFmpegError) as exc:
        logger.warning("Job %s failed: %s", job_id, exc)
        safe_unlink(output_path)
        job_manager.update_job(
            job_id,
            status="failed",
            message="Processing failed.",
            error=str(exc),
            clear_progress=True,
        )
    except Exception as exc:
        logger.exception("Unexpected error in job %s: %s", job_id, exc)
        safe_unlink(output_path)
        job_manager.update_job(
            job_id,
            status="failed",
            message="Processing failed.",
            error="An unexpected error occurred while processing the video.",
            clear_progress=True,
        )
    finally:
        # Remove the large downloaded source file right after trimming
        safe_unlink(source_path)
        job_manager.update_job(job_id, source_path=None)


def _process_upload_trim_job(
    job_id: str,
    source_path: Path,
    original_title: str,
    start_seconds: float,
    end_seconds: float,
    accurate: bool,
) -> None:
    output_path = settings.TEMP_DIR / f"{job_id}_output.mp4"

    try:
        job_manager.update_job(
            job_id,
            status="preparing",
            message="Preparing video...",
            clear_progress=True,
        )

        source_duration = probe_media_duration(source_path)
        validate_trim_range(
            start_seconds,
            end_seconds,
            source_duration=source_duration,
            max_clip_duration=settings.MAX_CLIP_DURATION_SECONDS,
        )

        job_manager.update_job(
            job_id,
            status="trimming",
            message="Trimming video...",
            progress=0.0,
        )

        trim_video(
            source_path,
            output_path,
            start_seconds,
            end_seconds,
            accurate=accurate,
            progress_callback=lambda pct: job_manager.update_job(
                job_id,
                status="trimming",
                message="Trimming video...",
                progress=pct,
            ),
        )

        job_manager.update_job(
            job_id,
            status="finalizing",
            message="Finalizing output...",
            progress=100.0,
        )

        file_size = output_path.stat().st_size
        actual_duration = probe_media_duration(output_path)
        job_manager.update_job(
            job_id,
            status="completed",
            message="Video ready!",
            progress=100.0,
            output_path=output_path,
            file_size_bytes=file_size,
        )
        if actual_duration is not None:
            job = job_manager.get_job(job_id)
            if job:
                job.clip_duration = round(actual_duration, 2)

    except (ValueError, FFmpegError) as exc:
        logger.warning("Upload job %s failed: %s", job_id, exc)
        safe_unlink(output_path)
        job_manager.update_job(
            job_id,
            status="failed",
            message="Processing failed.",
            error=str(exc),
            clear_progress=True,
        )
    except Exception as exc:
        logger.exception("Unexpected error in upload job %s: %s", job_id, exc)
        safe_unlink(output_path)
        job_manager.update_job(
            job_id,
            status="failed",
            message="Processing failed.",
            error="An unexpected error occurred while trimming the uploaded video.",
            clear_progress=True,
        )
    finally:
        safe_unlink(source_path)
        job_manager.update_job(job_id, source_path=None)


@router.post("/video/trim")
def start_trim_job(payload: TrimVideoRequest) -> dict[str, Any]:
    if not is_ffmpeg_available():
        raise HTTPException(
            status_code=503,
            detail="FFmpeg is not installed on the server. Please install FFmpeg and try again.",
        )

    if job_manager.count_active() >= settings.MAX_CONCURRENT_JOBS:
        raise HTTPException(
            status_code=429,
            detail="The server is currently busy processing other videos. Please wait a moment and try again.",
        )

    try:
        video_id = extract_youtube_video_id(payload.url)
        start_seconds = parse_timestamp(payload.start_time)
        end_seconds = parse_timestamp(payload.end_time)
        validate_trim_range(
            start_seconds,
            end_seconds,
            max_clip_duration=settings.MAX_CLIP_DURATION_SECONDS,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    job = job_manager.create_job(
        source_type="youtube",
        title="YouTube Video",
        output_filename="trimmed_video.mp4",
        start_seconds=start_seconds,
        end_seconds=end_seconds,
    )

    worker = threading.Thread(
        target=_process_youtube_trim_job,
        args=(job.job_id, video_id, start_seconds, end_seconds, payload.accurate),
        daemon=True,
    )
    worker.start()

    return job.to_public_dict()


@router.post("/video/upload-trim")
async def start_upload_trim_job(
    file: UploadFile = File(...),
    start_time: str = Form(...),
    end_time: str = Form(...),
    accurate: bool = Form(True),
) -> dict[str, Any]:
    """Fallback workflow: trim a video file uploaded directly by the user."""
    if not is_ffmpeg_available():
        raise HTTPException(
            status_code=503,
            detail="FFmpeg is not installed on the server. Please install FFmpeg and try again.",
        )

    if job_manager.count_active() >= settings.MAX_CONCURRENT_JOBS:
        raise HTTPException(
            status_code=429,
            detail="The server is currently busy processing other videos. Please wait a moment and try again.",
        )

    try:
        start_seconds = parse_timestamp(start_time)
        end_seconds = parse_timestamp(end_time)
        validate_trim_range(
            start_seconds,
            end_seconds,
            max_clip_duration=settings.MAX_CLIP_DURATION_SECONDS,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    original_name = Path(file.filename or "uploaded_video.mp4").name
    suffix = Path(original_name).suffix.lower()
    if suffix not in settings.ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                "Unsupported file format. Please upload an MP4, MOV, MKV, WebM, M4V, or AVI video."
            ),
        )

    temp_source = settings.TEMP_DIR / f"upload_{uuid.uuid4().hex}{suffix}"
    total_written = 0
    chunk_size = 1024 * 1024  # 1 MB

    try:
        with temp_source.open("wb") as out:
            while True:
                chunk = await file.read(chunk_size)
                if not chunk:
                    break
                total_written += len(chunk)
                if total_written > settings.MAX_UPLOAD_SIZE_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Uploaded file exceeds the maximum limit of {settings.MAX_UPLOAD_SIZE_MB} MB.",
                    )
                out.write(chunk)
    except HTTPException:
        safe_unlink(temp_source)
        raise
    except Exception as exc:
        safe_unlink(temp_source)
        logger.exception("Failed saving uploaded file: %s", exc)
        raise HTTPException(status_code=500, detail="Could not save the uploaded file.") from exc
    finally:
        await file.close()

    stem = Path(original_name).stem or "video"
    clip_label = f"{format_timestamp(start_seconds).replace(':', '-')}_to_{format_timestamp(end_seconds).replace(':', '-')}"
    output_filename = sanitize_filename(f"{stem}_{clip_label}", fallback="trimmed_video")

    job = job_manager.create_job(
        source_type="upload",
        title=stem,
        output_filename=output_filename,
        start_seconds=start_seconds,
        end_seconds=end_seconds,
    )
    job_manager.update_job(job.job_id, source_path=temp_source)

    worker = threading.Thread(
        target=_process_upload_trim_job,
        args=(job.job_id, temp_source, stem, start_seconds, end_seconds, accurate),
        daemon=True,
    )
    worker.start()

    return job.to_public_dict()


@router.get("/video/status/{job_id}")
def get_job_status(job_id: str) -> dict[str, Any]:
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Trim job not found or has expired.")
    return job.to_public_dict()


@router.get("/video/download/{job_id}")
def download_trimmed_video(job_id: str, background_tasks: BackgroundTasks) -> FileResponse:
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Trim job not found or has expired.")

    if job.status != "completed" or not job.output_path or not job.output_path.is_file():
        raise HTTPException(
            status_code=409,
            detail="The trimmed video is not ready for download yet.",
        )

    # Keep the file briefly available in case the user clicks Download again;
    # the periodic cleanup worker removes it once TTL expires.
    background_tasks.add_task(job_manager.cleanup_expired_jobs)

    return FileResponse(
        path=str(job.output_path),
        media_type="video/mp4",
        filename=job.output_filename,
    )

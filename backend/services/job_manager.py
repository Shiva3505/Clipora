"""Thread-safe in-memory job tracker for active and recent trim jobs."""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from config import settings
from utils.cleanup import safe_unlink


@dataclass
class TrimJob:
    job_id: str
    status: str = "queued"  # queued | preparing | retrieving | trimming | finalizing | completed | failed
    message: str = "Preparing video..."
    progress: float | None = None  # Actual progress percentage (0-100) or None if indeterminate
    source_type: str = "youtube"  # youtube | upload
    title: str = "video"
    output_filename: str = "trimmed_video.mp4"
    start_seconds: float = 0.0
    end_seconds: float = 0.0
    clip_duration: float = 0.0
    file_size_bytes: int | None = None
    output_path: Path | None = None
    source_path: Path | None = None
    error: str | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)

    def to_public_dict(self) -> dict[str, Any]:
        """Serialize job state without exposing internal server paths."""
        return {
            "job_id": self.job_id,
            "status": self.status,
            "message": self.message,
            "progress": round(self.progress, 1) if self.progress is not None else None,
            "source_type": self.source_type,
            "title": self.title,
            "output_filename": self.output_filename,
            "start_seconds": self.start_seconds,
            "end_seconds": self.end_seconds,
            "clip_duration": round(self.clip_duration, 2),
            "file_size_bytes": self.file_size_bytes,
            "error": self.error,
            "ready": self.status == "completed" and bool(self.output_path and self.output_path.is_file()),
        }


class JobManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, TrimJob] = {}

    def count_active(self) -> int:
        active_states = {"queued", "preparing", "retrieving", "trimming", "finalizing"}
        with self._lock:
            return sum(1 for job in self._jobs.values() if job.status in active_states)

    def create_job(
        self,
        *,
        source_type: str,
        title: str,
        output_filename: str,
        start_seconds: float,
        end_seconds: float,
    ) -> TrimJob:
        job_id = uuid.uuid4().hex
        job = TrimJob(
            job_id=job_id,
            source_type=source_type,
            title=title,
            output_filename=output_filename,
            start_seconds=start_seconds,
            end_seconds=end_seconds,
            clip_duration=max(0.0, end_seconds - start_seconds),
        )
        with self._lock:
            self._jobs[job_id] = job
        return job

    def get_job(self, job_id: str) -> TrimJob | None:
        with self._lock:
            return self._jobs.get(job_id)

    def update_job(
        self,
        job_id: str,
        *,
        status: str | None = None,
        message: str | None = None,
        progress: float | None = None,
        clear_progress: bool = False,
        title: str | None = None,
        output_filename: str | None = None,
        file_size_bytes: int | None = None,
        output_path: Path | None = None,
        source_path: Path | None = None,
        error: str | None = None,
    ) -> None:
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return
            if status is not None:
                job.status = status
            if message is not None:
                job.message = message
            if clear_progress:
                job.progress = None
            elif progress is not None:
                job.progress = max(0.0, min(100.0, float(progress)))
            if title is not None:
                job.title = title
            if output_filename is not None:
                job.output_filename = output_filename
            if file_size_bytes is not None:
                job.file_size_bytes = file_size_bytes
            if output_path is not None:
                job.output_path = output_path
            if source_path is not None:
                job.source_path = source_path
            if error is not None:
                job.error = error
            job.updated_at = time.time()

    def cleanup_expired_jobs(self, max_age_seconds: int | None = None) -> int:
        ttl = max_age_seconds if max_age_seconds is not None else settings.FILE_TTL_SECONDS
        now = time.time()
        expired_ids: list[str] = []

        with self._lock:
            for job_id, job in self._jobs.items():
                if (now - job.updated_at) > ttl and job.status in {"completed", "failed"}:
                    expired_ids.append(job_id)

            for job_id in expired_ids:
                job = self._jobs.pop(job_id, None)
                if job:
                    safe_unlink(job.source_path)
                    safe_unlink(job.output_path)

        return len(expired_ids)


job_manager = JobManager()

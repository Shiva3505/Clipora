"""Automatic cleanup for expired temporary files and completed jobs."""

from __future__ import annotations

import logging
import time
from pathlib import Path

from config import settings

logger = logging.getLogger(__name__)


def safe_unlink(path: Path | str | None) -> None:
    """Delete a file inside TEMP_DIR without raising if it does not exist."""
    if not path:
        return
    try:
        target = Path(path).resolve()
        if settings.TEMP_DIR not in target.parents and target != settings.TEMP_DIR:
            logger.warning("Refused to delete path outside TEMP_DIR: %s", target)
            return
        if target.is_file():
            target.unlink()
    except OSError as exc:
        logger.warning("Failed to delete temp file %s: %s", path, exc)


def cleanup_temp_directory(max_age_seconds: int | None = None) -> int:
    """Remove files in TEMP_DIR older than max_age_seconds (excluding .gitkeep)."""
    ttl = max_age_seconds if max_age_seconds is not None else settings.FILE_TTL_SECONDS
    now = time.time()
    removed = 0

    if not settings.TEMP_DIR.exists():
        return 0

    for entry in settings.TEMP_DIR.iterdir():
        if entry.name == ".gitkeep" or not entry.is_file():
            continue
        try:
            age = now - entry.stat().st_mtime
            if age > ttl:
                entry.unlink()
                removed += 1
        except OSError as exc:
            logger.warning("Cleanup error for %s: %s", entry.name, exc)

    if removed:
        logger.info("Cleaned up %d expired temporary file(s).", removed)
    return removed

"""Strict URL, timestamp, and filename validation helpers."""

from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse

# Allowed YouTube hostnames (exact match prevents SSRF / spoofed domains)
ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
}

YOUTUBE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")
TIMESTAMP_PATTERN = re.compile(r"^(\d{1,2}):([0-5]\d):([0-5]\d)(?:\.(\d{1,3}))?$")
MMSS_PATTERN = re.compile(r"^(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?$")


def extract_youtube_video_id(raw_url: str) -> str:
    """Validate a YouTube URL and return its canonical 11-character video ID.

    Supports:
    - https://www.youtube.com/watch?v=VIDEO_ID
    - https://youtu.be/VIDEO_ID
    - https://www.youtube.com/shorts/VIDEO_ID
    """
    if not raw_url or not isinstance(raw_url, str):
        raise ValueError("Please enter a YouTube video URL.")

    url = raw_url.strip()
    if not url:
        raise ValueError("Please enter a YouTube video URL.")

    if len(url) > 2048:
        raise ValueError("The provided URL is too long.")

    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("URL must start with http:// or https://.")

    hostname = (parsed.hostname or "").lower()
    if hostname not in ALLOWED_YOUTUBE_HOSTS:
        raise ValueError(
            "Unsupported URL. Please provide a valid YouTube link "
            "(youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...)."
        )

    # Disallow embedded credentials in URLs
    if parsed.username or parsed.password:
        raise ValueError("Invalid URL format.")

    video_id: str | None = None
    path_parts = [part for part in parsed.path.split("/") if part]

    if hostname in {"youtu.be", "www.youtu.be"}:
        if len(path_parts) >= 1:
            video_id = path_parts[0]
    else:
        if parsed.path == "/watch":
            qs = parse_qs(parsed.query)
            values = qs.get("v")
            if values:
                video_id = values[0]
        elif len(path_parts) >= 2 and path_parts[0] in {"shorts", "embed", "live"}:
            video_id = path_parts[1]

    if not video_id or not YOUTUBE_ID_PATTERN.match(video_id):
        raise ValueError(
            "Could not find a valid YouTube video ID in that URL. "
            "Please check the link and try again."
        )

    return video_id


def canonical_youtube_url(video_id: str) -> str:
    """Return a clean, canonical YouTube watch URL from a validated video ID."""
    return f"https://www.youtube.com/watch?v={video_id}"


def parse_timestamp(value: str | int | float) -> float:
    """Parse HH:MM:SS(.ms), MM:SS(.ms), or seconds into a non-negative float."""
    if isinstance(value, (int, float)):
        seconds = float(value)
        if seconds < 0:
            raise ValueError("Timestamp cannot be negative.")
        return round(seconds, 3)

    if not isinstance(value, str):
        raise ValueError("Invalid timestamp format. Use HH:MM:SS.")

    text = value.strip()
    if not text:
        raise ValueError("Timestamp cannot be empty.")

    match = TIMESTAMP_PATTERN.match(text)
    if match:
        hours, minutes, secs, ms = match.groups()
        frac = float(f"0.{ms}") if ms else 0.0
        return round(int(hours) * 3600 + int(minutes) * 60 + int(secs) + frac, 3)

    mmss = MMSS_PATTERN.match(text)
    if mmss:
        minutes, secs, ms = mmss.groups()
        frac = float(f"0.{ms}") if ms else 0.0
        return round(int(minutes) * 60 + int(secs) + frac, 3)

    raise ValueError("Invalid timestamp format. Please use HH:MM:SS (for example, 00:01:30).")


def format_timestamp(seconds: float) -> str:
    """Format seconds as HH:MM:SS."""
    total = max(0, int(round(seconds)))
    hours = total // 3600
    minutes = (total % 3600) // 60
    secs = total % 60
    return f"{hours:02d}:{minutes:02d}:{secs:02d}"


def sanitize_filename(name: str, fallback: str = "trimmed_video") -> str:
    """Create a safe download filename without path traversal or illegal chars."""
    if not name:
        return f"{fallback}.mp4"
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name)
    cleaned = re.sub(r"\s+", "_", cleaned).strip("._ ")
    if not cleaned:
        cleaned = fallback
    cleaned = cleaned[:80]
    if not cleaned.lower().endswith(".mp4"):
        cleaned = f"{cleaned}.mp4"
    return cleaned


def validate_trim_range(
    start_seconds: float,
    end_seconds: float,
    source_duration: float | None = None,
    max_clip_duration: int | None = None,
) -> None:
    """Validate start and end timestamps against each other and video duration."""
    if start_seconds < 0:
        raise ValueError("Start time cannot be negative.")
    if end_seconds <= 0:
        raise ValueError("End time must be greater than zero.")
    if end_seconds <= start_seconds:
        raise ValueError("End time must be greater than start time.")
    if source_duration is not None and source_duration > 0:
        if start_seconds >= source_duration:
            raise ValueError("Start time must be earlier than the video duration.")
        if end_seconds > source_duration + 0.5:
            raise ValueError(
                f"End time ({format_timestamp(end_seconds)}) exceeds the video duration "
                f"({format_timestamp(source_duration)})."
            )
    if max_clip_duration is not None and (end_seconds - start_seconds) > max_clip_duration:
        raise ValueError(
            f"Selected clip is too long. Maximum allowed clip duration is "
            f"{format_timestamp(max_clip_duration)}."
        )

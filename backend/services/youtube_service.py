"""YouTube metadata retrieval and permitted source acquisition via yt-dlp."""

from __future__ import annotations

import logging
import shutil
from pathlib import Path
from typing import Any, Callable

from config import settings
from services.ffmpeg_service import resolve_ffmpeg_dir_for_ytdlp, resolve_ffmpeg_path
from utils.validation import canonical_youtube_url, format_timestamp

logger = logging.getLogger(__name__)


class YouTubeServiceError(RuntimeError):
    """User-friendly error raised when YouTube metadata or source access fails."""

    def __init__(self, message: str, *, can_use_upload_fallback: bool = True) -> None:
        super().__init__(message)
        self.can_use_upload_fallback = can_use_upload_fallback


def is_ytdlp_available() -> bool:
    try:
        import yt_dlp  # noqa: F401

        return True
    except ImportError:
        return False


def _translate_ytdlp_error(raw_message: str) -> str:
    lower = raw_message.lower()
    if "private video" in lower:
        return "This video is private and cannot be accessed."
    if "age" in lower and ("restrict" in lower or "confirm your age" in lower or "sign in" in lower):
        return (
            "This video is age-restricted or requires sign-in. "
            "Please use a public video or upload a local copy instead."
        )
    if "requested format is not available" in lower:
        return (
            "The requested video quality/format is not available for this video. "
            "Please try again or upload a local video file instead."
        )
    if "video unavailable" in lower or "not available" in lower or "removed" in lower:
        return "This video is unavailable, removed, or restricted in your region."
    if "live" in lower and ("event" in lower or "stream" in lower):
        return "Live streams cannot be trimmed. Please wait until the stream ends and try again."
    if "copyright" in lower:
        return "This video cannot be processed due to copyright restrictions."
    if "failed to extract any player response" in lower:
        return (
            "YouTube did not return a player response to this cloud server (common on free hosting IPs). "
            "Please try again in a moment, or use the Upload Video tab below to trim your video file directly with FFmpeg."
        )
    if "sign in to confirm" in lower or "bot" in lower:
        return (
            "YouTube blocked automated access to this video. "
            "If you own or have permission to edit this video, upload the video file directly below."
        )
    if "timed out" in lower or "connection" in lower or "network" in lower or "getaddrinfo" in lower:
        return "Could not connect to YouTube. Please check your internet connection and try again."
    if "drm" in lower:
        return "This video is protected by DRM and cannot be processed."
    if "ffmpeg is not installed" in lower or "merging of multiple formats" in lower:
        return (
            "The server could not locate FFmpeg to merge video and audio streams. "
            "Please check the server FFmpeg configuration and try again."
        )
    return (
        "Could not retrieve this YouTube video. It may be restricted or temporarily unavailable. "
        "You can also upload a video file directly below to trim it with FFmpeg."
    )


def fetch_video_info(video_id: str) -> dict[str, Any]:
    """Fetch video metadata without downloading the media file."""
    try:
        import yt_dlp  # type: ignore
    except ImportError as exc:
        raise YouTubeServiceError(
            "yt-dlp is not installed on the server. "
            "Install backend dependencies or upload a local video file to trim."
        ) from exc

    url = canonical_youtube_url(video_id)
    base_opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "noplaylist": True,
        "extract_flat": False,
        "socket_timeout": 20,
    }

    # Try standard public player clients in order (helps on cloud datacenter IPs)
    client_attempts: list[list[str] | None] = [
        None,
        ["android", "web"],
        ["ios", "mweb"],
    ]

    info: dict[str, Any] | None = None
    last_exc: Exception | None = None
    for clients in client_attempts:
        opts = dict(base_opts)
        if clients:
            opts["extractor_args"] = {"youtube": {"player_client": clients}}
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=False)
            if info:
                break
        except Exception as exc:
            last_exc = exc
            logger.warning(
                "yt-dlp metadata fetch failed for %s (clients=%s): %s",
                video_id,
                clients or "default",
                exc,
            )

    if not info:
        raise YouTubeServiceError(_translate_ytdlp_error(str(last_exc or "No metadata returned")))

    if not info:
        raise YouTubeServiceError("No video information was returned for this URL.")

    if info.get("is_live") or info.get("live_status") == "is_live":
        raise YouTubeServiceError(
            "Live streams are not supported for trimming. "
            "Please select a regular recorded video."
        )

    duration = info.get("duration")
    if duration is None or duration <= 0:
        raise YouTubeServiceError(
            "Could not determine the video duration. Live or scheduled videos are not supported."
        )

    if duration > settings.MAX_VIDEO_DURATION_SECONDS:
        raise YouTubeServiceError(
            f"This video is too long ({format_timestamp(duration)}). "
            f"Maximum supported duration is {format_timestamp(settings.MAX_VIDEO_DURATION_SECONDS)}."
        )

    thumbnail = info.get("thumbnail") or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"

    return {
        "video_id": video_id,
        "title": info.get("title") or "Untitled YouTube Video",
        "thumbnail": thumbnail,
        "duration": int(round(duration)),
        "duration_formatted": format_timestamp(duration),
        "url": url,
        "uploader": info.get("uploader") or info.get("channel") or "",
        "is_live": False,
        "source_type": "youtube",
    }


def download_source_video(
    video_id: str,
    target_dir: Path,
    job_id: str,
    progress_callback: Callable[[float], None] | None = None,
) -> tuple[Path, dict[str, Any]]:
    """Download a permitted public YouTube source stream into target_dir.

    Never uses cookies, credentials, or DRM bypass techniques.
    """
    try:
        import yt_dlp  # type: ignore
    except ImportError as exc:
        raise YouTubeServiceError(
            "yt-dlp is not installed on the server. "
            "Please upload a local video file to trim it instead."
        ) from exc

    url = canonical_youtube_url(video_id)
    output_template = str(target_dir / f"{job_id}_source.%(ext)s")
    ffmpeg_path = resolve_ffmpeg_path()
    ffmpeg_dir = resolve_ffmpeg_dir_for_ytdlp()

    def _progress_hook(data: dict[str, Any]) -> None:
        if not progress_callback:
            return
        if data.get("status") == "downloading":
            total = data.get("total_bytes") or data.get("total_bytes_estimate")
            downloaded = data.get("downloaded_bytes")
            if total and downloaded:
                pct = min(99.0, max(0.0, (float(downloaded) / float(total)) * 100.0))
                progress_callback(pct)
        elif data.get("status") == "finished":
            progress_callback(100.0)

    # Prefer best video+audio up to 1080p when FFmpeg is available to merge,
    # otherwise fall back to the best single progressive format.
    if ffmpeg_path:
        format_candidates = [
            "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=1080]+bestaudio/best[height<=1080]/best",
            "best[ext=mp4]/best",
        ]
    else:
        format_candidates = ["best[ext=mp4]/best"]

    def _run_download(
        selected_format: str,
        include_merge_fmt: bool,
        clients: list[str] | None = None,
    ) -> dict[str, Any] | None:
        ydl_opts: dict[str, Any] = {
            "format": selected_format,
            "outtmpl": output_template,
            "noplaylist": True,
            "quiet": True,
            "no_warnings": True,
            "max_filesize": settings.MAX_UPLOAD_SIZE_BYTES,
            "socket_timeout": 30,
            "retries": 2,
            "progress_hooks": [_progress_hook],
        }
        if include_merge_fmt:
            ydl_opts["merge_output_format"] = "mp4"
        if ffmpeg_dir:
            # Point yt-dlp to a directory containing an executable literally named ffmpeg(.exe)
            ydl_opts["ffmpeg_location"] = ffmpeg_dir
        if clients:
            ydl_opts["extractor_args"] = {"youtube": {"player_client": clients}}

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            return ydl.extract_info(url, download=True)

    info: dict[str, Any] | None = None
    last_exc: Exception | None = None
    for clients in (None, ["android", "web"], ["ios", "mweb"]):
        for selected_fmt in format_candidates:
            try:
                use_merge = bool(ffmpeg_path) and "+" in selected_fmt
                info = _run_download(selected_fmt, include_merge_fmt=use_merge, clients=clients)
                if info:
                    break
            except Exception as exc:
                last_exc = exc
                logger.warning(
                    "yt-dlp download failed for %s (clients=%s, fmt=%s): %s",
                    video_id,
                    clients or "default",
                    selected_fmt,
                    exc,
                )
        if info:
            break

    if not info:
        raise YouTubeServiceError(_translate_ytdlp_error(str(last_exc or "Download failed")))

    if not info:
        raise YouTubeServiceError("Source video acquisition failed.")

    # Locate the actual downloaded file inside target_dir
    candidates = sorted(target_dir.glob(f"{job_id}_source.*"))
    candidates = [p for p in candidates if p.is_file() and p.suffix not in {".part", ".ytdl"}]
    if not candidates:
        raise YouTubeServiceError(
            "The source video could not be saved. It may exceed the maximum file size limit "
            f"({settings.MAX_UPLOAD_SIZE_MB} MB)."
        )

    source_path = candidates[0]
    if source_path.stat().st_size > settings.MAX_UPLOAD_SIZE_BYTES:
        source_path.unlink(missing_ok=True)
        raise YouTubeServiceError(
            f"The source video exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB."
        )

    return source_path, info

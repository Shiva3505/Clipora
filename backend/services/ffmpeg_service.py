"""FFmpeg video probing and trimming service with real progress parsing."""

from __future__ import annotations

import json
import logging
import shutil
import subprocess
from pathlib import Path
from typing import Callable

from config import settings

logger = logging.getLogger(__name__)


class FFmpegError(RuntimeError):
    """Raised when FFmpeg probing or trimming fails."""


def resolve_ffmpeg_path() -> str | None:
    """Find a usable ffmpeg executable."""
    configured = settings.FFMPEG_PATH
    if configured:
        found = shutil.which(configured)
        if found:
            return found
        candidate = Path(configured)
        if candidate.is_file():
            return str(candidate)

    # Optional fallback if imageio-ffmpeg is installed in the environment
    try:
        import imageio_ffmpeg  # type: ignore

        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and Path(exe).is_file():
            return exe
    except Exception:
        pass

    return None


def resolve_ffprobe_path() -> str | None:
    """Find a usable ffprobe executable."""
    configured = settings.FFPROBE_PATH
    if configured:
        found = shutil.which(configured)
        if found:
            return found
        candidate = Path(configured)
        if candidate.is_file():
            return str(candidate)
    return None


def is_ffmpeg_available() -> bool:
    return resolve_ffmpeg_path() is not None


def resolve_ffmpeg_dir_for_ytdlp() -> str | None:
    """Return a directory containing an executable literally named ffmpeg(.exe).

    yt-dlp expects ffmpeg to be named 'ffmpeg.exe' on Windows when merging formats.
    If imageio-ffmpeg provides a versioned filename (e.g. ffmpeg-win-x86_64-*.exe),
    this ensures a local copy named ffmpeg.exe exists in backend/bin/.
    """
    ffmpeg_path = resolve_ffmpeg_path()
    if not ffmpeg_path:
        return None

    exe = Path(ffmpeg_path)
    if exe.name.lower() in {"ffmpeg", "ffmpeg.exe"}:
        return str(exe.parent)

    bin_dir = Path(__file__).resolve().parent.parent / "bin"
    bin_dir.mkdir(parents=True, exist_ok=True)
    target = bin_dir / ("ffmpeg.exe" if exe.suffix.lower() == ".exe" else "ffmpeg")
    if not target.is_file() or target.stat().st_size != exe.stat().st_size:
        shutil.copy2(exe, target)
    return str(bin_dir)


def probe_media_duration(file_path: Path) -> float | None:
    """Return media duration in seconds using ffprobe, or ffmpeg stderr fallback."""
    ffprobe = resolve_ffprobe_path()
    if ffprobe:
        cmd = [
            ffprobe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "json",
            str(file_path),
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                data = json.loads(proc.stdout)
                duration = data.get("format", {}).get("duration")
                if duration is not None:
                    return round(float(duration), 3)
        except Exception as exc:
            logger.warning("ffprobe duration lookup failed: %s", exc)

    ffmpeg = resolve_ffmpeg_path()
    if ffmpeg:
        try:
            proc = subprocess.run(
                [ffmpeg, "-i", str(file_path)],
                capture_output=True,
                text=True,
                timeout=20,
                check=False,
            )
            for line in proc.stderr.splitlines():
                if "Duration:" in line:
                    part = line.split("Duration:", 1)[1].split(",", 1)[0].strip()
                    if part and part != "N/A":
                        h, m, s = part.split(":")
                        return round(int(h) * 3600 + int(m) * 60 + float(s), 3)
        except Exception as exc:
            logger.warning("ffmpeg duration fallback failed: %s", exc)

    return None


def trim_video(
    input_path: Path,
    output_path: Path,
    start_seconds: float,
    end_seconds: float,
    *,
    accurate: bool = True,
    progress_callback: Callable[[float], None] | None = None,
) -> Path:
    """Trim a video segment into an MP4 file using FFmpeg.

    When accurate=False, attempts fast stream copy (-c copy) and automatically
    falls back to re-encoding if stream copy fails.
    """
    ffmpeg = resolve_ffmpeg_path()
    if not ffmpeg:
        raise FFmpegError(
            "FFmpeg is not installed or not available on PATH on the server. "
            "Please install FFmpeg and try again."
        )

    duration = max(0.1, end_seconds - start_seconds)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    if not accurate:
        copy_cmd = [
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-ss",
            f"{start_seconds:.3f}",
            "-i",
            str(input_path),
            "-t",
            f"{duration:.3f}",
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            "-avoid_negative_ts",
            "make_zero",
            "-progress",
            "pipe:1",
            "-nostats",
            str(output_path),
        ]
        try:
            _run_ffmpeg_with_progress(copy_cmd, duration, progress_callback)
            if output_path.is_file() and output_path.stat().st_size > 0:
                return output_path
        except FFmpegError as exc:
            logger.warning("Stream copy failed, falling back to re-encoding: %s", exc)

    encode_cmd = [
        ffmpeg,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        f"{start_seconds:.3f}",
        "-i",
        str(input_path),
        "-t",
        f"{duration:.3f}",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-progress",
        "pipe:1",
        "-nostats",
        str(output_path),
    ]
    _run_ffmpeg_with_progress(encode_cmd, duration, progress_callback)

    if not output_path.is_file() or output_path.stat().st_size == 0:
        raise FFmpegError("FFmpeg finished, but the output video file was empty.")

    return output_path


def _run_ffmpeg_with_progress(
    cmd: list[str],
    target_duration: float,
    progress_callback: Callable[[float], None] | None = None,
) -> None:
    """Execute FFmpeg and stream real progress updates from -progress pipe:1."""
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1,
    )

    try:
        if proc.stdout:
            for raw_line in proc.stdout:
                line = raw_line.strip()
                if not line:
                    continue
                if progress_callback and line.startswith("out_time_us="):
                    val = line.split("=", 1)[1].strip()
                    if val.isdigit():
                        current_seconds = int(val) / 1_000_000.0
                        pct = min(99.0, max(0.0, (current_seconds / target_duration) * 100.0))
                        progress_callback(pct)
                elif progress_callback and line == "progress=end":
                    progress_callback(100.0)

        stderr_output = ""
        if proc.stderr:
            stderr_output = proc.stderr.read().strip()

        return_code = proc.wait(timeout=settings.PROCESS_TIMEOUT_SECONDS)
    except subprocess.TimeoutExpired:
        proc.kill()
        raise FFmpegError("Video processing timed out. Please try a shorter clip.")

    if return_code != 0:
        logger.error("FFmpeg error (code %s): %s", return_code, stderr_output)
        raise FFmpegError(
            "FFmpeg could not process this video segment. "
            "Please verify the source video and selected timestamps."
        )

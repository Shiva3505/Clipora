/**
 * Helpers for validating YouTube URLs and converting between HH:MM:SS and seconds.
 */

export function isValidYouTubeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;

    const host = parsed.hostname.toLowerCase();
    const allowedHosts = [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtu.be',
      'www.youtu.be',
    ];
    if (!allowedHosts.includes(host)) return false;

    const idPattern = /^[A-Za-z0-9_-]{11}$/;
    const parts = parsed.pathname.split('/').filter(Boolean);

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      return parts.length >= 1 && idPattern.test(parts[0]);
    }

    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v');
      return Boolean(v && idPattern.test(v));
    }

    if (parts.length >= 2 && ['shorts', 'embed', 'live'].includes(parts[0])) {
      return idPattern.test(parts[1]);
    }

    return false;
  } catch {
    return false;
  }
}

export function secondsToHMS(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
}

export function hmsToSeconds({ hours, minutes, seconds }) {
  const h = Number(hours) || 0;
  const m = Number(minutes) || 0;
  const s = Number(seconds) || 0;
  return h * 3600 + m * 60 + s;
}

export function formatHMS(totalSeconds) {
  const { hours, minutes, seconds } = secondsToHMS(totalSeconds);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatReadableDuration(totalSeconds) {
  const { hours, minutes, seconds } = secondsToHMS(totalSeconds);
  const parts = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
  if (seconds > 0 || parts.length === 0) {
    parts.push(`${seconds} ${seconds === 1 ? 'second' : 'seconds'}`);
  }
  return parts.join(' ');
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function validateTimestampFields(startHMS, endHMS, maxDuration) {
  const checkPart = (val, label, maxVal = null) => {
    if (val === '' || val === null || val === undefined) {
      return `${label} cannot be empty.`;
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0) {
      return `${label} must be a non-negative whole number.`;
    }
    if (maxVal !== null && num > maxVal) {
      return `${label} must be between 0 and ${maxVal}.`;
    }
    return null;
  };

  const err =
    checkPart(startHMS.hours, 'Start hours', 99) ||
    checkPart(startHMS.minutes, 'Start minutes', 59) ||
    checkPart(startHMS.seconds, 'Start seconds', 59) ||
    checkPart(endHMS.hours, 'End hours', 99) ||
    checkPart(endHMS.minutes, 'End minutes', 59) ||
    checkPart(endHMS.seconds, 'End seconds', 59);

  if (err) return err;

  const startSec = hmsToSeconds(startHMS);
  const endSec = hmsToSeconds(endHMS);

  if (startSec < 0) return 'Start time cannot be negative.';
  if (endSec <= startSec) return 'End time must be greater than start time.';
  if (maxDuration > 0 && endSec > maxDuration) {
    return `End time cannot exceed the video duration (${formatHMS(maxDuration)}).`;
  }

  return null;
}

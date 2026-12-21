import React, { useRef } from 'react';
import { Clock, ExternalLink, Info, Play } from 'lucide-react';
import { formatHMS, formatReadableDuration, hmsToSeconds } from '../utils/time';

export default function VideoInfoCard({
  video,
  localPreviewUrl,
  startHMS,
  endHMS,
  embedStart,
  onPreviewClip,
}) {
  const localVideoRef = useRef(null);
  const startSec = hmsToSeconds(startHMS);
  const endSec = hmsToSeconds(endHMS);

  const handleJumpLocal = (timeSec) => {
    const el = localVideoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(timeSec, el.duration || timeSec));
    el.play().catch(() => {});
  };

  const youtubeEmbedSrc =
    video.source_type === 'youtube' && video.video_id
      ? `https://www.youtube-nocookie.com/embed/${video.video_id}?rel=0&modestbranding=1${
          embedStart > 0 ? `&start=${Math.floor(embedStart)}&autoplay=1` : ''
        }`
      : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#12141c]">
      {/* Embedded Preview Player */}
      <div className="relative aspect-video w-full bg-black">
        {youtubeEmbedSrc ? (
          <iframe
            key={youtubeEmbedSrc}
            src={youtubeEmbedSrc}
            title={video.title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : localPreviewUrl ? (
          <video
            ref={localVideoRef}
            src={localPreviewUrl}
            controls
            className="h-full w-full bg-black"
          />
        ) : (
          <img
            src={video.thumbnail}
            alt={video.title}
            className="h-full w-full object-cover opacity-90"
          />
        )}
      </div>

      {/* Metadata & Preview Controls */}
      <div className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            {video.thumbnail && (
              <img
                src={video.thumbnail}
                alt={video.title}
                className="hidden h-16 w-28 shrink-0 rounded-lg border border-slate-200 object-cover sm:block dark:border-zinc-800"
              />
            )}
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
                {video.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Clock className="h-3.5 w-3.5 text-violet-500" />
                  {formatHMS(video.duration)} ({formatReadableDuration(video.duration)})
                </span>
                {video.uploader && <span>{video.uploader}</span>}
              </div>
              {video.url && (
                <a
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate text-xs text-violet-600 hover:underline dark:text-violet-400"
                >
                  <span className="truncate">{video.url}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {video.source_type === 'youtube' ? (
              <button
                type="button"
                onClick={() => onPreviewClip(startSec)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-violet-500/40 hover:text-violet-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-violet-500/50 dark:hover:text-violet-300"
              >
                <Play className="h-3.5 w-3.5" />
                Preview from {formatHMS(startSec)}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleJumpLocal(startSec)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-violet-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start ({formatHMS(startSec)})
                </button>
                <button
                  type="button"
                  onClick={() => handleJumpLocal(Math.max(startSec, endSec - 3))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-violet-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  End ({formatHMS(endSec)})
                </button>
              </>
            )}
          </div>
        </div>

        {video.source_type === 'youtube' && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
            <span>
              The embedded YouTube player is for preview only and does not expose downloadable
              streams directly. Trimming is handled separately on the backend using a permitted
              source acquisition method and FFmpeg.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

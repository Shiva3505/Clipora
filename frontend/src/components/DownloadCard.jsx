import React from 'react';
import { CheckCircle2, Download, Scissors, FileVideo, Clock, HardDrive } from 'lucide-react';
import { formatFileSize, formatHMS, formatReadableDuration } from '../utils/time';
import { getDownloadUrl } from '../services/api';

export default function DownloadCard({ job, onTrimAnother }) {
  if (!job || job.status !== 'completed') return null;

  const downloadUrl = getDownloadUrl(job.job_id);

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-white p-6 shadow-sm sm:p-7 dark:bg-[#12141c]">
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-8 w-8" />
        </div>

        <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
          Your trimmed video is ready!
        </h3>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400">
          Click the button below to save your MP4 clip to your device.
        </p>

        <div className="mt-6 grid w-full max-w-lg gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
            <FileVideo className="mx-auto mb-1 h-4 w-4 text-violet-500" />
            <div className="text-[11px] text-slate-500 dark:text-zinc-500">Filename</div>
            <div
              className="mt-0.5 truncate font-mono text-xs font-medium text-slate-800 dark:text-zinc-200"
              title={job.output_filename}
            >
              {job.output_filename}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
            <Clock className="mx-auto mb-1 h-4 w-4 text-violet-500" />
            <div className="text-[11px] text-slate-500 dark:text-zinc-500">Duration</div>
            <div
              className="mt-0.5 font-mono text-xs font-medium text-slate-800 dark:text-zinc-200"
              title={formatReadableDuration(job.clip_duration)}
            >
              {formatHMS(job.clip_duration)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
            <HardDrive className="mx-auto mb-1 h-4 w-4 text-violet-500" />
            <div className="text-[11px] text-slate-500 dark:text-zinc-500">File Size</div>
            <div className="mt-0.5 font-mono text-xs font-medium text-slate-800 dark:text-zinc-200">
              {formatFileSize(job.file_size_bytes)}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <a
            href={downloadUrl}
            download={job.output_filename}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-sm shadow-violet-600/25 transition-colors hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          >
            <Download className="h-4 w-4" />
            Download Video
          </a>

          <button
            type="button"
            onClick={onTrimAnother}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Scissors className="h-4 w-4" />
            Trim Another Video
          </button>
        </div>

        <p className="mt-4 text-xs text-slate-500 dark:text-zinc-500">
          Temporary output files are automatically cleaned up after expiration.
        </p>
      </div>
    </div>
  );
}

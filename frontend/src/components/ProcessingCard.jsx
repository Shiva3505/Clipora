import React from 'react';
import { Loader2, CheckCircle2, AlertCircle, RotateCcw } from 'lucide-react';

const STEPS = [
  { key: 'preparing', label: 'Preparing video...' },
  { key: 'retrieving', label: 'Retrieving video...' },
  { key: 'trimming', label: 'Trimming video...' },
  { key: 'finalizing', label: 'Finalizing output...' },
];

const STEP_INDEX = {
  queued: 0,
  preparing: 0,
  retrieving: 1,
  trimming: 2,
  finalizing: 3,
  completed: 4,
};

export default function ProcessingCard({ job, onRetry }) {
  if (!job) return null;

  const isFailed = job.status === 'failed';
  const currentIdx = STEP_INDEX[job.status] ?? 0;
  const visibleSteps =
    job.source_type === 'upload' ? STEPS.filter((s) => s.key !== 'retrieving') : STEPS;

  const hasNumericProgress = typeof job.progress === 'number' && Number.isFinite(job.progress);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-[#12141c]">
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isFailed
              ? 'bg-red-500/10 text-red-600 dark:text-red-400'
              : 'bg-violet-500/10 text-violet-600 dark:text-violet-400'
          }`}
        >
          {isFailed ? (
            <AlertCircle className="h-5 w-5" />
          ) : (
            <Loader2 className="h-5 w-5 animate-spin" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {isFailed ? 'Processing Failed' : job.message || 'Processing video...'}
            </h3>
            {!isFailed && hasNumericProgress && (
              <span className="font-mono text-sm font-semibold text-violet-600 dark:text-violet-400">
                {Math.round(job.progress)}%
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            {isFailed
              ? job.error || 'Could not process this video. Please check the URL and timestamps.'
              : 'Please keep this tab open while FFmpeg creates your MP4 clip.'}
          </p>
        </div>
      </div>

      {/* Real backend progress bar */}
      {!isFailed && (
        <div className="mt-5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
            {hasNumericProgress ? (
              <div
                className="h-full rounded-full bg-violet-600 transition-[width] duration-300"
                style={{ width: `${Math.max(2, Math.min(100, job.progress))}%` }}
              />
            ) : (
              <div className="h-full w-1/3 animate-pulse rounded-full bg-violet-600/70" />
            )}
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {visibleSteps.map((step) => {
              const stepIdx = STEP_INDEX[step.key];
              const done = currentIdx > stepIdx;
              const active = currentIdx === stepIdx;
              return (
                <div
                  key={step.key}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                    active
                      ? 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                      : done
                      ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-200 text-slate-400 dark:border-zinc-800 dark:text-zinc-600'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : active ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-current opacity-50" />
                  )}
                  <span>{step.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isFailed && onRetry && (
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-4 w-4" />
            Try Again
          </button>
        </div>
      )}
    </div>
  );
}

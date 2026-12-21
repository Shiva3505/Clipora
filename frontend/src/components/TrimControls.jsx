import React, { useState } from 'react';
import {
  Scissors,
  RotateCcw,
  AlertCircle,
  Zap,
  Crosshair,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import {
  formatHMS,
  formatReadableDuration,
  hmsToSeconds,
  secondsToHMS,
} from '../utils/time';

function TimeFieldGroup({ label, value, onChange, prefix, maxDuration }) {
  const [focusedField, setFocusedField] = useState(null);
  const [draftValue, setDraftValue] = useState('');

  const fields = [
    { key: 'hours', title: 'HH', max: 99, aria: `${label} hours` },
    { key: 'minutes', title: 'MM', max: 59, aria: `${label} minutes` },
    { key: 'seconds', title: 'SS', max: 59, aria: `${label} seconds` },
  ];

  const handleFocus = (field, e) => {
    setFocusedField(field.key);
    const current = value[field.key] === '' ? '' : String(Number(value[field.key]) || 0);
    setDraftValue(current);
    // Select text so typing immediately replaces the existing digits
    requestAnimationFrame(() => e.target.select());
  };

  const handleChange = (field, raw) => {
    const cleaned = raw.replace(/\D/g, '').slice(-2);
    setDraftValue(cleaned);
    if (cleaned === '') {
      onChange({ ...value, [field.key]: '' });
      return;
    }
    const parsed = parseInt(cleaned, 10);
    if (!Number.isNaN(parsed)) {
      onChange({ ...value, [field.key]: parsed });
    }
  };

  const handleBlur = (field) => {
    setFocusedField(null);
    const rawNum = draftValue === '' ? 0 : parseInt(draftValue, 10);
    const safe = Number.isNaN(rawNum) ? 0 : Math.min(field.max, Math.max(0, rawNum));
    onChange({ ...value, [field.key]: safe });
    setDraftValue('');
  };

  const stepTotalSeconds = (delta) => {
    const currentTotal = hmsToSeconds(value);
    const upperBound = maxDuration > 0 ? Math.floor(maxDuration) : 99 * 3600 + 59 * 60 + 59;
    const nextTotal = Math.min(upperBound, Math.max(0, currentTotal + delta));
    onChange(secondsToHMS(nextTotal));
  };

  const stepDeltaForField = (key, sign) => {
    if (key === 'hours') return sign * 3600;
    if (key === 'minutes') return sign * 60;
    return sign * 1;
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
          {label}
        </span>
        <span className="font-mono text-xs text-slate-500 dark:text-zinc-500">HH:MM:SS</span>
      </div>
      <div className="flex items-center gap-1.5">
        {fields.map((field, idx) => {
          const isFocused = focusedField === field.key;
          const displayVal = isFocused
            ? draftValue
            : value[field.key] === ''
            ? '00'
            : String(Number(value[field.key]) || 0).padStart(2, '0');

          return (
            <React.Fragment key={field.key}>
              <div className="flex flex-1 flex-col items-center">
                <button
                  type="button"
                  onClick={() => stepTotalSeconds(stepDeltaForField(field.key, 1))}
                  aria-label={`Increase ${field.aria}`}
                  title={`+1 ${field.title}`}
                  className="mb-1 flex h-6 w-full items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-600 active:scale-95 dark:border-zinc-700/80 dark:bg-[#12141c] dark:text-zinc-400 dark:hover:border-violet-500/50 dark:hover:text-violet-300"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>

                <label htmlFor={`${prefix}-${field.key}`} className="sr-only">
                  {field.aria}
                </label>
                <input
                  id={`${prefix}-${field.key}`}
                  type="text"
                  inputMode="numeric"
                  value={displayVal}
                  onFocus={(e) => handleFocus(field, e)}
                  onChange={(e) => handleChange(field, e.target.value)}
                  onBlur={() => handleBlur(field)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      stepTotalSeconds(stepDeltaForField(field.key, 1));
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      stepTotalSeconds(stepDeltaForField(field.key, -1));
                    }
                  }}
                  placeholder="00"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-center font-mono text-base font-semibold text-slate-900 transition-colors focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 dark:border-zinc-700 dark:bg-[#12141c] dark:text-white"
                />

                <button
                  type="button"
                  onClick={() => stepTotalSeconds(stepDeltaForField(field.key, -1))}
                  aria-label={`Decrease ${field.aria}`}
                  title={`-1 ${field.title}`}
                  className="mt-1 flex h-6 w-full items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-violet-600 active:scale-95 dark:border-zinc-700/80 dark:bg-[#12141c] dark:text-zinc-400 dark:hover:border-violet-500/50 dark:hover:text-violet-300"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                <span className="mt-1 block text-center text-[10px] font-medium text-slate-500 dark:text-zinc-500">
                  {field.title}
                </span>
              </div>
              {idx < 2 && (
                <span className="mb-4 font-mono text-lg font-bold text-slate-400 dark:text-zinc-600">
                  :
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

export default function TrimControls({
  duration,
  startHMS,
  endHMS,
  onStartChange,
  onEndChange,
  onReset,
  onTrim,
  accurate,
  onAccurateChange,
  validationError,
  disabled,
}) {
  const safeDuration = Math.max(1, Math.floor(duration || 1));
  const startSec = Math.min(safeDuration, Math.max(0, hmsToSeconds(startHMS)));
  const endSec = Math.min(safeDuration, Math.max(0, hmsToSeconds(endHMS)));
  const selectedSeconds = Math.max(0, endSec - startSec);

  const startPct = (startSec / safeDuration) * 100;
  const endPct = (endSec / safeDuration) * 100;

  const handleSliderStart = (val) => {
    const next = Math.min(Number(val), Math.max(0, endSec - 1));
    onStartChange(secondsToHMS(next));
  };

  const handleSliderEnd = (val) => {
    const next = Math.max(Number(val), Math.min(safeDuration, startSec + 1));
    onEndChange(secondsToHMS(next));
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-[#12141c]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Select Clip Range
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Click the arrows, type exact timestamps, or drag the timeline handles.
          </p>
        </div>

        <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-3.5 py-2 text-right">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
            Selected Duration
          </div>
          <div className="font-mono text-sm font-semibold text-violet-800 dark:text-violet-200">
            {formatHMS(selectedSeconds)}{' '}
            <span className="font-sans text-xs font-normal opacity-80">
              ({formatReadableDuration(selectedSeconds)})
            </span>
          </div>
        </div>
      </div>

      {/* Simple Dual-Handle Timeline */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="relative flex h-6 items-center">
          <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-zinc-800" />
          <div
            className="pointer-events-none absolute h-2 rounded-full bg-violet-600"
            style={{
              left: `${Math.min(startPct, endPct)}%`,
              width: `${Math.max(0, endPct - startPct)}%`,
            }}
          />
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={1}
            value={startSec}
            onChange={(e) => handleSliderStart(e.target.value)}
            aria-label="Start time slider"
            className={`trim-slider absolute inset-0 h-full w-full ${
              startSec > safeDuration / 2 ? 'z-20' : 'z-10'
            }`}
          />
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={1}
            value={endSec}
            onChange={(e) => handleSliderEnd(e.target.value)}
            aria-label="End time slider"
            className={`trim-slider absolute inset-0 h-full w-full ${
              startSec > safeDuration / 2 ? 'z-10' : 'z-20'
            }`}
          />
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-500 dark:text-zinc-500">
          <span>00:00:00</span>
          <span>{formatHMS(safeDuration)}</span>
        </div>
      </div>

      {/* Timestamp Inputs */}
      <div className="grid gap-4 sm:grid-cols-2">
        <TimeFieldGroup
          label="Start Time"
          value={startHMS}
          onChange={onStartChange}
          prefix="start"
          maxDuration={safeDuration}
        />
        <TimeFieldGroup
          label="End Time"
          value={endHMS}
          onChange={onEndChange}
          prefix="end"
          maxDuration={safeDuration}
        />
      </div>

      {/* Trim Mode Toggle */}
      <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900/40">
        <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
          Trimming precision
        </span>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onAccurateChange(true)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              accurate
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            Frame-Accurate
          </button>
          <button
            type="button"
            onClick={() => onAccurateChange(false)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              !accurate
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            Fast Copy
          </button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Actions */}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onReset}
          disabled={disabled}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <RotateCcw className="h-4 w-4" />
          Reset
        </button>

        <button
          type="button"
          onClick={onTrim}
          disabled={disabled || Boolean(validationError)}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-sm shadow-violet-600/25 transition-colors hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/40 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Scissors className="h-4 w-4" />
          Trim Video
        </button>
      </div>
    </div>
  );
}

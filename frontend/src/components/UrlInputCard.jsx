import React from 'react';
import { ClipboardPaste, Link2, Loader2, Upload, AlertCircle, X } from 'lucide-react';

export default function UrlInputCard({
  mode,
  onModeChange,
  url,
  onUrlChange,
  onLoadVideo,
  loading,
  error,
  onClearError,
  showUploadHint,
  onFileSelected,
  uploadedFile,
}) {
  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onUrlChange(text.trim());
        onClearError();
      }
    } catch {
      onClearError();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onLoadVideo();
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-[#12141c]">
      {/* Mode Switcher */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-zinc-800 dark:bg-zinc-900/90">
          <button
            type="button"
            onClick={() => onModeChange('youtube')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              mode === 'youtube'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Link2 className="h-4 w-4" />
            YouTube URL
          </button>
          <button
            type="button"
            onClick={() => onModeChange('upload')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              mode === 'upload'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload Video
          </button>
        </div>

        <span className="text-xs text-slate-500 dark:text-zinc-500">
          Only trim content you own or have permission to edit.
        </span>
      </div>

      {mode === 'youtube' ? (
        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="youtube-url" className="sr-only">
            YouTube video URL
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
              <input
                id="youtube-url"
                type="text"
                value={url}
                onChange={(e) => {
                  onUrlChange(e.target.value);
                  if (error) onClearError();
                }}
                placeholder="Paste your YouTube video URL here..."
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-24 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 dark:border-zinc-700/80 dark:bg-zinc-900/80 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {url && (
                  <button
                    type="button"
                    onClick={() => {
                      onUrlChange('');
                      onClearError();
                    }}
                    title="Clear URL"
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/25 transition-colors hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading...
                </>
              ) : (
                'Load Video'
              )}
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-zinc-500">
            Supports <code className="font-mono">youtube.com/watch?v=...</code>,{' '}
            <code className="font-mono">youtu.be/...</code>, and{' '}
            <code className="font-mono">youtube.com/shorts/...</code>
          </p>
        </form>
      ) : (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition-colors hover:border-violet-500/60 hover:bg-violet-500/5 dark:border-zinc-700 dark:bg-zinc-900/50 dark:hover:border-violet-500/60">
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Upload className="h-5 w-5" />
          </span>
          <span className="text-sm font-medium text-slate-900 dark:text-zinc-100">
            {uploadedFile ? uploadedFile.name : 'Choose a local video file to trim'}
          </span>
          <span className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            MP4, MOV, MKV, WebM, M4V, or AVI • Processed locally with FFmpeg
          </span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-msvideo,.mp4,.mov,.mkv,.webm,.m4v,.avi"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
            }}
          />
        </label>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="leading-relaxed">{error}</p>
          </div>
          {showUploadHint && mode === 'youtube' && (
            <button
              type="button"
              onClick={() => onModeChange('upload')}
              className="ml-6 inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-500/30 bg-white/80 px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-white dark:bg-zinc-900/70 dark:text-red-200 dark:hover:bg-zinc-900"
            >
              <Upload className="h-3.5 w-3.5" />
              Switch to Upload Video File
            </button>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import UrlInputCard from './components/UrlInputCard';
import VideoInfoCard from './components/VideoInfoCard';
import TrimControls from './components/TrimControls';
import ProcessingCard from './components/ProcessingCard';
import DownloadCard from './components/DownloadCard';
import AboutSection from './components/AboutSection';
import {
  checkHealth,
  fetchJobStatus,
  fetchVideoInfo,
  startTrimJob,
  startUploadTrimJob,
} from './services/api';
import {
  formatHMS,
  isValidYouTubeUrl,
  secondsToHMS,
  validateTimestampFields,
} from './utils/time';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [health, setHealth] = useState(null);

  const [mode, setMode] = useState('youtube'); // 'youtube' | 'upload'
  const [url, setUrl] = useState('');
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [urlError, setUrlError] = useState('');
  const [showUploadHint, setShowUploadHint] = useState(false);

  const [video, setVideo] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [embedStart, setEmbedStart] = useState(0);

  const [startHMS, setStartHMS] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [endHMS, setEndHMS] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [accurate, setAccurate] = useState(true);

  const [job, setJob] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const pollRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const parseHmsParam = (raw) => {
    if (!raw) return null;
    const parts = raw.split(':').map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n) || n < 0)) return null;
    return { hours: parts[0], minutes: parts[1], seconds: parts[2] };
  };

  useEffect(() => {
    checkHealth().then(setHealth);

    // Pre-fill URL and timestamps when launched from the Clipora Chrome extension
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('url');
    const paramStart = parseHmsParam(params.get('start'));
    const paramEnd = parseHmsParam(params.get('end'));
    if (paramUrl) setUrl(paramUrl);
    if (paramStart) setStartHMS(paramStart);
    if (paramEnd) setEndHMS(paramEnd);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const resetTimestampsForDuration = (durationSec) => {
    setStartHMS({ hours: 0, minutes: 0, seconds: 0 });
    const defaultEnd = Math.min(Math.floor(durationSec), 60);
    setEndHMS(secondsToHMS(defaultEnd > 0 ? defaultEnd : Math.floor(durationSec)));
  };

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    stopPolling();
    setMode(nextMode);
    setUrlError('');
    setShowUploadHint(false);
    setVideo(null);
    setJob(null);
    setEmbedStart(0);
    if (nextMode === 'youtube' && localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl('');
      setUploadedFile(null);
    }
  };

  const handleLoadVideo = async () => {
    const trimmed = url.trim();
    if (!trimmed) {
      setUrlError('Please paste a YouTube video URL before loading.');
      setShowUploadHint(false);
      return;
    }

    if (!isValidYouTubeUrl(trimmed)) {
      setUrlError(
        'Invalid YouTube URL. Please use a valid link such as youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...'
      );
      setShowUploadHint(false);
      return;
    }

    stopPolling();
    setLoadingInfo(true);
    setUrlError('');
    setShowUploadHint(false);
    setVideo(null);
    setJob(null);
    setEmbedStart(0);

    try {
      const info = await fetchVideoInfo(trimmed);
      setVideo(info);
      resetTimestampsForDuration(info.duration);
    } catch (err) {
      setUrlError(err.message || 'Could not load video information.');
      setShowUploadHint(Boolean(err.canUseUploadFallback));
    } finally {
      setLoadingInfo(false);
    }
  };

  const handleFileSelected = (file) => {
    stopPolling();
    setUrlError('');
    setShowUploadHint(false);
    setJob(null);

    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }

    const previewUrl = URL.createObjectURL(file);
    setUploadedFile(file);
    setLocalPreviewUrl(previewUrl);

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = previewUrl;
    probe.onloadedmetadata = () => {
      const duration = Math.max(1, Math.round(probe.duration || 0));
      setVideo({
        title: file.name,
        duration,
        duration_formatted: formatHMS(duration),
        url: '',
        uploader: 'Local video file',
        source_type: 'upload',
      });
      resetTimestampsForDuration(duration);
    };
    probe.onerror = () => {
      setUrlError(
        'This file could not be previewed in the browser. Please choose a valid MP4, WebM, MOV, or MKV video.'
      );
      URL.revokeObjectURL(previewUrl);
      setUploadedFile(null);
      setLocalPreviewUrl('');
    };
  };

  const validationError = useMemo(() => {
    if (!video) return null;
    return validateTimestampFields(startHMS, endHMS, video.duration);
  }, [video, startHMS, endHMS]);

  const startPollingJob = (jobId) => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const latest = await fetchJobStatus(jobId);
        setJob(latest);
        if (latest.status === 'completed' || latest.status === 'failed') {
          stopPolling();
        }
      } catch (err) {
        stopPolling();
        setJob((prev) =>
          prev
            ? {
                ...prev,
                status: 'failed',
                message: 'Processing failed.',
                error: err.message,
              }
            : null
        );
      }
    }, 800);
  };

  const handleTrim = async () => {
    if (!video || validationError) return;

    const startTime = formatHMS(
      Number(startHMS.hours) * 3600 + Number(startHMS.minutes) * 60 + Number(startHMS.seconds)
    );
    const endTime = formatHMS(
      Number(endHMS.hours) * 3600 + Number(endHMS.minutes) * 60 + Number(endHMS.seconds)
    );

    setSubmitting(true);
    setUrlError('');
    setJob({
      job_id: 'pending',
      status: 'preparing',
      message: 'Preparing video...',
      progress: null,
      source_type: video.source_type,
    });

    try {
      const created =
        video.source_type === 'upload' && uploadedFile
          ? await startUploadTrimJob({ file: uploadedFile, startTime, endTime, accurate })
          : await startTrimJob({ url: video.url, startTime, endTime, accurate });

      setJob(created);
      startPollingJob(created.job_id);
    } catch (err) {
      setJob({
        job_id: 'error',
        status: 'failed',
        message: 'Processing failed.',
        error: err.message || 'Could not start trimming.',
        source_type: video.source_type,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrimAnother = () => {
    stopPolling();
    setJob(null);
    setVideo(null);
    setUrl('');
    setUrlError('');
    setShowUploadHint(false);
    setEmbedStart(0);
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl('');
    }
    setUploadedFile(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isProcessing =
    submitting ||
    (job && ['queued', 'preparing', 'retrieving', 'trimming', 'finalizing'].includes(job.status));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b0c10] dark:text-zinc-100">
      <Navbar darkMode={darkMode} onToggleTheme={() => setDarkMode((prev) => !prev)} />

      <main className="mx-auto max-w-4xl px-4 sm:px-6">
        <Hero />

        {health && !health.ffmpeg_available && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>FFmpeg not detected on the backend.</strong> Install FFmpeg and restart the
              FastAPI server before trimming videos.
            </span>
          </div>
        )}

        <div className="space-y-6">
          <UrlInputCard
            mode={mode}
            onModeChange={handleModeChange}
            url={url}
            onUrlChange={setUrl}
            onLoadVideo={handleLoadVideo}
            loading={loadingInfo}
            error={urlError}
            onClearError={() => {
              setUrlError('');
              setShowUploadHint(false);
            }}
            showUploadHint={showUploadHint}
            onFileSelected={handleFileSelected}
            uploadedFile={uploadedFile}
          />

          {video && (
            <VideoInfoCard
              video={video}
              localPreviewUrl={localPreviewUrl}
              startHMS={startHMS}
              endHMS={endHMS}
              embedStart={embedStart}
              onPreviewClip={(sec) => setEmbedStart(sec)}
            />
          )}

          {video && (!job || job.status === 'failed') && (
            <TrimControls
              duration={video.duration}
              startHMS={startHMS}
              endHMS={endHMS}
              onStartChange={setStartHMS}
              onEndChange={setEndHMS}
              onReset={() => resetTimestampsForDuration(video.duration)}
              onTrim={handleTrim}
              accurate={accurate}
              onAccurateChange={setAccurate}
              validationError={validationError}
              disabled={isProcessing}
            />
          )}

          {job && job.status !== 'completed' && (
            <ProcessingCard job={job} onRetry={() => setJob(null)} />
          )}

          {job && job.status === 'completed' && (
            <DownloadCard job={job} onTrimAnother={handleTrimAnother} />
          )}
        </div>

        <AboutSection />
      </main>
    </div>
  );
}

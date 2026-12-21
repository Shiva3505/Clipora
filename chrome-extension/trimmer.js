const els = {
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('fileInput'),
  fileLabel: document.getElementById('fileLabel'),
  workspace: document.getElementById('workspace'),
  videoPlayer: document.getElementById('videoPlayer'),
  videoMeta: document.getElementById('videoMeta'),
  useCurrentStart: document.getElementById('useCurrentStart'),
  useCurrentEnd: document.getElementById('useCurrentEnd'),
  previewSegment: document.getElementById('previewSegment'),
  startSlider: document.getElementById('startSlider'),
  endSlider: document.getElementById('endSlider'),
  rangeFill: document.getElementById('rangeFill'),
  maxDurationLabel: document.getElementById('maxDurationLabel'),
  startInput: document.getElementById('startInput'),
  endInput: document.getElementById('endInput'),
  selectedDuration: document.getElementById('selectedDuration'),
  errorBox: document.getElementById('errorBox'),
  resetBtn: document.getElementById('resetBtn'),
  trimBtn: document.getElementById('trimBtn'),
  progressCard: document.getElementById('progressCard'),
  progressLabel: document.getElementById('progressLabel'),
  progressPct: document.getElementById('progressPct'),
  progressFill: document.getElementById('progressFill'),
  cancelTrim: document.getElementById('cancelTrim'),
  downloadCard: document.getElementById('downloadCard'),
  outputMeta: document.getElementById('outputMeta'),
  outputPreview: document.getElementById('outputPreview'),
  downloadLink: document.getElementById('downloadLink'),
  trimAnother: document.getElementById('trimAnother'),
};

let sourceUrl = '';
let outputUrl = '';
let sourceFileName = 'video';
let videoDuration = 0;
let activeRecorder = null;
let trimCancelled = false;
let previewStopTimer = null;

function formatHMS(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function parseHMS(text) {
  const parts = (text || '').trim().split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function formatSize(bytes) {
  if (!bytes) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function showError(msg) {
  if (!msg) {
    els.errorBox.textContent = '';
    els.errorBox.classList.add('hidden');
    return;
  }
  els.errorBox.textContent = msg;
  els.errorBox.classList.remove('hidden');
}

function updateRangeUI() {
  const start = parseHMS(els.startInput.value);
  const end = parseHMS(els.endInput.value);
  if (start === null || end === null) {
    showError('Please enter valid timestamps in HH:MM:SS format.');
    els.selectedDuration.textContent = 'Invalid';
    els.trimBtn.disabled = true;
    return;
  }
  if (end <= start) {
    showError('End time must be greater than start time.');
    els.selectedDuration.textContent = 'Invalid';
    els.trimBtn.disabled = true;
    return;
  }
  if (videoDuration > 0 && end > Math.ceil(videoDuration)) {
    showError(`End time cannot exceed video duration (${formatHMS(videoDuration)}).`);
    els.selectedDuration.textContent = 'Invalid';
    els.trimBtn.disabled = true;
    return;
  }

  showError('');
  els.trimBtn.disabled = false;
  els.selectedDuration.textContent = formatHMS(end - start);
  els.startSlider.value = String(Math.min(videoDuration, start));
  els.endSlider.value = String(Math.min(videoDuration, end));

  const safeDur = Math.max(1, videoDuration);
  const leftPct = (Math.min(safeDur, start) / safeDur) * 100;
  const rightPct = (Math.min(safeDur, end) / safeDur) * 100;
  els.rangeFill.style.left = `${leftPct}%`;
  els.rangeFill.style.width = `${Math.max(0, rightPct - leftPct)}%`;
}

function resetRange() {
  els.startInput.value = '00:00:00';
  const defaultEnd = Math.min(Math.floor(videoDuration), 30);
  els.endInput.value = formatHMS(Math.max(1, defaultEnd || Math.floor(videoDuration)));
  updateRangeUI();
}

function loadFile(file) {
  if (!file || !file.type.startsWith('video/')) {
    showError('Please choose a valid video file (MP4, WebM, MOV, MKV).');
    return;
  }

  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  sourceUrl = URL.createObjectURL(file);
  sourceFileName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'clip';

  els.fileLabel.textContent = file.name;
  els.videoPlayer.src = sourceUrl;
  els.downloadCard.classList.add('hidden');
  els.progressCard.classList.add('hidden');

  els.videoPlayer.onloadedmetadata = () => {
    videoDuration = els.videoPlayer.duration || 0;
    els.workspace.classList.remove('hidden');
    els.videoMeta.textContent = `${file.name} • ${formatHMS(videoDuration)} • ${formatSize(file.size)}`;
    els.startSlider.max = String(videoDuration);
    els.endSlider.max = String(videoDuration);
    els.maxDurationLabel.textContent = formatHMS(videoDuration);
    resetRange();
  };

  els.videoPlayer.onerror = () => {
    showError('This video format cannot be decoded by Chrome. Try an MP4 or WebM file.');
  };
}

function pickSupportedMimeType() {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

function waitForSeek(video, targetTime) {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = targetTime;
  });
}

async function trimAndDownload() {
  const start = parseHMS(els.startInput.value);
  const end = parseHMS(els.endInput.value);
  if (start === null || end === null || end <= start || !sourceUrl) return;

  const clipDuration = end - start;
  trimCancelled = false;
  els.trimBtn.disabled = true;
  els.downloadCard.classList.add('hidden');
  els.progressCard.classList.remove('hidden');
  els.progressLabel.textContent = 'Preparing video segment...';
  els.progressPct.textContent = '0%';
  els.progressFill.style.width = '0%';

  // Use a dedicated hidden-volume playback element so trimming stays smooth
  const captureVideo = document.createElement('video');
  captureVideo.src = sourceUrl;
  captureVideo.playsInline = true;
  captureVideo.muted = false;
  captureVideo.volume = 1;

  await new Promise((resolve, reject) => {
    captureVideo.onloadedmetadata = resolve;
    captureVideo.onerror = () => reject(new Error('Could not read source video for trimming.'));
  });

  await waitForSeek(captureVideo, start);

  if (typeof captureVideo.captureStream !== 'function') {
    throw new Error('Your browser does not support video captureStream().');
  }

  const stream = captureVideo.captureStream();
  const mimeType = pickSupportedMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  activeRecorder = recorder;
  const chunks = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const finished = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  els.progressLabel.textContent = 'Recording trimmed clip in real time...';
  recorder.start(250);
  await captureVideo.play();

  const stopCheck = setInterval(() => {
    if (trimCancelled) {
      clearInterval(stopCheck);
      captureVideo.pause();
      if (recorder.state !== 'inactive') recorder.stop();
      return;
    }
    const elapsed = Math.max(0, captureVideo.currentTime - start);
    const pct = Math.min(100, Math.round((elapsed / clipDuration) * 100));
    els.progressPct.textContent = `${pct}%`;
    els.progressFill.style.width = `${pct}%`;

    if (captureVideo.currentTime >= end || captureVideo.ended) {
      clearInterval(stopCheck);
      captureVideo.pause();
      if (recorder.state !== 'inactive') recorder.stop();
    }
  }, 150);

  await finished;
  activeRecorder = null;
  stream.getTracks().forEach((t) => t.stop());

  if (trimCancelled) {
    els.progressCard.classList.add('hidden');
    els.trimBtn.disabled = false;
    return;
  }

  const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = URL.createObjectURL(blob);

  const safeStart = formatHMS(start).replace(/:/g, '-');
  const safeEnd = formatHMS(end).replace(/:/g, '-');
  const outName = `${sourceFileName}_${safeStart}_to_${safeEnd}.webm`;

  els.progressCard.classList.add('hidden');
  els.downloadCard.classList.remove('hidden');
  els.outputPreview.src = outputUrl;
  els.outputMeta.textContent = `${outName} • ${formatHMS(clipDuration)} • ${formatSize(blob.size)}`;
  els.downloadLink.href = outputUrl;
  els.downloadLink.download = outName;
  els.trimBtn.disabled = false;

  // Automatically trigger Chrome download
  try {
    await chrome.downloads.download({
      url: outputUrl,
      filename: outName,
      saveAs: true,
    });
  } catch {
    // User still has the explicit Download Video button on screen
  }
}

els.fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) loadFile(file);
});

['dragenter', 'dragover'].forEach((evt) => {
  els.dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    els.dropzone.classList.add('drag');
  });
});

['dragleave', 'drop'].forEach((evt) => {
  els.dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    els.dropzone.classList.remove('drag');
  });
});

els.dropzone.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (file) loadFile(file);
});

els.startSlider.addEventListener('input', () => {
  const start = Math.floor(Number(els.startSlider.value));
  const end = parseHMS(els.endInput.value) ?? Math.floor(videoDuration);
  els.startInput.value = formatHMS(Math.min(start, Math.max(0, end - 1)));
  updateRangeUI();
});

els.endSlider.addEventListener('input', () => {
  const end = Math.floor(Number(els.endSlider.value));
  const start = parseHMS(els.startInput.value) ?? 0;
  els.endInput.value = formatHMS(Math.max(end, Math.min(Math.floor(videoDuration), start + 1)));
  updateRangeUI();
});

els.startInput.addEventListener('input', updateRangeUI);
els.endInput.addEventListener('input', updateRangeUI);

document.querySelectorAll('.step-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    const delta = Number(btn.dataset.delta) || 0;
    const current = parseHMS(input.value) ?? 0;
    const next = Math.max(0, Math.min(Math.floor(videoDuration || 99999), current + delta));
    input.value = formatHMS(next);
    updateRangeUI();
  });
});

els.useCurrentStart.addEventListener('click', () => {
  els.startInput.value = formatHMS(els.videoPlayer.currentTime);
  updateRangeUI();
});

els.useCurrentEnd.addEventListener('click', () => {
  els.endInput.value = formatHMS(els.videoPlayer.currentTime);
  updateRangeUI();
});

els.previewSegment.addEventListener('click', () => {
  const start = parseHMS(els.startInput.value);
  const end = parseHMS(els.endInput.value);
  if (start === null || end === null || end <= start) return;
  if (previewStopTimer) clearInterval(previewStopTimer);
  els.videoPlayer.currentTime = start;
  els.videoPlayer.play().catch(() => {});
  previewStopTimer = setInterval(() => {
    if (els.videoPlayer.currentTime >= end || els.videoPlayer.paused) {
      els.videoPlayer.pause();
      clearInterval(previewStopTimer);
    }
  }, 150);
});

els.resetBtn.addEventListener('click', resetRange);

els.trimBtn.addEventListener('click', () => {
  trimAndDownload().catch((err) => {
    els.progressCard.classList.add('hidden');
    els.trimBtn.disabled = false;
    showError(err.message || 'Could not trim this video in the browser.');
  });
});

els.cancelTrim.addEventListener('click', () => {
  trimCancelled = true;
  if (activeRecorder && activeRecorder.state !== 'inactive') {
    activeRecorder.stop();
  }
});

els.trimAnother.addEventListener('click', () => {
  els.downloadCard.classList.add('hidden');
  resetRange();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

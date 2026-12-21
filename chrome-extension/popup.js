const LOCAL_API_BASE = 'http://127.0.0.1:8000';
const ACTIVE_JOB_KEY = 'clipora_active_job_id';

const els = {
  engineBadge: document.getElementById('engineBadge'),
  videoUrl: document.getElementById('videoUrl'),
  pasteUrl: document.getElementById('pasteUrl'),
  statusText: document.getElementById('statusText'),
  startTime: document.getElementById('startTime'),
  endTime: document.getElementById('endTime'),
  durationBadge: document.getElementById('durationBadge'),
  setStartCurrent: document.getElementById('setStartCurrent'),
  setEndCurrent: document.getElementById('setEndCurrent'),
  trimBtn: document.getElementById('trimBtn'),
  progressCard: document.getElementById('progressCard'),
  progressMessage: document.getElementById('progressMessage'),
  progressPct: document.getElementById('progressPct'),
  progressFill: document.getElementById('progressFill'),
  downloadCard: document.getElementById('downloadCard'),
  outputMeta: document.getElementById('outputMeta'),
  downloadBtn: document.getElementById('downloadBtn'),
  errorCard: document.getElementById('errorCard'),
  jumpStart: document.getElementById('jumpStart'),
  openTrimmer: document.getElementById('openTrimmer'),
};

let currentTabId = null;
let pollTimer = null;
let completedJob = null;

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

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    return host.includes('youtube.com') || host === 'youtu.be' || host === 'www.youtu.be';
  } catch {
    return false;
  }
}

function showError(msg) {
  if (!msg) {
    els.errorCard.textContent = '';
    els.errorCard.classList.add('hidden');
    return;
  }
  els.errorCard.textContent = msg;
  els.errorCard.classList.remove('hidden');
}

function updateDurationBadge() {
  const start = parseHMS(els.startTime.value);
  const end = parseHMS(els.endTime.value);
  if (start === null || end === null || end <= start) {
    els.durationBadge.textContent = 'Invalid';
    return;
  }
  els.durationBadge.textContent = formatHMS(end - start);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function checkLocalEngine() {
  try {
    const res = await fetch(`${LOCAL_API_BASE}/api/health`);
    if (!res.ok) throw new Error('offline');
    const data = await res.json();
    if (data.status === 'ok' && data.ffmpeg_available) {
      els.engineBadge.textContent = 'Engine Ready';
      els.engineBadge.className = 'pill ok';
      return true;
    }
    els.engineBadge.textContent = 'FFmpeg Missing';
    els.engineBadge.className = 'pill warn';
    return false;
  } catch {
    els.engineBadge.textContent = 'Engine Offline';
    els.engineBadge.className = 'pill warn';
    return false;
  }
}

async function getActivePlayerInfo() {
  if (!currentTabId) return null;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: currentTabId },
      func: () => {
        const video = document.querySelector('video');
        return video ? { currentTime: video.currentTime, duration: video.duration } : null;
      },
    });
    return results?.[0]?.result || null;
  } catch {
    return null;
  }
}

async function seekActivePlayer(seconds) {
  if (!currentTabId) return false;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: currentTabId },
      func: (t) => {
        const video = document.querySelector('video');
        if (video) {
          video.currentTime = Math.max(0, Math.min(t, video.duration || t));
          video.play().catch(() => {});
        }
      },
      args: [seconds],
    });
    return true;
  } catch {
    return false;
  }
}

function showJobState(job) {
  if (job.status === 'completed') {
    stopPolling();
    completedJob = job;
    chrome.storage.local.remove(ACTIVE_JOB_KEY);
    els.trimBtn.disabled = false;
    els.progressCard.classList.add('hidden');
    els.downloadCard.classList.remove('hidden');
    const sizeLabel = formatFileSize(job.file_size_bytes);
    els.outputMeta.textContent = `${job.output_filename} • ${formatHMS(job.clip_duration)}${
      sizeLabel ? ` • ${sizeLabel}` : ''
    }`;
    return;
  }

  if (job.status === 'failed') {
    stopPolling();
    chrome.storage.local.remove(ACTIVE_JOB_KEY);
    els.trimBtn.disabled = false;
    els.progressCard.classList.add('hidden');
    showError(job.error || 'Video trimming failed.');
    return;
  }

  els.trimBtn.disabled = true;
  els.downloadCard.classList.add('hidden');
  els.progressCard.classList.remove('hidden');
  els.progressMessage.textContent = job.message || 'Processing video...';
  const pct = typeof job.progress === 'number' ? Math.round(job.progress) : 0;
  els.progressPct.textContent = `${pct}%`;
  els.progressFill.style.width = `${Math.max(3, Math.min(100, pct))}%`;
}

function startPolling(jobId) {
  stopPolling();
  pollTimer = setInterval(async () => {
    try {
      const res = await fetch(`${LOCAL_API_BASE}/api/video/status/${encodeURIComponent(jobId)}`);
      if (!res.ok) {
        stopPolling();
        chrome.storage.local.remove(ACTIVE_JOB_KEY);
        els.progressCard.classList.add('hidden');
        els.trimBtn.disabled = false;
        return;
      }
      const job = await res.json();
      showJobState(job);
    } catch {
      stopPolling();
      els.progressCard.classList.add('hidden');
      els.trimBtn.disabled = false;
      showError('Lost connection to local Clipora engine (http://127.0.0.1:8000).');
    }
  }, 800);
}

async function init() {
  checkLocalEngine();

  // Restore any in-progress or completed trim job if popup was reopened
  const stored = await chrome.storage.local.get(ACTIVE_JOB_KEY);
  if (stored[ACTIVE_JOB_KEY]) {
    try {
      const res = await fetch(
        `${LOCAL_API_BASE}/api/video/status/${encodeURIComponent(stored[ACTIVE_JOB_KEY])}`
      );
      if (res.ok) {
        const job = await res.json();
        showJobState(job);
        if (!['completed', 'failed'].includes(job.status)) {
          startPolling(job.job_id);
        }
      }
    } catch {
      // Ignore stale job when local engine isn't running
    }
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && tab.url) {
    currentTabId = tab.id;
    if (isYouTubeUrl(tab.url)) {
      els.videoUrl.value = tab.url;
      els.statusText.textContent = 'Detected active YouTube video tab.';
      const player = await getActivePlayerInfo();
      if (player && Number.isFinite(player.currentTime)) {
        const start = Math.floor(player.currentTime);
        const end = Math.min(
          Number.isFinite(player.duration) ? Math.floor(player.duration) : start + 30,
          start + 30
        );
        els.startTime.value = formatHMS(start);
        els.endTime.value = formatHMS(Math.max(start + 1, end));
        updateDurationBadge();
      }
    } else {
      els.statusText.textContent = 'Paste any YouTube video URL above.';
    }
  }
}

els.pasteUrl.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      els.videoUrl.value = text.trim();
      showError('');
    }
  } catch {
    showError('Could not read clipboard. Paste with Ctrl+V.');
  }
});

document.querySelectorAll('.step-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    const delta = Number(btn.dataset.delta) || 0;
    const current = parseHMS(input.value) ?? 0;
    input.value = formatHMS(Math.max(0, current + delta));
    updateDurationBadge();
  });
});

els.startTime.addEventListener('input', updateDurationBadge);
els.endTime.addEventListener('input', updateDurationBadge);

els.setStartCurrent.addEventListener('click', async () => {
  const player = await getActivePlayerInfo();
  if (!player) {
    showError('Open a YouTube video tab to grab its current time.');
    return;
  }
  showError('');
  els.startTime.value = formatHMS(player.currentTime);
  updateDurationBadge();
});

els.setEndCurrent.addEventListener('click', async () => {
  const player = await getActivePlayerInfo();
  if (!player) {
    showError('Open a YouTube video tab to grab its current time.');
    return;
  }
  showError('');
  els.endTime.value = formatHMS(player.currentTime);
  updateDurationBadge();
});

els.trimBtn.addEventListener('click', async () => {
  showError('');
  completedJob = null;
  els.downloadCard.classList.add('hidden');

  const url = els.videoUrl.value.trim();
  if (!isYouTubeUrl(url)) {
    showError('Please enter a valid YouTube URL.');
    return;
  }
  const start = parseHMS(els.startTime.value);
  const end = parseHMS(els.endTime.value);
  if (start === null || end === null || end <= start) {
    showError('End time must be greater than start time.');
    return;
  }

  const ready = await checkLocalEngine();
  if (!ready) {
    showError(
      'Local Clipora engine is offline. Run start-backend.bat (or uvicorn on 127.0.0.1:8000) to trim & download YouTube MP4s.'
    );
    return;
  }

  els.trimBtn.disabled = true;
  els.progressCard.classList.remove('hidden');
  els.progressMessage.textContent = 'Preparing video...';
  els.progressPct.textContent = '0%';
  els.progressFill.style.width = '5%';

  try {
    const res = await fetch(`${LOCAL_API_BASE}/api/video/trim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        start_time: formatHMS(start),
        end_time: formatHMS(end),
        accurate: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || 'Could not start trimming.');
    }
    await chrome.storage.local.set({ [ACTIVE_JOB_KEY]: data.job_id });
    showJobState(data);
    startPolling(data.job_id);
  } catch (err) {
    els.trimBtn.disabled = false;
    els.progressCard.classList.add('hidden');
    showError(err.message || 'Could not connect to local Clipora engine.');
  }
});

els.downloadBtn.addEventListener('click', async () => {
  if (!completedJob) return;
  const downloadUrl = `${LOCAL_API_BASE}/api/video/download/${encodeURIComponent(
    completedJob.job_id
  )}`;
  try {
    await chrome.downloads.download({
      url: downloadUrl,
      filename: completedJob.output_filename || 'trimmed_video.mp4',
      saveAs: true,
    });
  } catch {
    chrome.tabs.create({ url: downloadUrl });
  }
});

els.jumpStart.addEventListener('click', async () => {
  const start = parseHMS(els.startTime.value);
  if (start === null) return;
  const ok = await seekActivePlayer(start);
  if (!ok) {
    const url = els.videoUrl.value.trim();
    if (isYouTubeUrl(url)) {
      const target = new URL(url);
      target.searchParams.set('t', `${Math.floor(start)}s`);
      chrome.tabs.create({ url: target.toString() });
    }
  }
});

els.openTrimmer.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('trimmer.html') });
});

init();

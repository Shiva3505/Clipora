const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data.detail === 'string') return data.detail;
  if (data.detail && typeof data.detail === 'object' && data.detail.message) {
    return data.detail.message;
  }
  if (typeof data.message === 'string') return data.message;
  return fallback;
}

async function handleResponse(response, fallbackMessage) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(extractErrorMessage(data, fallbackMessage));
    error.status = response.status;
    error.canUseUploadFallback = Boolean(
      data?.detail && typeof data.detail === 'object' && data.detail.can_use_upload_fallback
    );
    throw error;
  }

  return data;
}

export async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchVideoInfo(url) {
  let res;
  try {
    res = await fetch(`${API_BASE}/api/video/info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new Error(
      'Unable to reach the backend server. Please make sure the FastAPI server is running.'
    );
  }
  return handleResponse(res, 'Could not load video information.');
}

export async function startTrimJob({ url, startTime, endTime, accurate = true }) {
  let res;
  try {
    res = await fetch(`${API_BASE}/api/video/trim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        start_time: startTime,
        end_time: endTime,
        accurate,
      }),
    });
  } catch {
    throw new Error(
      'Unable to reach the backend server. Please make sure the FastAPI server is running.'
    );
  }
  return handleResponse(res, 'Could not start video trimming.');
}

export async function startUploadTrimJob({ file, startTime, endTime, accurate = true }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('start_time', startTime);
  formData.append('end_time', endTime);
  formData.append('accurate', String(accurate));

  let res;
  try {
    res = await fetch(`${API_BASE}/api/video/upload-trim`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error(
      'Unable to upload the video to the backend server. Please check that the backend is running.'
    );
  }
  return handleResponse(res, 'Could not start trimming the uploaded video.');
}

export async function fetchJobStatus(jobId) {
  let res;
  try {
    res = await fetch(`${API_BASE}/api/video/status/${encodeURIComponent(jobId)}`);
  } catch {
    throw new Error('Lost connection to the backend server while checking status.');
  }
  return handleResponse(res, 'Could not retrieve processing status.');
}

export function getDownloadUrl(jobId) {
  return `${API_BASE}/api/video/download/${encodeURIComponent(jobId)}`;
}

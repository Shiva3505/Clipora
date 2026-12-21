# Clipora

**Your Video. Your Moment. Your Clip.**

Trim, create, and download your favorite video moments with ease. Easily trim videos directly from YouTube links or upload your own video files to create clips exactly the way you want.

**YouTube Videos • Uploaded Videos • Instant Downloads**

Built with **React + Vite + Tailwind CSS** on the frontend, **FastAPI** on the backend, and **FFmpeg** (+ `yt-dlp` where legally permitted and technically supported) for video processing.

> **Responsible Usage Notice:** Only process videos that you own or have explicit permission to download and edit. Respect YouTube's Terms of Service and applicable copyright laws. This app never asks for YouTube credentials or cookies and does not bypass DRM or access restrictions. If a YouTube URL cannot be acquired directly, use the built-in **Upload Video** tab to trim a local file with FFmpeg.

---

## Features

- **Modern Dark/Light UI** with a minimal SaaS layout, responsive design, and subtle violet accents.
- **YouTube URL Support** for:
  - `https://www.youtube.com/watch?v=VIDEO_ID`
  - `https://youtu.be/VIDEO_ID`
  - `https://www.youtube.com/shorts/VIDEO_ID`
- **Metadata & Preview** — fetches title, thumbnail, duration, and uploader without downloading the whole video, plus an embedded preview player.
- **Interactive Trimming Controls** — manual `HH:MM:SS` start/end inputs, a dual-handle timeline slider, selected duration readout, and reset button.
- **Frame-Accurate or Fast Copy** — choose between re-encoding (exact frame cuts) or fast stream copy (with automatic re-encode fallback).
- **Real Backend Progress** — polls actual job status (`Preparing video...`, `Retrieving video...`, `Trimming video...`, `Finalizing output...`, `Video ready!`) with live progress reported by `yt-dlp` and FFmpeg.
- **Actual MP4 Download** — downloads the trimmed MP4 file with a clean filename and offers a **Trim Another Video** reset button.
- **Local Video Upload Fallback** — if a YouTube video is restricted or unavailable, switch to **Upload Video** to trim MP4, MOV, MKV, WebM, M4V, or AVI files directly.
- **Clipora Chrome Extension (`v2.1.0`)** — trim and download YouTube clips directly from a Chrome popup connected to your local FastAPI/FFmpeg engine, plus a standalone local-file trimmer tab.
- **Automatic Cleanup & Security** — strict server-side URL validation (prevents SSRF), unique UUID temp files, file size/duration limits, and periodic cleanup of expired temporary files.

---

## Screenshots

*(Add screenshots of the Home screen, Video Preview & Trim Controls, Processing view, and Download Ready card here.)*

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite, Tailwind CSS, Lucide React |
| Backend | Python 3.11+, FastAPI, Uvicorn, Pydantic |
| Video Processing | FFmpeg, `ffprobe`, `yt-dlp` |

---

## Project Structure

```text
youtube_VT/
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── requirements.txt
│   ├── routes/
│   │   └── video.py
│   ├── services/
│   │   ├── ffmpeg_service.py
│   │   ├── job_manager.py
│   │   └── youtube_service.py
│   ├── utils/
│   │   ├── cleanup.py
│   │   └── validation.py
│   └── temp/
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       ├── index.css
│       ├── services/api.js
│       ├── utils/time.js
│       └── components/
│           ├── Navbar.jsx
│           ├── Hero.jsx
│           ├── UrlInputCard.jsx
│           ├── VideoInfoCard.jsx
│           ├── TrimControls.jsx
│           ├── ProcessingCard.jsx
│           ├── DownloadCard.jsx
│           └── AboutSection.jsx
├── .env.example
├── .gitignore
└── README.md
```

---

## Prerequisites & FFmpeg Installation (Windows)

Make sure you have:
- **Python 3.10+** (`python --version`)
- **Node.js 18+** (`node --version`)
- **FFmpeg** installed and added to your `PATH` (`ffmpeg -version`)

To install FFmpeg on Windows using `winget` (PowerShell):

```powershell
winget install Gyan.FFmpeg
```

After installation, close and reopen your terminal, then verify:

```powershell
ffmpeg -version
ffprobe -version
```

---

## Setup & Running Locally (Windows PowerShell)

### 1. Environment Configuration (Optional)

Copy `.env.example` to `.env` if you want to customize ports, limits, CORS origins, or FFmpeg paths:

```powershell
Copy-Item .env.example .env
```

### 2. Backend Setup

Open a terminal in the project root:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

The backend API will run at `http://localhost:8000`.
Interactive API docs are available at `http://localhost:8000/docs`.

### 3. Frontend Setup

Open a **second** terminal in the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open your browser to `http://localhost:5173`.

---

## API Documentation

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Check backend health, FFmpeg, and `yt-dlp` availability. |
| `POST` | `/api/video/info` | Validate a YouTube URL and return metadata (`video_id`, `title`, `thumbnail`, `duration`, `url`). |
| `POST` | `/api/video/trim` | Start an async trim job from a permitted YouTube URL (`url`, `start_time`, `end_time`, `accurate`). |
| `POST` | `/api/video/upload-trim` | Start an async trim job from an uploaded video file (`multipart/form-data`: `file`, `start_time`, `end_time`, `accurate`). |
| `GET` | `/api/video/status/{job_id}` | Get actual processing status, message, progress percentage, and metadata. |
| `GET` | `/api/video/download/{job_id}` | Download the generated MP4 clip as an attachment. |

### Example Request (`POST /api/video/trim`)

```json
{
  "url": "https://www.youtube.com/watch?v=VIDEO_ID",
  "start_time": "00:01:30",
  "end_time": "00:02:45",
  "accurate": true
}
```

---

## Known Limitations

- Some YouTube videos are private, age-restricted, DRM-protected, region-locked, or live streams and cannot be processed automatically. Use the **Upload Video** tab for files you have permission to edit.
- YouTube may occasionally throttle or block automated `yt-dlp` requests depending on network/IP reputation (common on free cloud hosting IPs like Render). The app never asks for cookies or credentials to bypass those checks.
- Embedded YouTube players are for preview only and do not expose downloadable media streams directly to the browser.
- Temporary files are stored in `backend/temp/` and automatically deleted after expiration (`FILE_TTL_SECONDS`, default 30 minutes).

---

## Clipora Chrome Extension (`v2.1.0`)

Clipora includes a Manifest V3 Chrome extension in `chrome-extension/` (also packaged as `clipora-chrome-extension.zip`).

### How It Works

1. **YouTube Popup Trimmer (`popup.html` / `popup.js`):**
   - Automatically detects the active YouTube tab and reads the current playback timestamp (or lets you paste any YouTube URL).
   - Provides clickable `−`/`+` steppers, manual `HH:MM:SS` inputs, and **Use Current Time** buttons for Start and End.
   - Connects directly to your local Clipora FastAPI + FFmpeg engine (`http://127.0.0.1:8000`) via REST API.
   - Shows real FFmpeg progress (`Preparing video...` → `Retrieving video...` → `Trimming video...` → `Finalizing output...`) and preserves job state if the popup closes.
   - Triggers a real MP4 file download via Chrome's `downloads` API when ready.
2. **Standalone Local File Trimmer (`trimmer.html` / `trimmer.js`):**
   - Runs 100% inside Chrome with no backend required using `captureStream()` and `MediaRecorder`.
   - Load any local video file, select start/end timestamps with the dual-handle slider or steppers, preview the segment, and download the trimmed `.webm` clip.

### How to Install & Use

1. Unzip `clipora-chrome-extension.zip` (or use the `chrome-extension/` folder directly).
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Double-click `start-backend.bat` (or start `uvicorn` on `127.0.0.1:8000`) so the popup badge shows **`Engine Ready`**.
6. Click the **Clipora** toolbar icon, choose Start and End times, click **✂ Trim Video**, and then **⬇ Download Video (MP4)**.
"# Clipora" 

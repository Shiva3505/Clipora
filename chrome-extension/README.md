# Clipora — Chrome Extension (`v2.1.0`)

**Your Video. Your Moment. Your Clip.**

Paste a YouTube URL (or auto-detect the active YouTube tab), set Start & End timestamps, click **✂ Trim Video**, watch real FFmpeg progress, and click **⬇ Download Video (MP4)** right inside the popup.

*(Completely separate from any deployed cloud app — uses your local Clipora FFmpeg engine at `http://127.0.0.1:8000`.)*

## Setup (2 Minutes)

1. **Install the Chrome Extension:**
   - Unzip `clipora-chrome-extension.zip`.
   - Open `chrome://extensions` in Chrome and enable **Developer mode**.
   - Click **Load unpacked** and select the extracted folder (or click **Reload ↻** if already installed).

2. **Start the Local Clipora Engine:**
   - Double-click **`start-backend.bat`** in your project folder (or run):
     ```powershell
     backend\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --app-dir backend
     ```
   - The popup badge will turn green: **`Engine Ready`**.

3. **Trim & Download:**
   - Open a YouTube video (or paste any YouTube URL).
   - Pick **Start** and **End** timestamps (`−`/`+`, type `HH:MM:SS`, or **Use Current Time**).
   - Click **✂ Trim Video**.
   - When ready, click **⬇ Download Video (MP4)** to save the trimmed video directly to your computer!

4. **Local File Trimmer (No Backend Needed):**
   - Click **Local File Trimmer** in the popup to trim any local video file directly in Chrome.

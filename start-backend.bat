@echo off
title Clipora Local FFmpeg Engine (127.0.0.1:8000)
cd /d "%~dp0"
echo Starting Clipora local engine on http://127.0.0.1:8000 ...
echo Keep this window open while using the Clipora Chrome extension.
echo.
backend\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --app-dir backend
pause

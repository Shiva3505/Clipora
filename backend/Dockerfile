FROM python:3.11-slim

# Install system FFmpeg so both yt-dlp merging and FFmpeg trimming work natively
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies (always pull latest yt-dlp for YouTube compatibility)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir --upgrade yt-dlp

# Copy backend source code
COPY . .

# Ensure temp directory exists
RUN mkdir -p /app/temp

# Render / Railway / Fly inject PORT automatically
ENV PORT=8000
EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]

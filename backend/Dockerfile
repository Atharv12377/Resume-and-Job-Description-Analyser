# ──────────────────────────────────────────────────────────────
# Dockerfile — Resume & JD Analyzer Backend (Hugging Face Spaces)
# ──────────────────────────────────────────────────────────────

# ── Stage 1: Base image ───────────────────────────────────────
# Use slim Python to keep image small (~150 MB vs ~900 MB for full)
FROM python:3.11-slim

# ── Stage 2: System dependencies ──────────────────────────────
# pdfplumber needs some C libraries for PDF parsing
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        libglib2.0-0 \
        libsm6 \
        libxext6 \
        libxrender-dev && \
    rm -rf /var/lib/apt/lists/*

# ── Stage 3: Create non-root user (HF Spaces requirement) ────
# Hugging Face Spaces runs containers as user with UID 1000
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH

# ── Stage 4: Set working directory ───────────────────────────
WORKDIR $HOME/app

# ── Stage 5: Install Python dependencies ─────────────────────
# Copy requirements first to leverage Docker layer caching —
# dependencies only reinstall when requirements.txt changes
COPY --chown=user:user requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ── Stage 6: Pre-download the SBERT model ────────────────────
# Downloads all-mpnet-base-v2 (~438 MB) at BUILD time instead
# of first request, so the Space starts up instantly
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-mpnet-base-v2')"

# ── Stage 7: Copy application code ───────────────────────────
COPY --chown=user:user main.py .
COPY --chown=user:user extraction.py .
COPY --chown=user:user embeddings.py .
COPY --chown=user:user skill_gap.py .
COPY --chown=user:user gemini_insights.py .

# ── Stage 8: Expose port & launch ────────────────────────────
# Hugging Face Spaces expects the app on port 7860
EXPOSE 7860

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]

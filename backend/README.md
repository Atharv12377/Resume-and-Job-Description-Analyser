# Resume & JD Analyzer — Backend (V1)

FastAPI backend that analyzes resume-JD fit using SBERT (`all-mpnet-base-v2`) semantic similarity via the HuggingFace Inference API.

## Setup

### 1. Create virtual environment

```bash
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Mac/Linux
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
python -m spacy download en_core_web_sm
```

### 3. Set up environment variables

Create a `.env` file in `backend/` (already done if you followed the plan):

```
HF_API_TOKEN=hf_your_token_here
```

Get your token from: [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens)

### 4. Run the server

```bash
uvicorn main:app --reload --port 8000
```

## API Endpoints

### GET /health

```bash
curl http://localhost:8000/health
```

Response:
```json
{
  "status": "ok",
  "model": "all-mpnet-base-v2",
  "message": "Resume Analyzer V1 is running"
}
```

### POST /analyze

```bash
curl -X POST http://localhost:8000/analyze \
  -F "resume=@my_resume.pdf" \
  -F "jd=We are looking for a Python developer with experience in REST APIs, Docker, and machine learning."
```

Response:
```json
{
  "match_score": 78.42,
  "matched_skills": [
    { "skill": "python", "confidence": 89.3 },
    { "skill": "rest api design", "confidence": 74.1 }
  ],
  "missing_skills": [
    { "skill": "docker", "confidence": 32.1 }
  ],
  "total_jd_skills": 3,
  "skill_coverage_percent": 66.7
}
```

## Project Structure

| File | Purpose |
|---|---|
| `main.py` | FastAPI app — endpoints + orchestration |
| `extraction.py` | PDF → text conversion & cleaning |
| `embeddings.py` | HuggingFace API calls, text chunking, similarity |
| `skill_gap.py` | spaCy skill extraction + semantic matching |
| `requirements.txt` | Python dependencies |
| `.env` | HuggingFace API token (not committed) |

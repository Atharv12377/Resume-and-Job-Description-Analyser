# Resume & JD Analyzer — V1 Backend Implementation Plan

**Antigravity** | FastAPI · Python · sentence-transformers (local) · spaCy

---

## Key Concepts (Quick Reference)

| Term | What it means |
|---|---|
| **BERT** | A large AI model by Google that "understands" English text |
| **Sentence-BERT (SBERT)** | A lighter version of BERT that converts entire paragraphs into a list of 768 numbers (called an "embedding") |
| **`all-mpnet-base-v2`** | The specific SBERT model we use — highest accuracy general-purpose SBERT model. "mpnet" = Microsoft's MPNet architecture, "base" = base size, "v2" = version 2 |
| **sentence-transformers** | Python library that loads and runs SBERT models locally. Downloads model weights (~438 MB) on first run, then cached |
| **Embedding** | A list of 768 numbers that represents the "meaning" of a text. Similar texts → similar numbers |
| **Cosine Similarity** | A math formula to compare two embeddings and get a similarity score (0–100%) |
| **Chunking** | Splitting long text into smaller pieces (~290 words each) so it fits within the model's token limit |

---

## Token Limit & Text Chunking

`all-mpnet-base-v2` can only process **384 tokens (~290 words)** at a time. Any text beyond this is silently **truncated** (thrown away). Since resumes and JDs can easily be 500–1000+ words, we **must** split them into chunks.

### How V1 Chunking Works:

1. **Split** — If text > 290 words, split into chunks of ~290 words each (at sentence boundaries when possible)
2. **Embed** — Send each chunk to HuggingFace API → get a 768-dim embedding per chunk
3. **Compare** — Compare every resume chunk against every JD chunk (all pairs)
4. **Aggregate** — For each JD chunk, take the highest similarity score from any resume chunk, then average across all JD chunks

```
Example: Resume (3 chunks) vs JD (2 chunks)

Resume chunk 1 vs JD chunk A → 0.72
Resume chunk 1 vs JD chunk B → 0.65
Resume chunk 2 vs JD chunk A → 0.81   ← best for JD-A
Resume chunk 2 vs JD chunk B → 0.44
Resume chunk 3 vs JD chunk A → 0.55
Resume chunk 3 vs JD chunk B → 0.39

JD chunk A best match: 0.81
JD chunk B best match: 0.65
Final score = avg(0.81, 0.65) = 73%
```

> **Why "best match per JD chunk"?** — Each part of the JD only needs to match ONE part of the resume. If the JD asks for "Python experience" and that's in resume chunk 2, it doesn't matter that chunks 1 and 3 don't mention it.

> **Note:** Short texts (< 290 words) are sent as-is — no chunking needed.

---

## Design Decision: Local Model

We run the `all-mpnet-base-v2` SBERT model **locally** using the `sentence-transformers` library. No external API calls needed for inference.

### 📦 Download Size Breakdown (CPU-Only)

| Component | Download Size | What is it? |
|---|---|---|
| `torch` (CPU-only wheel) | **~700 MB** | PyTorch deep-learning framework (CPU build, no CUDA binaries) |
| `sentence-transformers` + `transformers` + `huggingface-hub` | **~150 MB** | Libraries to load and run SBERT models |
| `all-mpnet-base-v2` model weights (`model.safetensors`) | **~438 MB** | The actual trained model file (downloaded on first run, then cached) |
| `tokenizers` + other small deps | **~15 MB** | Rust-based fast tokenizer, etc. |
| `spacy` + `en_core_web_sm` | **~50 MB** | NLP pipeline for skill extraction |
| **Total download** | **~1.35 GB** | |
| **Disk after install** | **~4-5 GB** | pip unpacks + caches wheels, roughly 2-3× download size |

> **Why so big?** — PyTorch bundles its entire math engine inside the pip wheel. The model weights alone (`438 MB`) are actually reasonable — it's the **framework** that's heavy.

---

## Runtime Flow (What happens on a single `/analyze` call)

```
POST /analyze (resume.pdf + JD text)
       │
       ▼
Step 1: Extract text from resume PDF (pdfplumber)
       │
       ▼
Step 2: Chunk long texts (~290 words per chunk)
       Resume → [R_chunk1, R_chunk2, ...]
       JD     → [JD_chunk1, JD_chunk2, ...]
       │
       ├──► Pipeline A: Full Match (chunked)
       │    Get embedding for each chunk via local SBERT model
       │    Compare all R_chunk × JD_chunk pairs
       │    For each JD chunk → take best resume chunk match
       │    Average across JD chunks
       │    → match_score (0-100%)
       │
       └──► Pipeline B: Skill Gap
            Extract skill phrases from JD (spaCy noun chunks)
            Pass 1: Direct text match against resume
            Pass 2: For unmatched skills → get embedding via local model
            Compare skill embedding vs each resume chunk embedding
            Take best similarity across resume chunks
            → sim ≥ 0.45 = MATCHED ✅
            → sim < 0.45 = MISSING ❌
       │
       ▼
Return JSON:
{
  match_score: 78.4,
  matched_skills: [...],
  missing_skills: [...],
  skill_coverage_percent: 60.0
}
```

---

## Project Structure

```
resume-analyzer/                  ← GitHub repo root
├── README.md                     ← Already exists
├── Docs/                         ← Documentation
│   ├── ANTIGRAVITY_V1_BACKEND.md ← Original spec
│   └── implementation_plan.md    ← This file
└── backend/                      ← All V1 code
    ├── main.py                   # FastAPI app, /health + /analyze endpoints
    ├── extraction.py             # PDF text extraction + cleaning
    ├── embeddings.py             # Local SBERT model loading + embeddings
    ├── skill_gap.py              # spaCy skill extraction + semantic matching
    ├── requirements.txt          # Dependencies (includes torch + sentence-transformers)
    ├── .gitignore                # venv, __pycache__, .env
    └── README.md                 # Backend setup instructions
```

---

## Dependencies (requirements.txt)

```
fastapi
uvicorn
python-multipart
torch
sentence-transformers
scikit-learn
spacy
pdfplumber
numpy
```

> After installing, also run: `python -m spacy download en_core_web_sm`

---

## Module Breakdown

### extraction.py
- `extract_text_from_pdf(pdf_bytes)` — uses pdfplumber to convert PDF bytes → clean text
- `clean_text(text)` — removes special chars, collapses whitespace

### embeddings.py
- Loads `all-mpnet-base-v2` model locally at startup via `SentenceTransformer()`
- `CHUNK_WORD_LIMIT = 290` — max words per chunk (based on model's 384 token limit)
- `chunk_text(text)` — splits text into chunks of ~290 words, respecting sentence boundaries
- `get_embedding(text)` — encodes a single text using the local model, returns 768-dim vector
- `get_embeddings_chunked(text)` — chunks text if needed, batch encodes, returns list of embeddings
- `compute_similarity(resume_text, jd_text)` — chunks both texts, compares all chunk pairs, aggregates → 0-100%

### skill_gap.py
- Loads spaCy `en_core_web_sm` at module level
- `STOP_PHRASES` set to filter noise words
- `extract_skills_from_jd(jd_text)` — spaCy noun chunks → deduplicated skill phrases
- `_text_contains_skill()` — direct text match (word boundary for single words, substring for phrases)
- `analyze_skill_gaps(resume_text, jd_text, threshold=0.45)` — Pass 1 text match + Pass 2 semantic match → matched + missing skill lists

### main.py
- `GET /health` — server status check
- `POST /analyze` — accepts resume PDF + JD text, runs full pipeline, returns JSON
- CORS middleware (for future frontend)
- Error handling: 422 if PDF extraction fails

---

## API Endpoints

### GET /health
```json
{
  "status": "ok",
  "model": "all-mpnet-base-v2",
  "message": "Resume Analyzer V1 is running"
}
```

### POST /analyze
**Input:** `resume` (PDF file) + `jd` (text string) via multipart/form-data

**Output:**
```json
{
  "match_score": 78.42,
  "matched_skills": [
    { "skill": "python", "confidence": 89.3 },
    { "skill": "rest api design", "confidence": 74.1 }
  ],
  "missing_skills": [
    { "skill": "docker", "confidence": 32.1 },
    { "skill": "kubernetes", "confidence": 21.7 }
  ],
  "total_jd_skills": 4,
  "skill_coverage_percent": 50.0
}
```

---

## Verification Plan

1. Start server: `uvicorn main:app --reload --port 8000`
2. Test `GET /health` → should return `{"status": "ok"}`
3. Open `http://localhost:8000/docs` → Swagger UI loads
4. Test `POST /analyze` with a real resume PDF + JD text
5. Verify JSON response has all expected fields with sensible values

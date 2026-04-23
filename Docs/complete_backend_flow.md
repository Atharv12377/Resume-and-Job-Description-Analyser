# Complete Backend Flow — Resume & JD Analyzer

This document explains the entire backend system — architecture, every function in every file, the V2 pipeline, what was added after V2, the math behind scoring, and performance optimizations. Written for someone who wants to understand every moving part.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + Vite)                       │
│   UploadStep.jsx → JdFormStep.jsx → ResultsStep.jsx                  │
│                          │                                           │
│                   api.js calls POST /analyze-batch                   │
└───────────────────────────┬─────────────────────────────────────────┘
                            │ HTTP (multipart/form-data)
                            ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      BACKEND (FastAPI + Python)                      │
│                                                                      │
│  main.py                                                             │
│    ├── POST /analyze         (single resume)                         │
│    ├── POST /analyze-batch   (up to 5 resumes, ranked)               │
│    └── GET  /health          (server status)                         │
│         │                                                            │
│         ▼                                                            │
│  ┌──────────────────┐    ┌──────────────────┐   ┌──────────────────┐ │
│  │  extraction.py   │    │  embeddings.py   │   │  skill_gap.py    │ │
│  │                  │    │                  │   │                  │ │
│  │  PDF → Sections  │───▶│ Section Matching │   │  3-Pass Skill    │ │
│  │  (font metadata) │    │ (SBERT + cosine) │   │  Gap Analysis    │ │
│  └──────────────────┘    └──────────────────┘   └──────────────────┘ │
│                                    │                     │           │
│                                    └────────┬────────────┘           │
│                                             ▼                        │
│                                    JSON Response to Frontend         │
└─────────────────────────────────────────────────────────────────────┘
```

### Data Flow (Step by Step)

```
Resume PDF                JD (4 form fields)
    │                         │
    ▼                         ▼
extraction.py             main.py validates
_parse_pdf()              _build_jd_sections()
    │                         │
    ▼                         │
extract_sections()            │
{skills, projects,            │
 experience, education,       │
 certifications, ...}         │
    │                         │
    ├─────────────────────────┤
    │                         │
    ▼                         ▼
embeddings.py          skill_gap.py
compute_section_       analyze_skill_gaps()
similarity()                │
    │                       ▼
    │                Pass 1: Text match
    │                Pass 2: Semantic match
    │                Pass 3: Cross-match
    │                       │
    └───────┬───────────────┘
            ▼
    JSON Response:
    {overall_score, section_scores,
     matched_skills, missing_skills,
     skill_coverage_percent,
     resume_sections_detected}
```

---

## File-by-File Function Reference

---

### `main.py` — FastAPI Application & Orchestration

This is the entry point. It defines the API endpoints and wires together the other modules.

| Function | Lines | What It Does |
|---|---|---|
| `health_check()` | 40-47 | `GET /health` — returns server status. Used to verify the backend is running. |
| `analyze()` | 50-134 | `POST /analyze` — accepts 1 resume PDF + 4 JD fields. Runs the full V2 pipeline: extraction → similarity → skill gap. Returns JSON with scores. |
| `_build_jd_sections()` | 139-161 | Helper. Takes the 4 optional JD form fields, strips whitespace, builds a dict. Raises 422 if all fields are empty. Shared between `/analyze` and `/analyze-batch`. |
| `_analyze_single_resume()` | 164-208 | Helper. Runs the full pipeline on one resume. **Catches exceptions** so one bad PDF doesn't crash a batch — returns an error entry instead. |
| `analyze_batch()` | 213-270 | `POST /analyze-batch` — accepts 1-5 resume PDFs + 4 JD fields. Loops through resumes, calls `_analyze_single_resume()` for each, sorts by `overall_score` (highest first), assigns rank numbers. |

**How `/analyze-batch` works:**
```python
for each resume in resumes:
    result = _analyze_single_resume(pdf_bytes, filename, jd_sections)
    results.append(result)

results.sort(by overall_score, descending)
for i, result in enumerate(results):
    result["rank"] = i + 1

return {"rankings": results, "total_resumes": len(results)}
```

---

### `extraction.py` — PDF Parsing & Section Detection

Takes raw PDF bytes and returns a dictionary of labeled resume sections.

| Function | Lines | What It Does |
|---|---|---|
| `clean_text()` | 25-58 | Cleans raw PDF text: replaces bullets/dashes/smart-quotes with ASCII equivalents, removes non-printable chars, collapses whitespace. Uses pre-compiled regex (Optimization #5). |
| `_parse_pdf()` | 61-90 | Opens the PDF **once** (Optimization #1), extracts both the full page text AND character-level metadata (font size, font name, position) in a single pass. Returns `(full_text, all_chars)`. |
| `extract_text_from_pdf()` | 93-115 | Public API. Calls `_parse_pdf()`, validates text exists (≥50 chars), returns cleaned text. Raises `ValueError` for scanned/image PDFs. |
| `SECTION_HEADERS` | 120-131 | Dictionary constant. Maps canonical names → variations: `"skills" → ["skills", "technical skills", "tech stack", ...]` |
| `_HEADER_LOOKUP` | 134-137 | Reverse lookup built at import time: `"tech stack" → "skills"`, `"work experience" → "experience"` |
| `_classify_heading()` | 140-159 | Takes a heading string, returns canonical section name. Tries exact match first, then substring match. Returns `"other"` for unrecognized headings. |
| `_build_line_text()` | 162-203 | Reconstructs readable text from a list of pdfplumber char dicts. Sorts by x-position, inserts spaces where character gaps > 30% of char width. Handles all fonts (LaTeX small caps, standard, etc.). |
| `_extract_headings_from_chars()` | 206-278 | Detects headings using font metadata. Finds body font size (most common), then lines with larger font or bold fontname → headings. Skips lines >60 chars (too long for a heading). Accepts pre-extracted chars (Optimization #1). |
| `extract_sections()` | 281-422 | **Main function.** Opens PDF once via `_parse_pdf()`, detects headings, classifies them, finds their position in the text, slices text between consecutive headings. Returns `{"skills": "...", "experience": "...", ...}`. Falls back to `{"full_text": entire_text}` if no headings found. |

**How section detection works:**
```
PDF bytes
    ↓
_parse_pdf() → (full_text, all_chars)
    ↓
_extract_headings_from_chars(all_chars)
    ↓
[{text: "Technical Skills", page: 0, top: 120.5},
 {text: "Experience", page: 0, top: 250.3},
 ...]
    ↓
_classify_heading() on each → "skills", "experience", ...
    ↓
Find heading positions in full_text
    ↓
Slice text between consecutive headings
    ↓
{"skills": "JavaScript, React...",
 "experience": "SDE Intern at XYZ...",
 "certifications": "Machine Learning | Deep Learning.AI"}
```

---

### `embeddings.py` — SBERT Model, Chunking, & Similarity Scoring

Loads the SBERT model, handles text chunking, and computes section-wise similarity scores.

| Function/Constant | Lines | What It Does |
|---|---|---|
| `model` | 23 | Loads `all-mpnet-base-v2` (438 MB) at startup. Runs on CPU. Cached locally after first download. |
| `CHUNK_WORD_LIMIT` | 27 | Constant = 290 words (SBERT's 384 token limit ÷ ~1.3 tokens/word). |
| `chunk_text()` | 30-74 | Splits text into ~290 word chunks at sentence boundaries. Short text (<290 words) → returned as-is. |
| `get_embedding()` | 77-87 | Single text → 768-dim numpy vector via `model.encode()`. |
| `get_embeddings_chunked()` | 90-110 | Chunks text, batch-encodes all chunks → list of 768-dim vectors. |
| `compute_similarity()` | 113-147 | **(V1, still available)** Full resume vs full JD similarity. Chunks both, builds cosine similarity matrix, takes best match per JD chunk, averages. |
| `SECTION_MATCHING_RULES` | 156-161 | Which resume sections to compare each JD section against. See table below. |
| `SECTION_WEIGHTS` | 166-171 | Fresher-focused weights: skills=0.50, experience=0.10, responsibilities=0.25, education=0.15. |
| `RAW_FLOOR` / `RAW_CEILING` | 187-188 | Calibration constants: 10.0 and 75.0. |
| `_calibrate_score()` | 191-210 | Maps raw SBERT score (10-75% range) → 0-100% human scale. Formula: `(raw - 10) / (75 - 10) × 100`, clamped. |
| `_compute_pair_similarity()` | 213-243 | Computes cosine similarity between two texts. Chunks both → embeddings → similarity matrix → best match per chunk → average → calibrate. |
| `_compute_pair_similarity_cached()` | 246-278 | Same as above but uses a cache function for embeddings (Optimization #3). Avoids re-embedding the same text across different comparisons. |
| `compute_section_similarity()` | 281-378 | **(V2 main function)** Loops through JD sections, concatenates matching resume sections per the rules, computes similarity, applies weights, returns overall_score + section_scores. |

**Matching Rules — Which resume sections feed each JD comparison:**

| JD Section | Resume Sections Used | Why |
|---|---|---|
| `skills` | skills + projects + **certifications** | Certs validate skills |
| `experience` | experience + **publications** + **achievements** | Papers and awards demonstrate experience |
| `education` | education + **certifications** | Certs are educational credentials |
| `responsibilities` | experience + projects | Duties = what you've done |

*(Bold = added after V2)*

---

### `skill_gap.py` — Three-Pass Skill Gap Analysis

Determines which JD skills are present in the resume and which are missing.

| Function | Lines | What It Does |
|---|---|---|
| `_clean_skill()` | 23-34 | Normalizes one skill: lowercase, strip punctuation, remove leading "and"/"or". |
| `_parse_jd_skills()` | 37-107 | Parses JD skills text into a clean list. Handles: comma separation, compound splitting ("Git and GitHub" → ["git", "github"]), parenthetical lists ("AI/ML libraries (TensorFlow, PyTorch)" → ["tensorflow", "pytorch"]), noise filtering ("similar", "etc"). |
| `_text_contains_skill()` | 110-143 | Checks if text contains a skill. Single words → word boundary regex (`\breact\b` avoids matching "reactive"). Multi-word → substring. Version-tolerant: "html5" → tries "html". |
| `analyze_skill_gaps()` | 146-333 | **Main function.** Three-pass system (see below). |

**The Three-Pass System:**

```
JD skills: ["javascript", "react.js", "express.js", "docker", "machine learning"]
Resume sections: {skills: "...", projects: "...", ...}

╔══════════════════════════════════════════════════════════╗
║  PASS 1: Text Match (regex/substring)                    ║
║                                                          ║
║  For each JD skill, check if it appears literally in     ║
║  the resume text (skills + projects sections).           ║
║                                                          ║
║  "javascript" → \bjavascript\b found → MATCHED (95%)    ║
║  "react.js"   → found in text      → MATCHED (95%)     ║
║  "express.js" → NOT found          → goes to Pass 2    ║
║  "docker"     → NOT found          → goes to Pass 2    ║
║  "machine learning" → found        → MATCHED (95%)     ║
╚══════════════════════════════════════════════════════════╝
                        │
          Unmatched: ["express.js", "docker"]
                        │
                        ▼
╔══════════════════════════════════════════════════════════╗
║  PASS 2: Semantic Embedding Match (line-by-line)         ║
║                                                          ║
║  Split resume skills + projects into individual LINES.   ║
║  Embed each line separately (avoids dilution).           ║
║  Compare each unmatched skill against each line.         ║
║                                                          ║
║  Lines: ["Languages: Java, Python, JavaScript",          ║
║          "Technologies: React, Node.js, Express",        ║
║          "COVID-19 Tracker | React.js, Chart.js", ...]   ║
║                                                          ║
║  "express.js" vs each line → best: 29% < 40% → MISSING  ║
║  "docker"     vs each line → best: 22% < 40% → MISSING  ║
║                                                          ║
║  Threshold: 40% similarity → matched                    ║
╚══════════════════════════════════════════════════════════╝
                        │
          Missing: ["express.js", "docker"]
          Matched: ["javascript", "react.js", "machine learning", ...]
                        │
                        ▼
╔══════════════════════════════════════════════════════════╗
║  PASS 3: Cross-Match (skill-to-skill inference)          ║
║                                                          ║
║  For each MISSING skill, compare its embedding against   ║
║  every MATCHED skill's embedding.                        ║
║  If similarity > 60% → tag with "related_match".         ║
║                                                          ║
║  "express.js" ↔ "node.js" = 0.693 > 0.60                ║
║     → related_match: "node.js"  ✅                       ║
║                                                          ║
║  "docker" ↔ best match = 0.32 < 0.60                    ║
║     → related_match: null  ❌                             ║
║                                                          ║
║  This doesn't auto-promote. It just adds context:        ║
║  "Express.js is missing, but they know Node.js"          ║
╚══════════════════════════════════════════════════════════╝
```

**Why line-by-line in Pass 2 (not whole section)?**

Embedding the entire skills section (20+ technologies in one paragraph) into one vector causes **dilution** — no single skill dominates the embedding. Comparing "react.js" against this diluted vector gives ~29%. Comparing against individual lines like "Technologies: React, Node.js" gives ~51%.

```
Whole section:  "react.js" → 29%  ❌ diluted
Line-by-line:   "react.js" → 51%  ✅ focused
```

---

## The Complete Scoring Math

### Step 1: Build text blobs

For each JD section, concatenate the matching resume sections:

```
JD "skills"           → resume [skills + projects + certifications]
JD "experience"       → resume [experience + publications + achievements]
JD "education"        → resume [education + certifications]
JD "responsibilities" → resume [experience + projects]
```

### Step 2: Compute each section score

```
JD text        → chunk into ~290 word pieces → embed each chunk
Resume text    → chunk into ~290 word pieces → embed each chunk

cosine_similarity(JD_chunks, resume_chunks) → matrix (J × R)

For each JD chunk: take its best match from resume chunks
Average the best matches → raw_score (%)

Calibrate: calibrated = (raw - 10) / (75 - 10) × 100, clamped 0-100
```

### Step 3: Weighted overall score

```python
overall = (skills × 0.50) + (experience × 0.10) + (resp × 0.25) + (edu × 0.15)
```

If a JD section is empty (not provided), its weight is **redistributed** proportionally.

### Real Example — Abhijeet Mate's Resume

**JD:** Full Stack AI Engineer

**Step A — Section scores:**

```
Skills:           raw ~62% → calibrate: (62-10)/(75-10)×100 = 80.03%
Experience:       raw ~50% → calibrate: (50-10)/(75-10)×100 = 61.46%
Education:        raw ~42% → calibrate: (42-10)/(75-10)×100 = 49.45%
Responsibilities: raw ~56% → calibrate: (56-10)/(75-10)×100 = 71.28%
```

**Step B — Weighted overall:**

```
skills:           80.03 × 0.50 = 40.02
experience:       61.46 × 0.10 =  6.15
responsibilities: 71.28 × 0.25 = 17.82
education:        49.45 × 0.15 =  7.42
                                ──────
overall_score:                   71.40%
```

**How certifications boosted education (before/after adding certs to matching rules):**

```
BEFORE (education only):
  JD: "Bachelor's in CS, AI, Machine Learning, Data Science..."
  Resume: "Ramdeobaba College, B.Tech Electronics and CS, CGPA 9.49"
  → raw 31% → calibrated 32.4%
  "Electronics and CS" doesn't match "AI, Machine Learning"

AFTER (education + certifications):
  Resume: "Ramdeobaba College, B.Tech Electronics and CS, CGPA 9.49
           Supervised Machine Learning | Deep Learning.AI
           Advanced Learning Algorithms | Deep Learning.AI"
  → raw 42% → calibrated 49.45%
  "Machine Learning", "Deep Learning", "Algorithms" now in the text!
```

| Section | Before | After | Change |
|---|---|---|---|
| Skills | 80.03% | 80.03% | same |
| Experience | 63.35% | 61.46% | -1.89 (mild dilution) |
| Education | **32.40%** | **49.45%** | **+17.05** |
| Responsibilities | 71.28% | 71.28% | same |
| **Overall** | **69.03%** | **71.40%** | **+2.37** |

### Score Calibration — Why It's Needed

SBERT cosine similarity has a weird natural range:

| Raw SBERT Score | What It Actually Means | After Calibration |
|---|---|---|
| 10-20% | Noise — completely unrelated | 0% |
| 30% | Weak similarity | 30.8% |
| 55% | Strong match (SBERT terms) | 69.2% |
| 70%+ | Near-identical content | 100% |

Without calibration, a "good" resume shows 55% — looks mediocre to humans. After calibration, it shows 69% — much more intuitive.

---

## What V2 Does (vs V1)

| Feature | V1 | V2 |
|---|---|---|
| **Input format** | Full resume text vs full JD text | Resume sections vs JD sections |
| **Section detection** | None — treated as one blob | Font metadata headings (bold/larger) |
| **Comparison** | Full resume vs full JD | Section-wise (skills vs skills, etc.) |
| **Skill matching** | None | Two-pass (text + embedding) |
| **Scoring** | Single similarity % | Weighted per-section + overall |
| **API** | `/analyze` (one score) | `/analyze` + `/analyze-batch` |

---

## What Was Added After V2

These features were built on top of the V2 pipeline to improve accuracy for entry-level candidates:

| Feature | What | Where |
|---|---|---|
| **Score Calibration** | Maps SBERT's 10-75% range → 0-100% human scale | `embeddings.py` → `_calibrate_score()` |
| **Fresher Weights** | skills=0.50, exp=0.10, resp=0.25, edu=0.15 | `embeddings.py` → `SECTION_WEIGHTS` |
| **Batch Endpoint** | `/analyze-batch` — up to 5 resumes, ranked by score | `main.py` |
| **Expanded Matching Rules** | Certs, publications, achievements now contribute to scoring | `embeddings.py` → `SECTION_MATCHING_RULES` |
| **Pass 3: Cross-Match** | Missing skills tagged with related matched skill if similarity > 60% | `skill_gap.py` |
| **Related Match UI** | Missing skills with a related match show amber tags with `↔ node.js` label | `ResultsStep.jsx` |
| **Helper Refactor** | `_build_jd_sections()` and `_analyze_single_resume()` extracted for reuse | `main.py` |

---

## Performance Optimizations

These are internal-only changes — same output, just faster:

| # | Optimization | File | Impact |
|---|---|---|---|
| 1 | **Single PDF open** — `_parse_pdf()` extracts text + chars in one open | `extraction.py` | ~30-40% extraction speedup |
| 2 | **Batch encoding** — single `model.encode(list)` instead of N individual calls | `skill_gap.py` | ~50-70% Pass 2 speedup |
| 3 | **Embedding cache** — `_compute_pair_similarity_cached()` avoids re-embedding same text | `embeddings.py` | Eliminates 2-4 redundant model calls |
| 5 | **Pre-compiled regex** — patterns compiled at module level, not per call | `extraction.py` | Small (~5-10ms saved) |

---

## How This Differs From Traditional ATS

| Feature | Traditional ATS (Keyword) | Our System (Semantic) |
|---|---|---|
| Matching method | Exact keyword counting | SBERT embedding similarity |
| "react.js" vs "react" | ❌ Different strings | ✅ Semantic match |
| "html5" vs "html" | ❌ Miss | ✅ Version-tolerant |
| Section awareness | ❌ Treats resume as one blob | ✅ Compares skills↔skills, edu↔edu |
| "express.js" ↔ "node.js" | ❌ No relation concept | ✅ Cross-match: related_match tag |
| Certs/publications boost | ❌ Ignored | ✅ Enriches relevant section comparisons |
| Fresher fairness | ❌ Penalizes low experience | ✅ Experience weight = 10% only |
| Score readability | ❌ Raw keyword count | ✅ Calibrated 0-100% scale |

### Limitations

- **Not a knowledge graph.** SBERT measures text similarity, not logical relationships. "Machine Learning" ↔ "Deep Learning" scores only 0.38 because they're different phrases, even though DL is a subset of ML. A domain-specific skill taxonomy would fix this but adds complexity.
- **PDF format dependent.** Works reliably with standard resume templates where fonts allow heading detection. Scanned image PDFs or extremely unconventional layouts may not parse correctly.
- **Cross-match is contextual, not promotional.** Related matches are tagged but not auto-promoted to "matched" — they stay in missing_skills with a tag. The recruiter decides.

---

## API Response Format

### Single Resume: `POST /analyze`

```json
{
  "overall_score": 71.4,
  "section_scores": {
    "skills": 80.03,
    "experience": 61.46,
    "education": 49.45,
    "responsibilities": 71.28
  },
  "matched_skills": [
    {"skill": "javascript", "confidence": 95},
    {"skill": "mongodb", "confidence": 50}
  ],
  "missing_skills": [
    {"skill": "express.js", "confidence": 29, "related_match": "node.js"},
    {"skill": "docker", "confidence": 22, "related_match": null}
  ],
  "skill_coverage_percent": 56.2,
  "resume_sections_detected": ["education", "experience", "publications",
                                "achievements", "projects", "skills",
                                "certifications"]
}
```

### Multiple Resumes: `POST /analyze-batch`

```json
{
  "rankings": [
    {"rank": 1, "filename": "Resume_A.pdf", "overall_score": 71.4, ...},
    {"rank": 2, "filename": "Resume_B.pdf", "overall_score": 55.2, ...}
  ],
  "total_resumes": 2
}
```

Error handling: bad PDFs get error entries instead of crashing the batch:
```json
{"rank": 3, "filename": "bad.pdf", "overall_score": null, "error": "Could not extract text"}
```

---

## Understanding the Scores

| Score Range | What It Means |
|---|---|
| **70-100%** | Excellent match — strong alignment |
| **50-70%** | Good match — solid candidate |
| **35-50%** | Moderate — some gaps but relevant |
| **15-35%** | Weak — significant mismatches |
| **0-15%** | Poor — section missing or unrelated |

**Why 100% skill coverage ≠ 100% overall score:**
- Skills section score (80%) ≠ coverage (100%) — SBERT measures text similarity, not skill counting
- Other sections drag the average: experience=61%, education=49%
- Missing resume sections apply full penalty at their weight

---

## Frontend Components

| File | What It Does |
|---|---|
| `api.js` | Axios calls to `POST /analyze-batch`. Console-logs the raw backend JSON for debugging. |
| `UploadStep.jsx` | File upload UI. Accepts 1-5 PDF files. |
| `JdFormStep.jsx` | JD input form with 4 fields: skills, experience, education, responsibilities. Calls the API. |
| `ResultsStep.jsx` | Displays results. Matched skills = green tags. Missing skills = red tags. Missing with `related_match` = **amber tags** with `↔ node.js` label. Hover shows tooltip: "Candidate likely knows this". |

---

## Code Reading Guide

Read in this order to understand the full system:

1. **`main.py`** — Start here. See `/analyze` (line 50) for the pipeline orchestration. Then `/analyze-batch` (line 213) for batch processing.

2. **`extraction.py`** — `extract_sections()` (line 281) is the main function. Follow `_parse_pdf()` → `_extract_headings_from_chars()` → section splitting.

3. **`embeddings.py`** — Start at `SECTION_MATCHING_RULES` (line 156) and `SECTION_WEIGHTS` (line 166). Then read `compute_section_similarity()` for the scoring loop. `_calibrate_score()` (line 191) is the calibration math.

4. **`skill_gap.py`** — `analyze_skill_gaps()` is the entry point. Follow Pass 1 (text match), Pass 2 (embedding match), then Pass 3 (cross-match) to see the three-pass system.

5. **`frontend/src/components/ResultsStep.jsx`** — The results UI. Missing skills with `related_match` render as amber tags; others as red.

6. **`frontend/src/services/api.js`** — API call to `/analyze-batch`. Console-logs the raw backend JSON.

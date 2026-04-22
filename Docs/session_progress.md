# Session Progress — April 22, 2026

## What We Did

### 1. Multi-Resume Batch Ranking (`/analyze-batch`)

Added a new endpoint that accepts **up to 5 resumes** against the same JD, scores each independently through the existing V2 pipeline, and returns a **ranked list** (highest score first).

**Files changed:**
- `main.py` — added `/analyze-batch` endpoint + helper functions (`_build_jd_sections`, `_analyze_single_resume`)
- `test_api.py` — rewritten to test both `/analyze` and `/analyze-batch`
- `Docs/multi_resume_batch.md` — design doc with flow, code changes, API response format

**How it works:**
```
Loop through each resume PDF:
  1. extract_sections() → get skills, experience, projects, etc.
  2. compute_section_similarity() → compare against JD sections
  3. analyze_skill_gaps() → two-pass skill matching
Sort results by overall_score → assign rank numbers → return
```

No changes to `extraction.py`, `embeddings.py`, or `skill_gap.py` — just a loop around existing functions.

---

### 2. Score Calibration (Solution A)

**Problem:** SBERT cosine similarity has a natural range of ~10-75%. A "good match" showing 55% looks mediocre to humans.

**Fix:** Added `_calibrate_score()` in `embeddings.py` — linear rescaling from SBERT's raw range to 0-100%:

```python
RAW_FLOOR = 10.0    # below this = noise
RAW_CEILING = 75.0  # realistic max

def _calibrate_score(raw_score):
    calibrated = (raw_score - RAW_FLOOR) / (RAW_CEILING - RAW_FLOOR) * 100
    return clamp(calibrated, 0, 100)
```

**Applied inside** `_compute_pair_similarity()` — so all section scores get calibrated, but hardcoded 0% for missing sections stays 0%.

**Result:** Skills score went from 59% → 75%, education from 57% → 73%. Ranking order preserved (linear transformation).

---

### 3. Low Score Investigation

**Why overall scores are still ~42-52%:**

| Cause | Impact |
|---|---|
| Missing resume sections (e.g., no experience) → 0% × 0.30 weight | Huge — loses ~15 points |
| Short JD text vs long resume sections | SBERT similarity is lower when text lengths differ |
| Current weights penalize freshers | experience=0.30 is too heavy for freshers with no work history |

**Proposed fresher-focused weights (not yet applied):**

```python
SECTION_WEIGHTS = {
    "skills": 0.50,           # up from 0.45
    "experience": 0.10,       # down from 0.30 (freshers don't have much)
    "responsibilities": 0.25, # up from 0.20
    "education": 0.15,        # up from 0.05 (matters for freshers)
}
```

**Solution B (weight redistribution for missing sections) was rejected** — it would inflate scores for candidates who genuinely lack experience, breaking ranking fairness.

---

## Pending

- [ ] Apply fresher-focused weights and retest
- [ ] Commit score calibration changes
- [ ] Performance optimizations (saved in `implementation_plan.md` for later)

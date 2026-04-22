# Multi-Resume Batch Analysis — Design Doc

## What This Does

Instead of analyzing **1 resume** at a time, the system accepts **up to 5 resumes** against the same JD, scores each one independently, and returns a **ranked list** from best match to worst.

---

## How It Works

```
                    ┌── Resume 1.pdf ──→ extract sections → score → 72.5%
                    │
JD (same for all) ──┼── Resume 2.pdf ──→ extract sections → score → 58.3%
                    │
                    ├── Resume 3.pdf ──→ extract sections → score → 81.2%
                    │
                    ├── Resume 4.pdf ──→ extract sections → score → 44.7%
                    │
                    └── Resume 5.pdf ──→ extract sections → score → 63.0%
                                                                      │
                                                         Sort by score ▼

                    Rank 1: Resume 3.pdf — 81.2%
                    Rank 2: Resume 1.pdf — 72.5%
                    Rank 3: Resume 5.pdf — 63.0%
                    Rank 4: Resume 2.pdf — 58.3%
                    Rank 5: Resume 4.pdf — 44.7%
```

Each resume goes through the **exact same V2 pipeline** independently:
1. `extract_sections()` — get skills, experience, projects, etc.
2. `compute_section_similarity()` — compare sections against JD
3. `analyze_skill_gaps()` — two-pass skill matching

Then the results are sorted by `overall_score` (descending) and assigned rank numbers.

---

## What Changes

### Files that DO NOT change
- **`extraction.py`** — no changes (same PDF parsing)
- **`embeddings.py`** — no changes (same similarity computation)
- **`skill_gap.py`** — no changes (same skill matching)

### Files that change

#### `main.py` — Add new `/analyze-batch` endpoint

The existing `/analyze` endpoint stays exactly as-is. We add a **new** endpoint alongside it.

---

## Code Changes

### Before (current `main.py` — single resume)

```python
@app.post("/analyze")
async def analyze(
    resume: UploadFile = File(...),                    # ← ONE file
    jd_skills: Optional[str] = Form(None),
    jd_experience: Optional[str] = Form(None),
    jd_education: Optional[str] = Form(None),
    jd_responsibilities: Optional[str] = Form(None),
):
    # 1. Extract sections from the ONE resume
    pdf_bytes = await resume.read()
    resume_sections = extract_sections(pdf_bytes)

    # 2. Score it
    section_results = compute_section_similarity(resume_sections, jd_sections)

    # 3. Skill gap
    skill_results = analyze_skill_gaps(resume_sections, jd_sections["skills"])

    # 4. Return ONE result
    return {
        "overall_score": section_results["overall_score"],
        "section_scores": section_results["section_scores"],
        "matched_skills": skill_results["matched_skills"],
        ...
    }
```

### After (new endpoint — multiple resumes)

```python
@app.post("/analyze-batch")
async def analyze_batch(
    resumes: list[UploadFile] = File(...),             # ← MULTIPLE files (up to 5)
    jd_skills: Optional[str] = Form(None),
    jd_experience: Optional[str] = Form(None),
    jd_education: Optional[str] = Form(None),
    jd_responsibilities: Optional[str] = Form(None),
):
    # Validate: 1-5 resumes, all PDFs
    if len(resumes) > 5:
        raise HTTPException(422, "Maximum 5 resumes allowed per batch.")

    # Build JD sections dict (same as /analyze)
    jd_sections = { ... }

    # Process each resume independently
    results = []
    for resume_file in resumes:
        pdf_bytes = await resume_file.read()

        # Same 3 steps as /analyze
        resume_sections = extract_sections(pdf_bytes)
        section_results = compute_section_similarity(resume_sections, jd_sections)
        skill_results = analyze_skill_gaps(resume_sections, jd_sections["skills"])

        results.append({
            "filename": resume_file.filename,
            "overall_score": section_results["overall_score"],
            "section_scores": section_results["section_scores"],
            "matched_skills": skill_results["matched_skills"],
            "missing_skills": skill_results["missing_skills"],
            "skill_coverage_percent": skill_results["skill_coverage_percent"],
            "resume_sections_detected": [...],
        })

    # Sort by overall_score (highest first) and assign ranks
    results.sort(key=lambda r: r["overall_score"], reverse=True)
    for i, result in enumerate(results):
        result["rank"] = i + 1

    return {
        "rankings": results,
        "total_resumes": len(results),
    }
```

### Key differences between `/analyze` and `/analyze-batch`

| Aspect | `/analyze` (current) | `/analyze-batch` (new) |
|---|---|---|
| Input | 1 PDF file | 1-5 PDF files |
| Processing | Single pipeline run | Loop: same pipeline × N resumes |
| Output | Flat JSON with scores | `rankings` array, sorted by score |
| Ranking | N/A | Each result gets a `rank` field |

---

## API Response Format

### `/analyze-batch` Response

```json
{
  "rankings": [
    {
      "rank": 1,
      "filename": "Resume_AbhijeetMate.pdf",
      "overall_score": 81.2,
      "section_scores": {
        "skills": 85.3,
        "experience": 72.1,
        "education": 90.0,
        "responsibilities": 68.4
      },
      "matched_skills": [
        {"skill": "javascript", "confidence": 95},
        {"skill": "react", "confidence": 95}
      ],
      "missing_skills": [
        {"skill": "kubernetes", "confidence": 22.3}
      ],
      "skill_coverage_percent": 80.0,
      "resume_sections_detected": ["skills", "experience", "projects", "education"]
    },
    {
      "rank": 2,
      "filename": "Resume_AtharvNayak.pdf",
      "overall_score": 72.5,
      ...
    },
    {
      "rank": 3,
      ...
    }
  ],
  "total_resumes": 3
}
```

---

## Error Handling

| Error | When | HTTP Code |
|---|---|---|
| No resumes uploaded | Empty file list | 422 |
| More than 5 resumes | Too many files | 422 |
| Non-PDF file | Any file doesn't end in `.pdf` | 422 |
| PDF has no text | Scanned image PDF | 422 (per-resume error in response) |
| At least one JD field required | All JD fields empty | 422 |

For individual resume failures (e.g., one PDF is corrupted), we **skip that resume** and include an error entry in the results rather than failing the entire batch.

```json
{
  "rank": 5,
  "filename": "corrupted.pdf",
  "error": "Could not extract text from this PDF.",
  "overall_score": null
}
```

---

## Timing Estimate

| Resumes | Estimated Time (CPU) |
|---|---|
| 1 | ~4-9 seconds |
| 3 | ~12-27 seconds |
| 5 | ~20-45 seconds |

Processing is sequential — each resume is analyzed one after another. The bottleneck is `model.encode()` (SBERT on CPU).

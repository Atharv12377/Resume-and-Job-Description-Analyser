# V2 Plan: Section-Wise Matching

## Overview

**V1:** Chunk entire resume and JD into 290-word blocks → compare all pairs → single score.
**V2:** Split resume into labeled sections, accept JD as structured form → compare only relevant sections → section-level scores.

---

## Stage 1: Resume Section Detection

### 1a. Find Headings (pdfplumber font metadata)

```python
for char in page.chars:
    # char["size"], char["fontname"], char["text"]
    # Heading = larger font or bold compared to body text
```

- Find the most common font size (= body text)
- Lines with larger/bolder font = headings
- Extract heading text + position → split resume text between headings

### 1b. Classify Headings (dictionary matching)

```python
SECTION_HEADERS = {
    "skills": [
        "skills", "technical skills", "tech stack", "core competencies",
        "technologies", "tools", "proficiencies", "areas of expertise",
        "technical proficiency", "programming languages",
    ],
    "experience": [
        "experience", "work experience", "professional experience",
        "employment", "employment history", "career history", "work history",
        "internship", "internships",
    ],
    "projects": [
        "projects", "technical projects", "personal projects",
        "academic projects", "key projects", "side projects",
    ],
    "education": [
        "education", "academic background", "qualifications",
        "academic qualifications", "degrees",
    ],
    "certifications": [
        "certifications", "certificates", "licenses",
        "professional certifications", "courses", "training",
    ],
    "publications": [
        "publications", "research papers", "papers",
        "published works", "research",
    ],
    "achievements": [
        "achievements", "accomplishments", "awards",
        "honors", "recognition", "extracurricular",
    ],
    "summary": [
        "summary", "about", "about me", "profile", "objective",
        "professional summary", "career objective", "introduction",
    ],
}
```

**Output:** Dictionary of `{section_name: section_text}` e.g.:
```python
{
    "skills": "JavaScript, React, Node.js, PostgreSQL...",
    "experience": "Software Engineer at XYZ | 2024...",
    "projects": "Chat App — Socket.IO, MongoDB...",
    "education": "B.Tech Computer Science, 8.5 CGPA...",
}
```

### Files to modify:
- **`extraction.py`** — add `extract_sections(pdf_bytes)` using font metadata + dictionary

---

## Stage 2: Structured JD Input (Frontend Form)

Instead of one big JD text box, the frontend sends:

```json
{
    "jd_skills": "React, Node.js, PostgreSQL, Docker...",
    "jd_experience": "3+ years full stack development...",
    "jd_education": "B.Tech CS or equivalent...",
    "jd_responsibilities": "Build REST APIs, maintain CI/CD..."
}
```

### Files to modify:
- **`main.py`** — update `/analyze` endpoint to accept structured JD fields
- **Frontend** — form with separate fields (future)

---

## Stage 3: Section-Wise Matching

### Matching Rules

| JD Section | Compare Against | Why |
|---|---|---|
| `jd_skills` | resume `skills` + `projects` | skills appear in both |
| `jd_experience` | resume `experience` | direct comparison |
| `jd_education` | resume `education` | direct comparison |
| `jd_responsibilities` | resume `experience` + `projects` | responsibilities = what you've done |

### Scoring

**Per-section scores:** For each JD section, embed it + embed the matched resume section(s), compute cosine similarity → section score (0-100%).

```
jd_skills vs resume(skills + projects)             → 85%
jd_experience vs resume(experience)                 → 45%
jd_education vs resume(education)                   → 90%
jd_responsibilities vs resume(experience + projects) → 68%
```

**Overall score:** Weighted average — skills and experience matter more than education.

```python
WEIGHTS = {
    "skills": 0.35,           # most important
    "experience": 0.30,
    "responsibilities": 0.25,
    "education": 0.10,        # least important
}
# Overall = (85×0.35) + (45×0.30) + (68×0.25) + (90×0.10) = 69.25%
```

If a JD section is empty (not provided), its weight gets redistributed to the remaining sections.

### Files to modify:
- **`embeddings.py`** — add `compute_section_similarity(resume_sections, jd_sections)`

---

## Stage 4: Updated Skill Gap Analysis (Two-Pass Process)

### Pass 1 — Word-Wise Text Match

- Take each skill from `jd_skills` (split by commas) and check if it appears **word-wise** in the resume's `skills` section text + `projects` section text.
- Case-insensitive, exact substring match (e.g., "React" found in "React, Node.js, Docker...").
- Skills found here → added to `matched_skills` list.
- Skills **not** found here → forwarded to Pass 2.

### Pass 2 — Semantic Embedding Match (for unmatched skills only)

- For each JD skill that was **not** matched in Pass 1, create an embedding of that skill.
- Create an embedding of the resume's **skills section text** (not 290-word chunks like V1).
- Compute cosine similarity between each unmatched skill embedding and the skills section embedding.
- If similarity ≥ threshold (e.g., 0.5) → add to `matched_skills`.
- If similarity < threshold → add to `missing_skills`.

**Why this fixes V1:** In V1, skill embeddings were compared against 290-word resume chunks, causing dilution — a short phrase like "Docker" would get low similarity against a large mixed-content chunk. Now we compare against the **skills section only** (~40-50 words), giving much more meaningful similarity scores.

### Output

```python
{
    "matched_skills": ["React", "Node.js", "Docker", ...],   # found via Pass 1 or Pass 2
    "missing_skills": ["Kubernetes", "Terraform", ...],       # not found in either pass
    "skill_coverage_percent": 60.0                            # matched / total × 100
}
```

### Files to modify:
- **`skill_gap.py`** — accept resume sections dict, run Pass 1 (text match) then Pass 2 (embedding match) against skills section

---

## Stage 5: Updated API Response

```json
{
    "overall_score": 72.5,
    "section_scores": {
        "skills": 85.2,
        "experience": 45.3,
        "education": 90.0,
        "responsibilities": 67.8
    },
    "matched_skills": [...],
    "missing_skills": [...],
    "skill_coverage_percent": 60.0,
    "resume_sections_detected": ["skills", "experience", "projects", "education"]
}
```

---

## Implementation Order

| Stage | What | Depends On |
|---|---|---|
| **Stage 1** | Resume section detection in `extraction.py` | Nothing — start here |
| **Stage 2** | Structured JD input in `main.py` | Nothing — can parallel with Stage 1 |
| **Stage 3** | Section-wise matching in `embeddings.py` | Stage 1 + 2 |
| **Stage 4** | Updated skill gap in `skill_gap.py` | Stage 1 |
| **Stage 5** | Updated API response | Stage 3 + 4 |

---

## Edge Cases

- **Missing section:** Resume has no "Projects" → skip that match, don't penalize
- **Unrecognized heading:** Not in dictionary → store as "other", ignore for matching
- **Canva/designed resumes:** Two-column layouts may produce messy char data — document as limitation
- **No headings detected:** Fallback to V1 chunking approach

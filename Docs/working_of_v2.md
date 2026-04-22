# Working of V2 — Resume & JD Analyzer

This document explains how the V2 system currently works, stage by stage.

---

## Architecture Overview

```
Resume PDF ──→ extraction.py ──→ Section Detection ──→ { skills, projects, experience, education, ... }
                                                                │
JD Form Fields ──→ { jd_skills, jd_experience,                  │
                     jd_education, jd_responsibilities }         │
                         │                                       │
                         ├──→ embeddings.py ─→ Section-Wise Similarity Scores
                         │                                       │
                         └──→ skill_gap.py ──→ Skill Gap Analysis (Two-Pass)
                                                                 │
                                                    ┌────────────┘
                                                    ▼
                                          V2 API Response
                                    (overall_score, section_scores,
                                     matched/missing skills, etc.)
```

---

## Stage 1: Resume Section Detection (`extraction.py`)

### Goal
Split a resume PDF into labeled sections like `skills`, `experience`, `projects`, `education`, etc.

### How It Works

#### Step 1 — Extract All Characters
Uses `pdfplumber` to read every character on every page, including font metadata (`size`, `fontname`, `x0`, `x1`, `top`).

#### Step 2 — Group Characters into Lines
Characters are grouped by `(page_index, rounded_top)` — characters with similar vertical position (`top`) are on the same line.

#### Step 3 — Build Line Text with Word Gap Detection (`_build_line_text()`)
Characters are sorted by their **x-position** (left to right). A space is inserted when the gap between consecutive characters exceeds **30% of the character width**.

**Why this is needed:** Some PDF fonts (especially LaTeX small caps like `CMCSC10`) don't include explicit space characters in the character stream. Without gap detection, "Technical Skills" would be extracted as "TechnicalSkills".

```
Characters:  T|e|c|h|n|i|c|a|l|   |S|k|i|l|l|s
X-positions: 0 5 10 15 20 25 30 35 40 [GAP] 55 60 65 70 75 80

Gap between 'l' (x1=43) and 'S' (x0=55) = 12px
Char width of 'S' = 7px
Gap (12) > 0.3 × width (2.1) → INSERT SPACE
Result: "Technical Skills" ✓
```

#### Step 4 — Identify Heading Lines
A line is classified as a heading if:
- Its **average font size** is larger than the body text size (most common size), OR
- Its **font name** contains "bold" (case-insensitive)

Lines shorter than 2 chars or longer than 60 chars are skipped.

#### Step 5 — Classify Headings (`_classify_heading()`)
Each heading is matched to a **canonical section name** using a dictionary (`SECTION_HEADERS`):

| Canonical Name | Example Variations |
|---|---|
| `skills` | "Technical Skills", "Tech Stack", "Core Competencies" |
| `experience` | "Experience", "Work Experience", "Internship" |
| `projects` | "Projects", "Technical Projects", "Personal Projects" |
| `education` | "Education", "Academic Background", "Qualifications" |
| `certifications` | "Certifications", "Courses", "Training" |
| `publications` | "Publications", "Research Papers" |
| `achievements` | "Achievements", "Awards", "Honors" |
| `summary` | "Summary", "About Me", "Career Objective" |

Matching is done in two passes:
1. **Exact match** — `heading_text` in dictionary
2. **Substring match** — any dictionary variation is a substring of the heading text

Headings that don't match anything → classified as `"other"`.

#### Step 6 — Split Text Between Headings (`extract_sections()`)

**Critical: Only recognized section headings are used as split points.** Headings classified as `"other"` (job titles like "SDE - AI Intern", dates like "2025", project names) are **skipped**. This prevents sub-headings from cutting sections short.

Text between two consecutive section headings becomes that section's content.

**Flexible heading matching:** If the heading text from char-level extraction doesn't exactly match the `extract_text()` output (spacing differences), a regex fallback matches the words with flexible whitespace (`technical\s+skills`).

**Fallback:** If no headings are detected at all → returns `{"full_text": <entire resume>}`.

---

## Stage 2: Structured JD Input (`main.py`)

### Goal
Accept the job description as structured form fields instead of a single text blob, enabling section-wise comparison.

### Input Fields (all optional)
| Field | Purpose | Example |
|---|---|---|
| `jd_skills` | Required skills (comma-separated) | "React, Node.js, MongoDB" |
| `jd_experience` | Experience requirements | "2+ years MERN stack..." |
| `jd_education` | Education requirements | "B.Tech in CS..." |
| `jd_responsibilities` | Job responsibilities | "Build REST APIs..." |

The `/analyze` endpoint accepts these as `Form` parameters alongside the resume PDF upload.

---

## Stage 3: Section-Wise Similarity Scoring (`embeddings.py`)

### Goal
Compare each JD section against the relevant resume section(s) and produce per-section similarity scores + a weighted overall score.

### Matching Rules

Each JD section is compared against specific resume sections:

| JD Section | Compared Against (Resume) |
|---|---|
| `skills` | skills, projects |
| `experience` | experience, projects |
| `responsibilities` | experience, projects, skills |
| `education` | education, certifications |

For each pair, the **highest similarity score** is taken (not averaged).

### Similarity Computation (`_compute_pair_similarity()`)
1. Both texts are split into **290-word chunks** (with 30-word overlap)
2. Each chunk is embedded using SBERT (`all-mpnet-base-v2`)
3. **Cosine similarity** is computed between all chunk pairs
4. The **maximum similarity** across all chunk pairs is the score for that section pair

### Overall Score Calculation

```
overall_score = Σ (section_weight × section_score)
```

**Current weights (user-configured):**

| Section | Weight |
|---|---|
| skills | 0.45 |
| experience | 0.30 |
| responsibilities | 0.20 |
| education | 0.05 |

**Weight redistribution:** If a JD section is not provided (empty), its weight is redistributed proportionally to the other sections. For example, if `jd_education` is empty, its 0.05 weight is split among skills, experience, and responsibilities.

### Score Interpretation

| Overall Score | Meaning |
|---|---|
| 70-100% | Excellent match |
| 50-70% | Good match |
| 35-50% | Moderate match |
| 20-35% | Weak match |
| 0-20% | Poor match |

> **Note:** SBERT cosine similarity rarely exceeds 80% even for near-identical text. A score of 50%+ is genuinely strong.

---

## Stage 4: Skill Gap Analysis (`skill_gap.py`)

### Goal
Determine which JD skills the resume has (matched) and lacks (missing), using a two-pass approach.

### Step 1 — Parse JD Skills (`_parse_jd_skills()`)

The comma-separated JD skills text is parsed with several smart features:

#### Parenthesis-Aware Splitting
Items inside parentheses are extracted as separate skills, and noise words are filtered out:
```
Input:  "AI/ML libraries (TensorFlow, PyTorch, or similar)"
Output: ["tensorflow", "pytorch", "ai/ml libraries"]
         ↑ from parens (noise "similar" dropped)  ↑ outer text kept
```

#### Compound Splitting
Skills joined by "and"/"or" are split:
```
Input:  "Git and GitHub"
Output: ["git", "github"]
```

#### Leading "and"/"or" Stripping
Common in "X, Y, and Z" lists:
```
Input:  "and understanding of web performance optimization"
Output: "understanding of web performance optimization"
```

### Step 2 — Pass 1: Text Match

Each JD skill is searched for in the **skills + projects** section text (lowercased).

#### Single-Word Skills
Uses **word boundary regex** to avoid partial matches:
```
Pattern: \breact\b
Matches: "React, Node.js" ✓
Doesn't match: "reactive programming" ✗
```

#### Multi-Word Skills
Uses **substring matching**:
```
"restful api development" in text → True/False
```

#### Version-Tolerant Fallback
If exact match fails, strips trailing digits and retries:
```
"html5" → \bhtml5\b fails → strip digits → \bhtml\b → matches ✓
"css3"  → \bcss3\b  fails → strip digits → \bcss\b  → matches ✓
```

#### Parenthetical Matching
For skills like `"authentication (jwt)"`, also checks for the inner term:
```
"authentication (jwt)" → not found as phrase → extract "jwt" → \bjwt\b → matches ✓
```

**Matched skills** get **95% confidence** and are added to the `matched_skills` list.

### Step 3 — Pass 2: Semantic Embedding Match

Skills that **weren't found** by text match go to Pass 2.

#### The Problem: Whole-Section Embedding (V2 Initial Approach)

The first version of Pass 2 embedded the **entire skills section** as a single vector and compared each JD skill against it.

```
Skills Section (one embedding):
"Languages: JavaScript, Java
 Developer Tools: Git, GitHub, Postman, VS Code
 Technologies & Frameworks: React, Next.js, Node.js, Express, Socket.IO,
 REST APIs, JWT, OAuth 2.0, MongoDB, PostgreSQL, Tailwind CSS, Arcjet
 Concepts: REST Architecture, Authentication & Authorization, Database Design"
```

When you embed all of this into **one 768-dimensional vector**, the embedding becomes a semantic average of 20+ different technologies. Each individual skill's signal gets **diluted** — the vector doesn't strongly represent any single skill.

**Result:** Comparing `"react.js"` (a short, specific phrase) against this averaged vector gave only **~29% similarity** — well below the 45% threshold — even though "React" is literally written in the section.

| JD Skill | Confidence (Old) | Threshold | Result |
|---|---|---|---|
| `react.js` | 29.0% | 45% | ❌ Missing |
| `express.js` | 38.3% | 45% | ❌ Missing |
| `html5` | 36.2% | 45% | ❌ Missing |

#### The Fix: Line-by-Line Comparison (Current Approach)

Instead of embedding the whole section, Pass 2 now:

1. Splits the **skills section** into individual lines
2. Splits the **projects section** into individual lines
3. Filters out lines < 5 characters (noise)
4. **Batch-embeds** all lines (efficient — one `model.encode()` call, ~50-100ms)
5. For each unmatched JD skill:
   - Embed the skill phrase
   - Compare against **each line embedding** individually
   - Take the **max** similarity score across all lines
6. If max ≥ threshold (0.45) → **matched**

**Why it works:** Each line contains only 5-8 skills instead of 20+. The embedding of a single line like `"Technologies & Frameworks: React, Next.js, Node.js, Express"` is much more specific, so comparing `"react.js"` against it gives a **much higher** similarity score.

| JD Skill | Old (Whole Section) | New (Line-by-Line) | Result |
|---|---|---|---|
| `express.js` | 38.3% | **50.9%** | ✅ Now Matched |
| `html5` | 36.2% | **54.2%** | ✅ Now Matched |
| `restful apis` | ~40% | **67.2%** | ✅ Now Matched |
| `react.js` | 29.0% | **44.6%** | ⚠️ Just below threshold |

#### Why This Is Generalized

Lines are a **universal structure** in every resume format:
- **Comma lists:** `"React, Node.js, Express"` → one line, one embedding
- **Bullet points:** `"• JavaScript • React • Node.js"` → one line per bullet
- **Pipe-separated:** `"JavaScript | React | Node.js"` → one line
- **Category + list:** `"Languages: Java, Python, C++"` → one line per category
- **Project descriptions:** `"Built a REST API using Express and MongoDB"` → one line per bullet

No matter how the resume formats its skills, splitting by newlines gives shorter, more focused text chunks that produce better embeddings.

---

## Stage 5: V2 API Response (`main.py`)

### Response Format
```json
{
  "overall_score": 51.55,
  "section_scores": {
    "skills": 53.93,
    "experience": 43.73,
    "education": 30.79,
    "responsibilities": 63.1
  },
  "matched_skills": [
    {"skill": "javascript", "confidence": 95},
    {"skill": "react.js", "confidence": 95}
  ],
  "missing_skills": [
    {"skill": "node.js", "confidence": 30.8},
    {"skill": "mongodb", "confidence": 29.2}
  ],
  "skill_coverage_percent": 38.1,
  "resume_sections_detected": ["skills", "projects", "education", "certifications"]
}
```

| Field | Description |
|---|---|
| `overall_score` | Weighted average of section scores (0-100) |
| `section_scores` | Individual similarity score per JD section (0-100) |
| `matched_skills` | JD skills found in the resume (Pass 1 or Pass 2) |
| `missing_skills` | JD skills NOT found; confidence = embedding similarity score |
| `skill_coverage_percent` | `(matched / total) × 100` |
| `resume_sections_detected` | Which sections were found in the resume PDF |

### Understanding the Two Scoring Systems

A common confusion: **100% skill coverage does NOT mean 100% skills section score**. These are two **independent** scoring systems:

| Score | Comes From | What It Measures |
|---|---|---|
| `skill_coverage_percent` | `skill_gap.py` | "Were these specific skills **found** on the resume?" (yes/no per skill) |
| `section_scores.skills` | `embeddings.py` | "How **semantically similar** is the JD skills TEXT to the resume skills TEXT?" (embedding cosine similarity) |

#### Why they differ — Example

**JD skills input:** `"HTML, CSS, JavaScript"`
**Resume skills section:** `"Languages: JavaScript, Java | Tools: Git, GitHub, Postman | Technologies: React, Next.js, Node.js, Express, Socket.IO, REST APIs, JWT, OAuth 2.0, MongoDB, PostgreSQL, Tailwind CSS | Concepts: REST Architecture, Authentication, Database Design"`

**Skill coverage:** HTML ✅, CSS ✅, JavaScript ✅ → **100%** (all 3 found by text match)

**Section score:** The embedding of `"HTML, CSS, JavaScript"` (3 basic web skills) is compared against the embedding of the entire skills section (20+ technologies). These vectors are semantically different — the resume's vector represents a much broader tech stack. Cosine similarity = **~48%**.

Think of it like this: the JD is a **3-word paragraph** and the resume skill section is a **50-word paragraph**. Even if those 3 words exist in the longer text, the overall semantic "meaning" of both paragraphs is quite different.

#### How each section score is calculated

```
JD skills text: "HTML, CSS, JavaScript"
                    ↓
              Embed with SBERT → Vector A (768 dims)

Resume skills section: "Languages: JavaScript, Java..."
                    ↓
              Embed with SBERT → Vector B (768 dims)

section_scores.skills = cosine_similarity(A, B) × 100 = 48%
```

Each section follows the same process:

| Section Score | What's Compared |
|---|---|
| `skills` | JD skills text **vs** resume skills + projects section (best of both) |
| `experience` | JD experience text **vs** resume experience + projects (best of both) |
| `education` | JD education text **vs** resume education + certifications (best of both) |
| `responsibilities` | JD responsibilities text **vs** resume experience + projects + skills (best of three) |

#### How overall score is calculated

```
overall = (0.45 × skills) + (0.30 × experience) + (0.20 × responsibilities) + (0.05 × education)

Example:
overall = (0.45 × 48) + (0.30 × 0) + (0.20 × 36) + (0.05 × 42)
        = 21.6 + 0 + 7.2 + 2.1
        = 30.9%
```

---

## Real-World Example: Abhijeet Mate Resume vs AI + Full Stack JD

### Input
- **Resume:** Abhijeet Mate — React.js, Next.js, TypeScript, Flask, Spring Boot, TensorFlow, Keras, PostgreSQL, Firebase
- **JD:** AI/ML + Full Stack role requiring MERN stack, TensorFlow, PyTorch, prompt engineering, etc.

### Response
```json
{
  "overall_score": 55.21,
  "section_scores": {
    "skills": 59.61,
    "experience": 45.41,
    "education": 32.98,
    "responsibilities": 65.59
  },
  "matched_skills": [
    {"skill": "javascript", "confidence": 95},
    {"skill": "react.js", "confidence": 95},
    {"skill": "restful apis", "confidence": 95},
    {"skill": "html5", "confidence": 95},
    {"skill": "css3", "confidence": 95},
    {"skill": "git", "confidence": 95},
    {"skill": "github", "confidence": 95},
    {"skill": "python", "confidence": 95},
    {"skill": "tensorflow", "confidence": 95},
    {"skill": "ai apis", "confidence": 53.7},
    {"skill": "mongodb", "confidence": 50},
    {"skill": "pytorch", "confidence": 41.2},
    {"skill": "node.js", "confidence": 41.1}
  ],
  "missing_skills": [
    {"skill": "machine learning concepts", "confidence": 37.8},
    {"skill": "express.js", "confidence": 29},
    {"skill": "prompt engineering", "confidence": 28.6},
    {"skill": "data handling", "confidence": 27.7},
    {"skill": "scalable system design", "confidence": 27.6},
    {"skill": "problem solving", "confidence": 22.6},
    {"skill": "debugging", "confidence": 22.3}
  ],
  "skill_coverage_percent": 65,
  "resume_sections_detected": ["education", "experience", "publications", "achievements", "projects", "skills", "certifications"]
}
```

### Analysis — Semantic Matching in Action

Some interesting matches from this response:

| JD Skill | Resume Has | Confidence | Why It Matched |
|---|---|---|---|
| `node.js` (41.1%) | Next.js (runs on Node) | Semantic | Embedding sees "Next.js" ≈ "Node.js" — related runtime |
| `mongodb` (50%) | PostgreSQL, Firebase, Firestore | Semantic | Embedding sees database similarity |
| `pytorch` (41.2%) | TensorFlow, Keras | Semantic | Embedding sees ML framework similarity |
| `ai apis` (53.7%) | GROQ API, Flask, LangChain | Semantic | Embedding sees AI API integration patterns |

These are **not** false positives in a recruiter's sense — someone who knows Next.js likely understands Node.js basics, and someone who uses TensorFlow could pick up PyTorch. The confidence scores (41-53%) are lower than direct matches (95%), clearly distinguishing "related skill" from "exact match".

---

## Threshold Design Decision

**Current threshold: 0.40 (40%)**

| Threshold | What Happens |
|---|---|
| 0.50+ | **Too strict** — misses naming variants like `react.js` ↔ `react` (44.6%) |
| 0.45 | **Strict** — catches some variants but misses borderline cases |
| **0.40** | **Sweet spot** — catches naming variants + gives credit for related skills |
| 0.35 | **Lenient** — may start matching unrelated skills as similar |

**Why 0.40 works:**
- **Naming variants** (react.js/react, express.js/express) score 40-50% → ✅ matched
- **Genuinely absent** skills (debugging, problem solving) score 20-27% → ❌ correctly missing
- The **confidence score** still differentiates: 95% = exact match, 41% = semantic/related

---

## File Summary

| File | Role |
|---|---|
| `extraction.py` | PDF text extraction, section detection via font metadata |
| `embeddings.py` | SBERT model loading, section-wise similarity, chunking |
| `skill_gap.py` | Two-pass skill matching (text → embedding) |
| `main.py` | FastAPI endpoint, orchestration, response formatting |
| `requirements.txt` | Dependencies (pdfplumber, sentence-transformers, sklearn, fastapi, etc.) |

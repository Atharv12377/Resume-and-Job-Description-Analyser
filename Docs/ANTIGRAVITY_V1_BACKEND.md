# Resume & JD Analyzer — V1 Backend Plan
**Antigravity** | FastAPI · Python · SBERT · spaCy

---

## Table of Contents
1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [ML Pipeline — How It Works](#4-ml-pipeline--how-it-works)
5. [API Endpoints](#5-api-endpoints)
6. [Code Quality Guidelines](#6-code-quality-guidelines)
7. [Phase-Wise Execution Plan](#7-phase-wise-execution-plan)
8. [Common Mistakes to Avoid](#8-common-mistakes-to-avoid)
9. [requirements.txt](#9-requirementstxt)
10. [Git Workflow — Branches, PRs, and Merging](#10-git-workflow--branches-prs-and-merging)
11. [What V2 Will Add](#11-what-v2-will-add)

---

## 1. Project Overview

Resume & JD Analyzer V1 is the first working version of an intelligent recruitment screening system. The backend accepts a resume (PDF) and a job description (text), processes them using NLP-based deep learning models, and returns a semantic match score along with a skill gap analysis.

This document is the complete implementation guide for Antigravity to build the FastAPI backend for V1.

### V1 Scope — What We Are Building

- Single resume PDF + Job Description text as input
- Full-text semantic similarity score using SBERT
- Skill extraction from JD using spaCy
- Semantic skill-by-skill matching against the resume
- Matched skills + Missing skills as output

> **Not in V1:** No UI, no multi-resume ranking, no deployment. Just a clean, tested, working FastAPI backend.

---

## 2. Tech Stack

### Core Framework

| Library / Tool | Version | Purpose |
|---|---|---|
| FastAPI | 0.110+ | Web framework for building the REST API |
| Uvicorn | Latest | ASGI server to run FastAPI in development |
| Python | 3.10+ | Language runtime |
| python-multipart | Latest | Required by FastAPI to handle file uploads |

### ML & NLP Libraries

| Library | Version | Purpose |
|---|---|---|
| sentence-transformers | 2.7+ | Loads SBERT model, generates semantic embeddings |
| scikit-learn | 1.4+ | Cosine similarity computation between vectors |
| spaCy | 3.7+ | NLP processing, noun chunk extraction from JD |
| en_core_web_sm | spaCy model | Pre-trained English language model for spaCy |

### File Handling

| Library | Purpose |
|---|---|
| pdfplumber | Extracts plain text from uploaded PDF resumes |
| io (built-in Python) | Handles in-memory file bytes without writing to disk |

### Dev & Testing Tools

| Tool | Purpose |
|---|---|
| Swagger UI (built into FastAPI) | Testing API endpoints via browser at `/docs` |
| Git + GitHub | Version control, branching, pull requests |
| Virtual Environment (venv) | Isolated Python environment for the project |

> **SBERT Model:** `all-MiniLM-L6-v2` — lightweight but highly accurate. Generates 384-dimensional embeddings. Auto-downloads on first run via the sentence-transformers library. No manual download needed.

---

## 3. Project Structure

The GitHub repo currently only has a `README.md`. You need to create two top-level folders: `backend/` and `frontend/`. This document covers the backend only. The frontend folder will be set up in V2.

### Repository Root Layout

```
resume-analyzer/              ← GitHub repo root
├── README.md                 ← Already exists
├── backend/                  ← YOU CREATE THIS (all V1 work goes here)
└── frontend/                 ← Created later in V2 (ignore for now)
```

### Inside the backend/ Folder

```
resume-analyzer/
└── backend/
    ├── main.py               # FastAPI app entry point, route definitions
    ├── extraction.py         # PDF text extraction + text cleaning
    ├── embeddings.py         # SBERT model loading + embedding generation
    ├── skill_gap.py          # spaCy skill extraction + semantic skill matching
    ├── requirements.txt      # All Python dependencies
    ├── .gitignore            # Ignore venv, __pycache__, .env etc.
    └── README.md             # Backend-specific setup instructions
```

### How to Create the backend/ Folder

Do this on your feature branch (see Section 10), **not on main**.

```bash
# After cloning the repo and creating your branch:

mkdir backend
cd backend
echo '# Resume Analyzer Backend' > README.md

# Create empty placeholder files
touch main.py extraction.py embeddings.py skill_gap.py requirements.txt .gitignore

# Add .gitignore content
echo 'venv/' >> .gitignore
echo '__pycache__/' >> .gitignore
echo '*.pyc' >> .gitignore
echo '.env' >> .gitignore

# Stage and commit
git add .
git commit -m "chore: scaffold backend folder structure"
git push origin feature/backend-setup
```

---

## 4. ML Pipeline — How It Works

### 4.1 The Full Flow

From your perspective the flow is simple: upload a PDF resume and paste a JD, hit the endpoint, get back JSON with the score and skill gaps. Internally the API runs two pipelines in sequence.

```
USER ACTION:
  POST /analyze
  → Attach:  resume.pdf  (file upload)
  → Attach:  jd          (plain text in the form body)

WHAT THE API DOES INTERNALLY:

  Step 1: Extract text from the uploaded PDF using pdfplumber
          pdf bytes → raw text → cleaned text
                |
                +---------------------------+
                |                           |
                ▼                           ▼
      PIPELINE A: Full Match       PIPELINE B: Skill Gap

      Encode resume text           Extract skill phrases from JD
      Encode JD text                  using spaCy noun chunks
      Cosine similarity            For each skill phrase:
      → match_score (0-100)          Encode with SBERT
                                     Compare with resume embedding
                                     sim > 0.45 → MATCHED ✅
                                     sim < 0.45 → MISSING ❌
                |                           |
                +---------------------------+
                              |
                              ▼
      API returns JSON back to you:
      {
        match_score: 78.4,
        matched_skills: [...],
        missing_skills: [...],
        skill_coverage_percent: 60.0
      }
```

---

### 4.2 extraction.py

Converts a raw PDF (received as bytes from the API) into clean plain text ready for the model.

```python
# extraction.py
import pdfplumber
import io
import re

# Extracts plain text from a PDF given as raw bytes.
# Returns cleaned text as a single string.
def extract_text_from_pdf(pdf_bytes):
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        pages_text = [page.extract_text() for page in pdf.pages]
        raw_text = ' '.join(filter(None, pages_text))
    return clean_text(raw_text)

# Removes special characters and extra whitespace from text.
def clean_text(text):
    text = re.sub(r'[^\w\s.,;:-]', ' ', text)  # keep letters, numbers, basic punctuation
    text = re.sub(r'\s+', ' ', text)            # collapse multiple spaces into one
    return text.strip()
```

---

### 4.3 embeddings.py

Loads the SBERT model once at startup and provides functions to generate embeddings and compute cosine similarity.

> **Important:** Load the model at module level — not inside any function. It takes 2-3 seconds and should not happen on every API request.

```python
# embeddings.py
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity

# Load model once at module level — not inside functions
model = SentenceTransformer('all-MiniLM-L6-v2')

# Returns a 384-dimensional embedding vector for the given text.
def get_embedding(text):
    return model.encode(text)

# Returns cosine similarity between two texts as a percentage (0-100).
def compute_similarity(resume_text, jd_text):
    resume_embedding = model.encode(resume_text)
    jd_embedding = model.encode(jd_text)
    score = cosine_similarity([resume_embedding], [jd_embedding])[0][0]
    return round(float(score) * 100, 2)
```

---

### 4.4 skill_gap.py

Extracts skill-like phrases from the JD using spaCy, then checks each skill semantically against the resume using SBERT embeddings.

```python
# skill_gap.py
import spacy
from embeddings import model
from sklearn.metrics.pairwise import cosine_similarity

nlp = spacy.load('en_core_web_sm')

# Words that look like skills but are not — filter these out
STOP_PHRASES = {
    'experience', 'knowledge', 'understanding', 'ability',
    'skills', 'years', 'team', 'work', 'role', 'position',
    'responsibilities', 'requirements', 'candidates', 'degree'
}

# Uses spaCy to extract noun chunk phrases from the JD.
# Filters noise words to keep only skill-like phrases.
def extract_skills_from_jd(jd_text):
    doc = nlp(jd_text)
    skills = []
    for chunk in doc.noun_chunks:
        phrase = chunk.text.lower().strip()
        if 2 < len(phrase) < 30 and phrase not in STOP_PHRASES:
            skills.append(phrase)
    return list(set(skills))  # remove duplicates

# For each skill from the JD, checks if it exists semantically in the resume.
# Returns two lists: matched skills and missing skills.
def analyze_skill_gaps(resume_text, jd_text, threshold=0.45):
    jd_skills = extract_skills_from_jd(jd_text)

    # Encode resume once — not inside the loop
    resume_embedding = model.encode(resume_text)

    matched = []
    missing = []

    for skill in jd_skills:
        skill_embedding = model.encode(skill)
        similarity = cosine_similarity([skill_embedding], [resume_embedding])[0][0]

        if similarity >= threshold:
            matched.append({
                'skill': skill,
                'confidence': round(float(similarity) * 100, 2)
            })
        else:
            missing.append({
                'skill': skill,
                'confidence': round(float(similarity) * 100, 2)
            })

    return matched, missing
```

---

## 5. API Endpoints

### GET /health

| Property | Detail |
|---|---|
| Method | GET |
| URL | /health |
| Auth Required | No |
| Purpose | Confirm the server and model are loaded and ready |

**Response:**
```json
{
  "status": "ok",
  "model": "all-MiniLM-L6-v2",
  "message": "Resume Analyzer V1 is running"
}
```

---

### POST /analyze

| Property | Detail |
|---|---|
| Method | POST |
| URL | /analyze |
| Content-Type | multipart/form-data |
| Auth Required | No |
| Input 1 | `resume` (File) — PDF file upload |
| Input 2 | `jd` (string) — Job description as plain text |

**Success Response (200 OK):**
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

**Error Response (422 — bad input or PDF parsing failed):**
```json
{
  "detail": "Could not extract text from the uploaded PDF."
}
```

---

### Complete main.py

```python
# main.py
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from extraction import extract_text_from_pdf
from embeddings import compute_similarity
from skill_gap import analyze_skill_gaps

app = FastAPI(
    title='Resume Analyzer API',
    description='V1 - Semantic resume and JD matching',
    version='1.0.0'
)

# CORS — needed when a frontend eventually calls this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],  # restrict this in V2/V3
    allow_methods=['*'],
    allow_headers=['*'],
)

@app.get('/health')
def health_check():
    return {
        'status': 'ok',
        'model': 'all-MiniLM-L6-v2',
        'message': 'Resume Analyzer V1 is running'
    }

@app.post('/analyze')
async def analyze_resume(
    resume: UploadFile = File(...),
    jd: str = Form(...)
):
    # Step 1: Extract text from the uploaded PDF
    pdf_bytes = await resume.read()
    resume_text = extract_text_from_pdf(pdf_bytes)
    print(f'[INFO] Extracted {len(resume_text)} characters from resume')

    if not resume_text or len(resume_text) < 50:
        raise HTTPException(
            status_code=422,
            detail='Could not extract text from the uploaded PDF.'
        )

    # Step 2: Compute overall semantic similarity
    match_score = compute_similarity(resume_text, jd)
    print(f'[INFO] Match score: {match_score}%')

    # Step 3: Skill gap analysis
    matched, missing = analyze_skill_gaps(resume_text, jd)
    print(f'[INFO] Matched skills: {[s["skill"] for s in matched]}')
    print(f'[INFO] Missing skills: {[s["skill"] for s in missing]}')

    # Step 4: Compute skill coverage percentage
    total = len(matched) + len(missing)
    skill_coverage = round((len(matched) / total) * 100, 2) if total > 0 else 0.0

    return {
        'match_score': match_score,
        'matched_skills': matched,
        'missing_skills': missing,
        'total_jd_skills': total,
        'skill_coverage_percent': skill_coverage
    }
```

### Testing via Swagger UI

FastAPI auto-generates an interactive testing UI from your code. No external tools needed.

Once the server is running, open your browser and go to:
```
http://localhost:8000/docs
```

Steps to test `/analyze`:

1. Click on `POST /analyze` in the list
2. Click **"Try it out"** button
3. A file picker appears for `resume` — select a `.pdf` file
4. In the `jd` text box, paste a full job description
5. Click the blue **Execute** button and wait 3-4 seconds
6. The JSON response appears below under **"Response body"**

> **Note:** Swagger UI is just a browser interface for sending requests manually. The actual testing — choosing which resume to upload, reading the output, deciding if results make sense — is done manually by the person testing. Antigravity's job ends at writing the working code.

There is also `/redoc` at `http://localhost:8000/redoc` — a cleaner read-only documentation view, useful for sharing with the frontend team.

---

## 6. Code Quality Guidelines

The person reviewing this code has experience in Express.js but is new to FastAPI and Python. Write code that someone coming from a JavaScript/Express background can read without getting lost. **Simple, clean, and readable is the goal — not clever or over-engineered.**

Think of FastAPI routes exactly like Express routes:
- `@app.post('/analyze')` is the same idea as `app.post('/analyze', handler)`
- The function below the decorator is your handler
- Keep it clean, keep it simple

---

### 6.1 Variable and Function Names

Use full, descriptive names. Never abbreviate just to save typing.

| Bad ❌ | Good ✅ |
|---|---|
| `rt` | `resume_text` |
| `emb` | `resume_embedding` |
| `sim` | `similarity_score` |
| `res` | `matched_skills` |
| `fn(t1, t2)` | `compute_similarity(resume_text, jd_text)` |

---

### 6.2 Comments

Write a short comment above every function — what it does, what goes in, what comes out. One or two lines max.

```python
# BAD — no comments, reader has to guess
def process(b):
    with pdfplumber.open(io.BytesIO(b)) as pdf:
        t = ' '.join(p.extract_text() for p in pdf.pages)
    return re.sub(r'\s+', ' ', t).strip()


# GOOD — short comment, clear names
# Extracts plain text from a PDF given as raw bytes.
# Returns cleaned text as a single string.
def extract_text_from_pdf(pdf_bytes):
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        pages_text = [page.extract_text() for page in pdf.pages]
        raw_text = ' '.join(filter(None, pages_text))
    return clean_text(raw_text)
```

---

### 6.3 Keep Functions Small and Single-Purpose

Each function should do exactly one thing. If a function is doing two things, split it.

```python
# BAD — one function doing everything
def analyze(pdf_bytes, jd_text):
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        text = ' '.join(p.extract_text() for p in pdf.pages)
    text = re.sub(r'\s+', ' ', text).strip()
    emb1 = model.encode(text)
    emb2 = model.encode(jd_text)
    score = cosine_similarity([emb1], [emb2])[0][0]
    # ... and so on


# GOOD — each function has one job
resume_text = extract_text_from_pdf(pdf_bytes)           # extraction.py
match_score = compute_similarity(resume_text, jd_text)   # embeddings.py
matched, missing = analyze_skill_gaps(resume_text, jd)   # skill_gap.py
```

---

### 6.4 No Over-Engineering

V1 is about getting something working and readable. Do not add classes, decorators, abstract layers, or design patterns unless they are genuinely needed.

---

### 6.5 Log Results to the Console

Add `print()` statements at key points in the pipeline so you can see what is happening when a request comes in. This makes debugging much easier — you can see exactly what the extracted text and scores look like in the terminal instead of guessing.

```python
resume_text = extract_text_from_pdf(pdf_bytes)
print(f'[INFO] Extracted {len(resume_text)} characters from resume')

match_score = compute_similarity(resume_text, jd)
print(f'[INFO] Match score: {match_score}%')

matched, missing = analyze_skill_gaps(resume_text, jd)
print(f'[INFO] Matched skills: {[s["skill"] for s in matched]}')
print(f'[INFO] Missing skills: {[s["skill"] for s in missing]}')
```

These logs appear in the uvicorn terminal every time a request hits `/analyze`. Remove or clean them up in V2 once everything is confirmed working.

---

## 7. Phase-Wise Execution Plan

Complete one phase fully before moving to the next.

---

### Phase 1 — Environment Setup & Project Scaffolding `Day 1`

**Goal:** Create the `backend/` folder inside the repo, set up the virtual environment, install all dependencies, and get a basic `/health` endpoint running. All of this happens on the `feature/backend-setup` branch — **not on main**.

**Tasks:**
1. Clone the repo and create the `feature/backend-setup` branch
2. Create the `backend/` folder with all placeholder files inside it
3. Set up a virtual environment inside the `backend/` folder
4. Install all dependencies from `requirements.txt`
5. Write the basic `main.py` with just the `/health` endpoint
6. Run the server locally and confirm `/health` returns 200 OK
7. Raise a PR for `feature/backend-setup → main`

```bash
# After cloning and creating branch feature/backend-setup
mkdir backend && cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate       # Mac/Linux
venv\Scripts\activate          # Windows

# Install all dependencies
pip install fastapi uvicorn python-multipart
pip install sentence-transformers scikit-learn
pip install spacy pdfplumber
python -m spacy download en_core_web_sm

# Run the server (from inside backend/ folder)
uvicorn main:app --reload --port 8000

# Test health endpoint
curl http://localhost:8000/health
# OR just open http://localhost:8000/docs in the browser
```

**Definition of Done:** `backend/` folder exists on GitHub via PR. Server starts without errors. `GET /health` returns `{ status: ok }`. All team members can clone, switch to the branch, and start the server.

---

### Phase 2 — Build extraction.py `Day 2`

**Goal:** Write and test the PDF text extraction and cleaning pipeline in complete isolation.

**Tasks:**
1. Write `extract_text_from_pdf()` using pdfplumber as shown in Section 4.2
2. Write `clean_text()` to remove special characters and collapse whitespace
3. Test locally with 3-4 real resume PDFs
4. Print the extracted text to console and verify it looks correct
5. Handle edge case: PDF with no extractable text (scanned image PDFs)
6. Commit to `feature/extraction` and raise a PR

```python
# test_extraction.py — run this directly to test, no API needed yet
from extraction import extract_text_from_pdf

with open('sample_resume.pdf', 'rb') as f:
    pdf_bytes = f.read()

text = extract_text_from_pdf(pdf_bytes)
print(f'Extracted {len(text)} characters')
print(text[:500])  # print first 500 chars to verify
```

**Definition of Done:** `extract_text_from_pdf()` works on at least 3 different real resume PDFs. Extracted text is clean and readable. PR raised, reviewed, and merged into main.

---

### Phase 3 — Build embeddings.py + skill_gap.py `Days 3–4`

**Goal:** Build the SBERT embedding, cosine similarity, spaCy skill extraction, and semantic skill matching logic.

**embeddings.py tasks:**
1. Write the module with SentenceTransformer loaded at module level
2. Write `get_embedding()` and `compute_similarity()` functions
3. Test: encode two similar texts → similarity should be > 0.7
4. Test: encode two completely different texts → similarity should be < 0.3

**skill_gap.py tasks:**
1. Write `extract_skills_from_jd()` using spaCy noun chunks
2. Add the `STOP_PHRASES` filter set
3. Write `analyze_skill_gaps()` with `threshold=0.45`
4. Test with a sample JD — print extracted skills and verify they make sense
5. Test with a resume + JD pair — verify matched/missing classification looks correct
6. Tune the threshold if results seem off (try range 0.4 to 0.55)

```python
# test_ml.py — run directly to test
from embeddings import compute_similarity
from skill_gap import extract_skills_from_jd, analyze_skill_gaps

jd = """
We are looking for a Python developer with experience in
FastAPI, Docker, PostgreSQL, and REST API design.
Knowledge of AWS and Git is required.
"""

resume = """
Experienced software developer with 2 years of Python.
Built REST APIs using Flask and FastAPI.
Worked with Git and GitHub for version control.
"""

score = compute_similarity(resume, jd)
print(f'Match Score: {score}%')

skills = extract_skills_from_jd(jd)
print(f'Skills found in JD: {skills}')

matched, missing = analyze_skill_gaps(resume, jd)
print(f'Matched: {[s["skill"] for s in matched]}')
print(f'Missing: {[s["skill"] for s in missing]}')
```

**Definition of Done:** `compute_similarity()` gives a sensible score (60–85%) for a reasonably matching resume + JD pair. Skill extraction pulls real skill phrases. Matched/missing classification is logical. Both files committed on their branches and PRs raised.

---

### Phase 4 — FastAPI Integration + End-to-End Testing `Day 5`

**Goal:** Connect all three modules into `main.py`, expose the `/analyze` endpoint, and do complete end-to-end testing via Swagger UI.

**Tasks:**
1. Write the complete `main.py` as shown in Section 5
2. Confirm all imports work (extraction, embeddings, skill_gap)
3. Start the server: `uvicorn main:app --reload`
4. Open `http://localhost:8000/docs` in the browser
5. Test `/health` — should return 200 OK
6. Test `/analyze` with a real resume PDF and JD text via Swagger UI
7. Test with 5 different resume + JD combinations, record the results
8. Test edge cases: empty JD, corrupted PDF, very short resume
9. Verify error responses return 422 with clear detail messages
10. Final PR to merge everything into main

**Definition of Done:** `POST /analyze` returns correct JSON with `match_score`, `matched_skills`, `missing_skills`, and `skill_coverage_percent`. Results make logical sense across 5 test cases. Error handling works for bad inputs. V1 backend is complete and demo-ready.

---

## 8. Common Mistakes to Avoid

| Mistake | Why It Happens | Fix |
|---|---|---|
| Loading SBERT model inside a function | Causes 2-3 second delay on every API call | Load the model at module level, outside all functions |
| Encoding resume inside the skill loop | Encodes the same text hundreds of times unnecessarily | Encode resume once before the loop, reuse the vector |
| Threshold set too high (e.g., 0.7) | Almost every skill gets flagged as missing | Start at 0.45, adjust based on observed results |
| Not handling empty PDF text | Server crashes with unhelpful 500 error | Check text length after extraction, raise 422 with message |
| No CORS middleware | Frontend will get blocked by browser security | Always add CORSMiddleware to the FastAPI app |
| Working directly on main branch | Impossible to do code reviews or handle conflicts | Always work on feature branches, raise PRs |

---

## 9. requirements.txt

Create this file inside the `backend/` folder. Everyone installs from this file to ensure consistent environments.

```
fastapi==0.110.0
uvicorn[standard]==0.29.0
python-multipart==0.0.9
sentence-transformers==2.7.0
scikit-learn==1.4.2
spacy==3.7.4
pdfplumber==0.11.0
```

> After installing, run: `python -m spacy download en_core_web_sm`

---

## 10. Git Workflow — Branches, PRs, and Merging

The repo currently only has `main` with a README. **Nobody works directly on main.** Every change goes through a feature branch and a Pull Request.

### Branch Ownership

| Branch Name | Owner | What It Does |
|---|---|---|
| `feature/backend-setup` | Person 1 (lead) | Creates backend/ folder, scaffold files, requirements.txt |
| `feature/extraction` | Person 3 | Writes extraction.py inside backend/ |
| `feature/embeddings` | Person 1 | Writes embeddings.py inside backend/ |
| `feature/skill-gap` | Person 2 | Writes skill_gap.py inside backend/ |
| `feature/fastapi-integration` | Person 1 | Writes main.py, wires everything together |

> **Rule:** Nobody ever commits directly to main. Every single change goes through a branch and a PR.

---

### Step 1 — Create Your Branch and Start Work

```bash
# Clone the repo (only needed once)
git clone https://github.com/your-org/resume-analyzer.git
cd resume-analyzer

# Make sure you're on main and it's up to date
git checkout main
git pull origin main

# Create YOUR branch from main
git checkout -b feature/extraction
# You are now on your own branch. main is untouched.

# Do your work, then stage and commit
git add .
git commit -m "feat: add PDF text extraction and clean_text function"

# Push your branch to GitHub
git push origin feature/extraction
# Your branch is now visible on GitHub. main is still untouched.
```

---

### Step 2 — How to Raise a Pull Request (PR) on GitHub

1. Go to the GitHub repository in your browser
2. You'll see a yellow banner: *"feature/extraction had recent pushes"* — click **"Compare & pull request"**
3. If no banner, click the **"Pull requests"** tab → **"New pull request"**
4. Set base branch to `main`, compare branch to your feature branch
5. Write a title: e.g. `feat: PDF text extraction pipeline`
6. In the description, write what you did and how to test it
7. On the right side under **"Reviewers"**, assign your two teammates
8. Click **"Create pull request"**

Your PR is now open. Teammates will review, comment, and approve it.

---

### Step 3 — Responding to Review Comments

```bash
# If a teammate requests changes:

# Make the changes in your local files, then:
git add .
git commit -m "fix: handle empty PDF text edge case"

# Push to the SAME branch — GitHub updates the PR automatically
git push origin feature/extraction
```

---

### Step 4 — Merging Your Branch into Main

1. Go to your open PR on GitHub
2. Scroll to the bottom — if there's at least 1 approval, the green merge button is active
3. Click **"Merge pull request"**
4. Click **"Confirm merge"**
5. Optionally click **"Delete branch"** to clean up

After someone else's PR merges, update your local:

```bash
git checkout main
git pull origin main

# Update YOUR feature branch with the latest main
git checkout feature/skill-gap
git rebase origin/main
```

---

### Merge Order for This Project

Because some files import from others, PRs must merge in this order:

1. `feature/backend-setup` — creates the folder and scaffold
2. `feature/extraction` — no dependencies
3. `feature/embeddings` — no dependencies
4. `feature/skill-gap` — imports from embeddings.py
5. `feature/fastapi-integration` — imports all three modules

---

### Daily Git Routine

```bash
# Every morning before starting work
git fetch origin
git rebase origin/main     # stay up to date with what teammates merged

# While working, commit often
git add .
git commit -m "feat: add skill confidence score to output"

# End of day, push your branch
git push origin feature/your-branch-name
```

---

## 11. What V2 Will Add

Do **not** implement any of these in V1.

| Feature | Description |
|---|---|
| Multiple resume upload | Accept a list of resumes, score all against one JD |
| Candidate ranking | Sort candidates by composite score (semantic + skill coverage) |
| Section-wise parsing | Parse resume into Skills, Experience, Education separately |
| Weighted composite score | 60% overall semantic + 40% skill coverage = final score |
| Next.js frontend | UI for upload, results display, skill gap badges |
| AWS EC2 deployment | Deploy FastAPI on EC2 with Nginx reverse proxy |

---

## Summary

| Phase | Focus | Duration | Output |
|---|---|---|---|
| 1 | Setup & Scaffolding | Day 1 | `/health` endpoint running, `backend/` folder on GitHub |
| 2 | Text Extraction | Day 2 | `extraction.py` complete and tested |
| 3 | ML Core | Days 3–4 | `embeddings.py` + `skill_gap.py` complete |
| 4 | FastAPI Integration | Day 5 | Full `/analyze` endpoint working end-to-end |

**V1 Deliverable:** A working FastAPI backend with `/health` and `/analyze` endpoints that accepts a single resume PDF and a job description, returns a semantic match score using SBERT + cosine similarity, and provides skill gap analysis using spaCy + semantic matching. Fully testable via Swagger UI at `http://localhost:8000/docs`.

# How the Skill Matching Works — Technical Explanation

## What We Send to the Model

We use the **`all-mpnet-base-v2`** SBERT model loaded locally via `sentence-transformers`. Every time we call `model.encode()`, we send a **piece of text** (a string) and get back a **768-number vector** (embedding) that represents the "meaning" of that text.

```
Input:  "React, Node.js, Express, MongoDB"     →  [0.032, -0.841, 0.119, ... 768 numbers]
Input:  "We need a React developer"             →  [0.045, -0.790, 0.203, ... 768 numbers]
Input:  "We need a plumber"                      →  [-0.512, 0.331, 0.044, ... 768 numbers]
```

Similar texts → similar vectors → **high cosine similarity** (close to 1.0)
Different texts → different vectors → **low cosine similarity** (close to 0.0)

---

## Pipeline A: Overall Match Score

### What we send:

| What | Example | Model Calls |
|---|---|---|
| Resume text (chunked ~290 words each) | "Atharv Nayak... JavaScript, Java... React, Node.js..." | batch encoded locally |
| JD text (chunked ~290 words each) | "We are looking for a Full Stack Web Developer..." | batch encoded locally |

### What gets compared:

Every **resume chunk embedding** gets compared against every **JD chunk embedding** using cosine similarity:

```
Resume Chunk 1 vs JD Chunk A → 0.42
Resume Chunk 1 vs JD Chunk B → 0.38
Resume Chunk 2 vs JD Chunk A → 0.55   ← best for JD-A
Resume Chunk 2 vs JD Chunk B → 0.49   ← best for JD-B

For each JD chunk → take the BEST resume chunk match
JD-A best = 0.55, JD-B best = 0.49
Final score = average(0.55, 0.49) = 52%
```

**Why chunking?** The model can only process ~290 words at a time. Without chunking, everything after 290 words gets silently thrown away.

---

## Pipeline B: Skill Gap Analysis

### Step 1: Extract Skills from JD (spaCy)

spaCy NLP reads the JD and pulls out "noun chunks" — phrases that look like skills:

```
JD: "...experience building responsive user interfaces using HTML, CSS,
     JavaScript, and frameworks like React, along with backend
     development using Node.js and Express..."

Raw spaCy output:   ["html", "css, javascript", "react", "node.js",
                     "express", "backend development", "restful apis",
                     "a full stack web developer", "candidates", ...]
```

#### Step 1a: Comma Splitting

spaCy sometimes combines comma-separated items into one chunk:
```
"css, javascript"  →  split into  →  ["css", "javascript"]
```

#### Step 1b: Noise Filtering

We remove non-skill phrases using a `STOP_PHRASES` set and heuristic rules:
```
Filtered OUT:      ["a full stack web developer", "candidates",
                    "both the frontend", "the developer", "attention",
                    "detail", "technologies", "frameworks", "role",
                    "developer", "entire stack"]

Kept (real skills): ["html", "css", "javascript", "react", "node.js",
                     "express", "backend development", "restful apis",
                     "mongodb", "sql", "git", "authentication"]
```

### Step 2: Two-Pass Matching

#### Pass 1 — Text Match (fast, no API calls)

For each skill, we first check: **does this exact word/phrase appear in the resume text?**

```python
"react" in resume_text.lower()      → True ✅  (found "React" in resume)
"mongodb" in resume_text.lower()    → True ✅  (found "MongoDB" in resume)
"node.js" in resume_text.lower()    → True ✅  (found "Node.js" in resume)
"docker" in resume_text.lower()     → False    (not in resume, needs Pass 2)
```

If found → **instant match at 95% confidence**, zero model calls needed.

#### Pass 2 — Semantic Match (for remaining skills only)

> **⚠️ CURRENT LIMITATION:** Pass 2 currently compares JD skill embeddings against
> 290-word resume chunk embeddings. This produces low similarity scores due to
> **scale mismatch** — explained in detail below.

For skills NOT found by direct text match, we use SBERT embeddings (now computed locally).

**The idea:** If "sql" doesn't appear as text in the resume, check if something *semantically similar* (like "postgresql") exists. This is where embeddings shine — the model *understands* that SQL and PostgreSQL are related, unlike keyword matching.

---

## The Scale Mismatch Problem (Current V1 Limitation)

### What's happening now (and why it fails)

Pass 2 compares a **1-word JD skill embedding** against **290-word resume chunk embeddings**:

```
embed("sql")                  → 768-dim vector focused on "SQL"
embed("Atharv Nayak...React,   → 768-dim vector that is a BLEND of 290 words
 Node.js...PostgreSQL...")       where "PostgreSQL" is 1 word out of 290
```

The chunk embedding is an average of ALL words in it. "PostgreSQL" barely moves the 768-dimensional vector when blended with 289 other words. Result:

```
"sql" vs 290-word chunk containing "PostgreSQL" → 17.7%  ← useless
```

**This means Pass 2 is currently broken.** Any JD skill that can't be matched by text/variants will almost always end up as "missing", even if the resume has a semantically related skill.

### Evidence: Skill-to-skill comparison WORKS

We tested what happens when we compare skill embeddings at the **same text length**:

| Comparison | Similarity | Verdict |
|---|---|---|
| "sql" vs "postgresql" | **59.1%** ✅ | Correctly identified as related |
| "html" vs "css" | **60.2%** ✅ | Correctly identified as related |
| "react" vs "reactjs" | **69.4%** ✅ | Correctly identified as same thing |
| "docker" vs "kubernetes" | **58.2%** ✅ | Correctly identified as related |
| "restful apis" vs "REST API design" | **80.5%** ✅ | Very high — almost the same concept |

vs what we were doing (skill-to-chunk):

| Comparison | Similarity | Verdict |
|---|---|---|
| "sql" vs 290-word resume chunk | **17.7%** ❌ | Useless — below any threshold |

**Conclusion:** The model CAN match "sql" to "postgresql" — we just need to compare at the right scale.

### Proposed Fix: Skills Section Embedding

Instead of comparing against the full 290-word resume chunk, extract just the **Technical Skills section** from the resume and compare against that.

**Why this works:**
- The skills section is short (~40-50 words), all densely packed with skill keywords
- Less dilution than a 290-word chunk → higher similarity scores
- Only needs **1 extra API call** (for the skills section embedding)

```
Resume Skills Section (extracted):
"JavaScript, Java, Git, GitHub, Postman, VS Code, React, Next.js, Node.js,
 Express, Socket.IO, REST APIs, JWT, OAuth 2.0, MongoDB, PostgreSQL,
 Tailwind CSS, Arcjet, REST Architecture, Authentication & Authorization,
 Database Design, API Integration"
                          ↓
                embed(skills_section) → 768-dim vector
                          ↓
Compare: embed("sql") vs embed(skills_section)
→ Higher similarity because "PostgreSQL" is 1 out of ~25 skills (not 1 out of 290 words)
```

**API call comparison:**

| Approach | Extra API Calls | Accuracy |
|---|---|---|
| Current (skill vs 290-word chunk) | 0 extra | ❌ Broken — scores too low |
| Skills section embedding | **+1 call** | ✅ Good — less dilution |
| Individual skill-to-skill | **+12 calls** (or 1 batched) | ✅✅ Best — no dilution at all |

### Step-by-step: Current Flow vs Proposed Fix

**Current flow (broken Pass 2):**

```
Step 1: Extract skills from JD using spaCy
        → ["react", "node.js", "sql", "mongodb", "html", ...]    (0 API calls)

Step 2: Pass 1 — text match each JD skill against resume text
        → "react" in resume? YES → matched at 95%                (0 API calls)
        → "sql" in resume? NO → goes to Pass 2

Step 3: Pass 2 — for each unmatched skill:
        → embed("sql")                                           (1 API call per skill)
        → compare against embed(290-word resume chunk)            (already exists from Pipeline A)
        → "sql" vs 290-word chunk = 17.7% → MISSING ❌           (score is meaninglessly low)
```

**Total: ~4 API calls** (2 chunks from Pipeline A + ~2 unmatched skills)
**Problem: Pass 2 never matches anything because of scale mismatch**

---

**Proposed flow (skills section fix):**

```
Step 1: Extract skills from JD using spaCy
        → ["react", "node.js", "sql", "mongodb", "html", ...]    (0 API calls)

Step 2: Pass 1 — text match each JD skill against resume text
        → "react" in resume? YES → matched at 95%                (0 API calls)
        → "sql" in resume? NO → goes to Pass 2

Step 3: Extract Technical Skills section from resume text
        → "JavaScript, Java, React, Node.js, ..., PostgreSQL, ..."
        → embed(skills_section)                                   (1 API call — done ONCE)

Step 4: Pass 2 — for each unmatched skill:
        → embed("sql")                                           (1 API call per skill)
        → compare against embed(skills_section)                   (reusing Step 3 embedding)
        → "sql" vs skills section = ~50-60%? → MATCHED ✅        (much higher — less dilution!)
```

**Total: ~5 API calls** (2 chunks + 1 skills section + ~2 unmatched skills)
**Only 1 extra API call** compared to current flow — the skills section embedding is created once and reused for all unmatched skills.

> **Note:** The skills section approach is a middle ground — better than chunk comparison,
> fewer API calls than individual skill matching. We may enhance this further in V2 with
> full skill-to-skill comparison using batched API calls.

---

## Bugs Fixed So Far

### Bug 1: Semantic-only matching (original V1)

We ONLY did semantic matching (Pass 2). Every skill was sent to the SBERT API and compared against resume chunk embeddings.

**The problem:** Comparing a **single word** embedding ("react") against a **290-word chunk** embedding produces very low cosine similarity (~0.35), even if "React" is literally written in that chunk. This is because:

```
"react" embedding         → captures meaning of just the word "React"
"Atharv Nayak... React,    → captures meaning of the ENTIRE 290-word chunk
 Node.js, Express..."        where "React" is just 1 word out of 290
```

The embedding of the full chunk is a blend of ALL words in it. One word ("React") barely moves the 768-dimensional vector. So the similarity between a single skill word and a long paragraph will always be low, even if the word is present.

**Fix:** Added Pass 1 (text match) — if "react" literally appears in the resume → instant match at 95%.

### Bug 2: Comma-combined skills

spaCy extracted "css, javascript" as one phrase. Text match for "css, javascript" as a combined string failed because the resume doesn't have that exact combined phrase.

**Fix:** Split comma-separated chunks into individual skills before matching.

### Bug 3: Skill phrasing variants

"restful apis" in the JD didn't match "REST APIs" in the resume via text match (different casing/phrasing), and semantic similarity was too low because of the single-word-vs-chunk problem.

**Current approach:** These cases now fall through to Pass 2 (semantic match) where the model handles the similarity (e.g., "restful apis" ≈ "REST APIs"). Previously used a variant dictionary, now removed in favor of letting the model handle it.

### Bug 4: Too much noise in extracted skills

41 "skills" were extracted, but most were junk like "a full stack web developer", "candidates", "attention", "detail", "role", "developer".

**Fix:** Expanded `STOP_PHRASES` set and added heuristic filters (strip determiners, check word count, filter common non-skill patterns).

### Overall improvement:

| Before | After |
|---|---|
| "react" → 35.3% → MISSING ❌ | "react" → 95% → MATCHED ✅ |
| "mongodb" → 33.9% → MISSING ❌ | "mongodb" → 95% → MATCHED ✅ |
| "css, javascript" → 23.2% → MISSING ❌ | "css" → 95% ✅, "javascript" → 95% ✅ |
| "restful apis" → 39.1% → MISSING ❌ | "restful apis" → goes to Pass 2 semantic match |
| "candidates" → 9.6% → MISSING ❌ | Filtered out entirely (not a skill) |
| 41 "skills" extracted (mostly noise) | ~12 real skills extracted |
| "sql" → 17.7% → MISSING ❌ | **Pending fix** — will match "postgresql" at ~59% |

---

## Current Pipeline Flow

```
User uploads resume.pdf + pastes JD text
            │
            ▼
   ┌─── extraction.py ───┐
   │  PDF → clean text    │
   └──────────┬───────────┘
              │
   ┌──── embeddings.py ────┐
   │  Chunk text (~290w)   │
   │  Local SBERT model    │
   │  Get 768-dim vectors  │
   │  Compare all pairs    │
   │  → match_score: 42%   │
   └──────────┬────────────┘
              │
   ┌───── skill_gap.py ──────┐
   │  spaCy extracts JD skills│
   │                          │
   │  Pass 1: direct text    │──→ "react" in resume? YES → 95% ✅
   │  match (word boundary)  │──→ "mongodb" in resume? YES → 95% ✅
   │                          │
   │  Pass 2: SBERT embed    │──→ "restful apis" vs chunks → semantic match
   │  (for unmatched only)   │──→ "docker" vs chunks → low → MISSING ❌
   │                          │
   │  → matched / missing    │
   └──────────┬───────────────┘
              │
              ▼
         JSON response
```

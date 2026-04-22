# Low Overall Scores — Problem & Solutions

## The Problem

Resumes that clearly match the JD are scoring ~34-40% overall. Example:

| Resume | Overall Score | Skill Coverage |
|---|---|---|
| Abhijeet Mate | 40.22% | 75% |
| Atharv Nayak | 33.94% | 87.5% |

87.5% skills matched but only 33.94% overall — doesn't make sense to a user.

---

## Why This Happens

### 1. Missing sections get 0% with heavy weights

Atharv's resume has no "Experience" section → experience score = **0%** × **0.30 weight** = 9 points lost.

```
overall = (59.37 × 0.45) + (0 × 0.30) + (27.49 × 0.20) + (34.46 × 0.05) = 33.94%
                              ↑ this kills the score
```

### 2. SBERT cosine similarity is naturally moderate

SBERT **rarely exceeds 70%** even for near-identical text. A 55% from SBERT is actually a strong match, but looks mediocre to a human expecting 80-90%.

### 3. Short JD vs long resume text

JD: `"React, Node.js, Docker"` (3 items) vs resume skills section with 20+ technologies. The embeddings have different "shapes" → moderate similarity even if all 3 JD skills exist in the resume.

---

## Proposed Solutions

### Solution A: Score Calibration (High Impact)

Map SBERT's natural range to a human-friendly range:

```
SBERT raw:     20% ────── 50% ────── 70%
               (bad)    (decent)   (great)
                 ↓         ↓         ↓
Calibrated:     0% ────── 60% ────── 100%
               (bad)    (decent)   (great)
```

A raw 55% becomes ~70% after calibration — matches human expectations.

### Solution B: Smart Weight Redistribution (Medium Impact)

Currently: missing section → 0% score → penalized.

Fix: If a section is **missing from the resume** (not detected), redistribute its weight to other sections instead of penalizing.

```
Before: (skills × 0.45) + (experience × 0.30) + (resp × 0.20) + (edu × 0.05)
                              ↑ 0% because section missing

After:  (skills × 0.60) + (resp × 0.27) + (edu × 0.07)
         ↑ weights redistributed among existing sections
```

> **Note:** If someone genuinely lacks experience, they'll still score lower in other sections (responsibilities, etc.) — ranking integrity is preserved.

### Solution C: Improve Section Detection (Low-Medium Impact)

Some headings aren't recognized because of formatting differences. Adding more heading variations to the dictionary reduces false 0% scores.

---

## Implementation Priority

| Solution | Impact | Effort | Do First? |
|---|---|---|---|
| A. Score calibration | High | Small | ✅ Yes |
| B. Weight redistribution | Medium | Small | ✅ Yes |
| C. Better section detection | Low-Medium | Small | Optional |

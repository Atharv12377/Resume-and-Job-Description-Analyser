# Project Viva Questions & Answers — Resume & JD Analyzer

> **Comprehensive Q&A covering model selection, architecture, scoring, design decisions, and potential examiner questions.**

---

## Section 1: Model Selection & Architecture

### Q1. Which model does your project use and why?

We use **`all-mpnet-base-v2`** from the `sentence-transformers` library.

| Part of Name | Meaning |
|---|---|
| `all` | Trained on **all** available sentence similarity datasets (~1 billion+ sentence pairs — NLI, paraphrases, Q&A, web search, forums) |
| `mpnet` | Base architecture — Microsoft's **MPNet** (Masked and Permuted Pre-training), an improvement over BERT |
| `base` | Model size — **110 million parameters** (vs `large` = 340M) |
| `v2` | Second version with improved training procedure |

**Why this specific model:**
1. **Ranked #1** on the [SBERT leaderboard](https://www.sbert.net/docs/pretrained_models.html) for semantic textual similarity tasks
2. **768-dimensional embeddings** — captures fine-grained semantic differences (e.g., "react.js" vs "react" vs "reactive programming")
3. **Runs on CPU** — no GPU required, ~20-50ms per sentence encoding
4. **Trained on diverse data** — understands tech terms from Stack Overflow, forums, Q&A datasets

---

### Q2. What is Sentence-BERT (SBERT)? How is it different from BERT?

**SBERT is a fine-tuning framework**, not a new architecture. It turns BERT-like models into efficient sentence-level embedding generators.

| Aspect | Vanilla BERT | SBERT |
|---|---|---|
| Input | Must feed BOTH sentences together | Each sentence independently |
| Output | Cross-encoded similarity score | Fixed-size vector per sentence |
| Comparison | O(n²) — 10,000 sentences = 100M forward passes | O(n) — embed once, compare with cosine |
| Use case | Classification, QA | Sentence similarity, retrieval |

```
BERT:   "React.js" + "React" → [BERT together] → score  (slow!)
SBERT:  "React.js" → vector₁  |  "React" → vector₂  → cosine(v₁, v₂) = 0.95  (fast!)
```

---

### Q3. Why MPNet instead of BERT as the base architecture?

MPNet improves on BERT in two ways:

| Feature | BERT | MPNet |
|---|---|---|
| Pre-training | Masked Language Modeling (MLM) only | MLM + Permuted Language Modeling (PLM) |
| Token dependency | Masked tokens are independent of each other | Considers dependencies between predicted tokens |
| Result | Good contextual understanding | **Better** contextual understanding |

MPNet sees more context during training → produces better embeddings for semantic similarity.

---

### Q4. Why 768 dimensions and not 384?

| Model | Dimensions | Parameters | Speed | Quality |
|---|---|---|---|---|
| `all-MiniLM-L6-v2` | 384 | 22M | ~5x faster | Good |
| `all-mpnet-base-v2` | **768** | 110M | Baseline | **Best** |

**Why we chose 768:**

1. **Accuracy > speed** — We process one resume at a time, not millions. Difference is ~200ms vs ~40ms — both feel instant.
2. **Fine-grained distinction needed** — We compare short skill phrases against resume lines. 768 dims separates "react.js" (same as React) from "reactive programming" (different concept) more cleanly.
3. **Memory not a concern** — 438MB model loads once at startup. We're on a server, not a phone.

**When would you pick 384?** Real-time search across millions of documents, mobile deployment, or sub-10ms latency requirements.

---

### Q5. What is the maximum input length? Why 290 words?

The model has a **384 token limit**. Using the approximation that 1 word ≈ 1.3 tokens:

```
384 tokens ÷ 1.3 tokens/word ≈ 290 words
```

Text longer than 290 words is **chunked** at sentence boundaries. Without chunking, everything after 290 words is silently truncated by the model.

---

### Q6. Is SBERT a CNN, RNN, or something else?

**SBERT is a Transformer-based model.** It is NOT a CNN and NOT an RNN.

| Architecture | Used? | Why/Why Not |
|---|---|---|
| CNN | ❌ | Fixed-size kernels — good for local patterns, bad for long-range word dependencies |
| RNN/LSTM | ❌ | Sequential processing, vanishing gradients, can't be parallelized |
| **Transformer** | ✅ | Self-attention looks at ALL words simultaneously, fully parallelizable |

**Family tree:** Transformer (2017) → BERT (2018) → MPNet (2020) → all-mpnet-base-v2 (our model)

---

### Q7. How does the model convert text to embeddings?

```
Input: "React.js, Node.js, Express"
         ↓
  1. Tokenization (WordPiece)
     ["[CLS]", "react", ".", "js", ",", "node", ".", "js", ",", "express", "[SEP]"]
         ↓
  2. Embedding Lookup (Token + Position + Type → shape: (N, 768))
         ↓
  3. 12 Transformer Encoder Layers (Self-Attention + FFN)
     Each token gets a contextual 768-dim representation
         ↓
  4. Mean Pooling
     Average ALL token vectors → ONE 768-dim sentence vector
         ↓
Output: [0.0234, -0.1562, 0.0891, ..., 0.0445]  (768 numbers)
```

**Mean Pooling** averages all token representations. This is why a long sentence with 20 skills produces a "diluted" embedding — each skill's signal gets averaged with 19 others.

---

### Q8. What are the internal layers of the model?

Each of the **12 Transformer layers** contains:

1. **Multi-Head Self-Attention (12 heads × 64 dims each)**
   - Computes Q (Query), K (Key), V (Value) matrices
   - `Attention(Q,K,V) = softmax(Q × Kᵀ / √64) × V`
   - 12 heads learn different relationships (syntax, semantics, position)

2. **Feed-Forward Network (FFN)**
   - 768 → 3,072 → 768 (expand, apply GELU activation, compress)
   - Where the model stores learned "knowledge"

3. **Layer Norm + Residual Connections** after each sub-block
   - Prevents vanishing gradients across 12 layers

**Total: ~110 million parameters** (51.5% in FFN, 25.7% in Attention, 21.3% in Token Embeddings).

---

### Q9. What optimizer was used to train this model?

**AdamW** (Adam with decoupled weight decay) — the standard for all modern Transformers.

| Phase | Learning Rate | Schedule |
|---|---|---|
| Pre-training (MPNet) | 1e-4 | Warmup + decay |
| Fine-tuning (SBERT) | 2e-5 | 10% warmup + linear decay |

**Why AdamW over SGD/Adam?**
- **SGD**: No adaptive learning rates → slow for Transformers
- **Adam**: Weight decay coupled with gradient updates → inconsistent regularization
- **AdamW**: Decouples weight decay → proper L2 regularization

---

### Q10. What loss functions were used during SBERT fine-tuning?

Three loss functions, depending on the training dataset:

| Loss | Used For | Formula |
|---|---|---|
| **Softmax Loss** | NLI classification (entailment/neutral/contradiction) | Cross-Entropy over 3 classes |
| **Cosine Similarity Loss** | STS regression (similarity scores 0-5) | MSE(cosine_sim(u,v), gold_label) |
| **Multiple Negatives Ranking Loss** | Retrieval (query-passage pairs) | In-batch contrastive learning |

---

## Section 2: Scoring System

### Q11. What are the different types of scores in your project?

There are **three independent scoring systems**:

| Score | Source File | What It Measures |
|---|---|---|
| **Section Scores** (per-section) | `embeddings.py` | Cosine similarity between JD section text and resume section text embeddings |
| **Overall Score** | `embeddings.py` | Weighted average of section scores |
| **Skill Coverage %** | `skill_gap.py` | Percentage of JD skills found in the resume (matched ÷ total × 100) |

> **Important:** 100% skill coverage ≠ 100% skills section score. Skill coverage is binary (found/not found). Section score is semantic similarity of the entire text blocks.

---

### Q12. How is the overall score calculated?

**Step 1 — Per-section similarity:**

For each JD section, compare against matched resume sections using cosine similarity of SBERT embeddings.

**Step 2 — Calibrate raw scores:**

SBERT cosine similarity has a natural range of ~10-75%. Raw scores are mapped to a human-friendly 0-100% scale:

```
calibrated = (raw_score - 10) / (75 - 10) × 100, clamped to [0, 100]
```

| Raw Score | After Calibration | Meaning |
|---|---|---|
| 10% | 0% | Noise — unrelated |
| 42% | 49% | Moderate match |
| 55% | 69% | Good match |
| 70% | 92% | Excellent match |

**Step 3 — Weighted average:**

```
overall = (skills × 0.50) + (experience × 0.10) + (responsibilities × 0.25) + (education × 0.15)
```

---

### Q13. How are the section weights decided? Why these specific values?

```python
SECTION_WEIGHTS = {
    "skills":            0.50,  # Most important — does the candidate have the right tech stack?
    "experience":        0.10,  # Low — freshers won't have much, don't penalize
    "responsibilities":  0.25,  # Projects show what they can do
    "education":         0.15,  # Matters more for freshers than seniors
}
```

**Tuned for freshers/entry-level candidates:**
- Skills matter most — do they know the required technologies?
- Experience is weighted low (10%) because freshers naturally lack work experience
- Responsibilities (matched against projects) shows practical capability
- Education matters more for freshers than for experienced professionals

**Weight redistribution:** If a JD section is empty (not provided), its weight redistributes proportionally to remaining sections. E.g., if `education` is empty, its 0.15 gets split among skills, experience, and responsibilities.

---

### Q14. Why is score calibration needed?

SBERT cosine similarity has a **compressed range** — even near-identical texts rarely score above 70%, and completely unrelated texts still score ~10-20%.

Without calibration, a genuinely good match shows 55% — looks mediocre to humans. After calibration, it shows 69% — much more intuitive.

```python
RAW_FLOOR = 10.0     # Below this = noise
RAW_CEILING = 75.0   # Realistic max for strong matches

calibrated = clamp((raw - FLOOR) / (CEILING - FLOOR) × 100, 0, 100)
```

---

### Q15. What is cosine similarity and why use it over Euclidean distance?

```
cosine_similarity(A, B) = (A · B) / (|A| × |B|)
```

- Measures the **angle** between two vectors, not the distance
- Range: -1 (opposite) to 1 (identical); in practice 0 to 1 for us
- **Length-invariant** — a short skill phrase ("Docker") and a long resume line can still be similar even if vectors have different magnitudes

| Score Range | Meaning |
|---|---|
| 0.90+ | Nearly identical meaning |
| 0.60-0.90 | Strong semantic similarity |
| 0.40-0.60 | Moderate (related concepts) |
| 0.20-0.40 | Weak similarity |
| 0.00-0.20 | Unrelated |

---

### Q16. Which resume sections are compared against which JD sections?

| JD Section | Compared Against (Resume) | Why |
|---|---|---|
| `skills` | skills + projects + certifications | Certs validate skills; projects demonstrate tech used |
| `experience` | experience + publications + achievements | Papers and awards demonstrate professional experience |
| `education` | education + certifications | Certs are educational credentials |
| `responsibilities` | experience + projects | Duties align with what the candidate has done |

---

## Section 3: Skill Gap Analysis

### Q17. How does the skill gap analysis work?

A **three-pass system:**

**Pass 1 — Text Match (fast, no model calls):**
- Check if each JD skill appears literally in the resume's skills + projects sections
- Uses word-boundary regex for single words (`\breact\b` avoids matching "reactive")
- Version-tolerant: "html5" → tries "html" if exact match fails
- Matched → **95% confidence**

**Pass 2 — Semantic Embedding Match (for unmatched skills):**
- Split skills + projects sections into individual **lines**
- Batch-embed all lines + all unmatched skills
- For each skill, compare against each line — take **max** similarity
- If max ≥ 0.40 threshold → matched
- E.g., "react.js" ↔ "Technologies: React, Next.js, Express" → ~51% → matched

**Pass 3 — Cross-Match (contextual tagging):**
- For each missing skill, compare its embedding against all matched skills' embeddings
- If similarity > 60% → tag with `related_match`
- E.g., "express.js" is missing but "node.js" is matched → `related_match: "node.js"`
- Does NOT auto-promote — just adds context for the recruiter

---

### Q18. Why 0.40 as the semantic matching threshold?

Empirically tuned:

| Threshold | Effect |
|---|---|
| 0.50+ | Too strict — misses naming variants like `react.js` ↔ `react` (44.6%) |
| 0.45 | Strict — catches some variants but misses borderline cases |
| **0.40** | **Sweet spot** — catches naming variants + gives credit for related skills |
| 0.35 | Too lenient — may match unrelated skills |

**Evidence:**
- `react.js` ↔ `react` = 44.6% → ✅ matched at 0.40
- `Node.js` ↔ `Next.js` = 41.1% → ✅ semantic credit
- `debugging` = 22.3% → ❌ correctly missing

---

### Q19. What is the embedding dilution problem and how did you solve it?

**Problem:** When you embed 20+ skills into ONE vector (mean pooling averages them all), each skill's signal gets diluted. Comparing "react.js" against this averaged vector gave only ~29% — well below threshold.

**Solution — Line-by-line comparison:**
Instead of embedding the whole section, split into individual lines and compare against each separately.

| Approach | "react.js" Score | Result |
|---|---|---|
| Whole section (20+ skills in one embedding) | 29% | ❌ Missing |
| Line-by-line ("Technologies: React, Next.js, Express") | 51% | ✅ Matched |

Lines are a universal format — comma lists, bullet points, pipes, category+list all split cleanly by newlines.

---

### Q20. What is the difference between 95% confidence and 41% confidence?

| Confidence | Source | Meaning |
|---|---|---|
| **95%** | Pass 1 (text match) | Exact word found in resume text — "react" literally appears |
| **40-60%** | Pass 2 (semantic match) | Semantically similar — "react.js" found via embedding similarity to "React" |
| **<40%** | Below threshold | Not found — marked as missing |

The confidence score clearly differentiates "exact match" from "related match."

---

## Section 4: PDF Processing & Section Detection

### Q21. How does section detection work from a PDF?

1. **Extract characters** with font metadata (size, fontname, position) using `pdfplumber`
2. **Find body font size** = most common font size in the document
3. **Identify headings** = lines with larger font OR bold font name
4. **Classify headings** using a dictionary of 50+ known variations → canonical names (skills, experience, etc.)
5. **Split text** between consecutive section headings

**Fallback:** If no headings detected → returns `{"full_text": entire_resume}` and V1-style comparison is used.

---

### Q22. How do you handle different heading styles across resumes?

A dictionary maps 50+ common variations to 8 canonical section names:

```python
"skills" ← ["skills", "technical skills", "tech stack", "core competencies", "technologies", ...]
"experience" ← ["experience", "work experience", "professional experience", "internship", ...]
```

Matching uses two passes:
1. **Exact match** — heading text is in dictionary
2. **Substring match** — any variation is a substring of the heading text (handles "Technical Skills & Tools")

Unrecognized headings → classified as `"other"` and **skipped** (prevents sub-headings like job titles from splitting sections).

---

### Q23. How do you handle word spacing in PDFs (especially LaTeX)?

Some PDF fonts (LaTeX small caps like `CMCSC10`) don't include space characters in the character stream. The `_build_line_text()` function detects word boundaries from actual character positions:

```
If gap between consecutive chars > 30% of character width → INSERT SPACE
```

This works across all font types — standard, LaTeX, designed templates.

---

## Section 5: Architecture & Design Decisions

### Q24. Why not use TF-IDF or Word2Vec instead of SBERT?

| Approach | Problem |
|---|---|
| **TF-IDF** | Bag-of-words — no semantic understanding. "JavaScript" and "JS" = 0% similarity |
| **Word2Vec** | Single-word embeddings only. Must average for sentences — loses context |
| **SBERT** ✅ | Full contextual sentence embeddings. Understands synonyms, related concepts, and context |

---

### Q25. Why not use OpenAI's embedding API?

| Factor | OpenAI API | Our Local Model |
|---|---|---|
| **Cost** | Charges per token | Free — runs locally |
| **Privacy** | Resume data sent to external servers | Stays on your machine |
| **Latency** | Network round-trip needed | ~20-50ms local |
| **Offline** | Needs internet | Works offline |

---

### Q26. Why FastAPI for the backend?

- **Async support** — handles file uploads efficiently
- **Automatic validation** — form field validation with clear error messages
- **Built-in docs** — Swagger UI at `/docs` for testing
- **Python ecosystem** — direct access to sentence-transformers, scikit-learn, pdfplumber

---

### Q27. Why pdfplumber and not PyPDF2 or other PDF libraries?

`pdfplumber` provides **character-level metadata** (font size, font name, position) — essential for heading detection. PyPDF2 only extracts raw text without font information, making section detection impossible.

---

### Q28. What is the model download size? Does it need GPU?

- **Model size:** ~438 MB (downloaded once, cached locally at `~/.cache/torch/sentence_transformers/`)
- **Parameters:** 110 million
- **GPU:** Not required. Runs on CPU. ~20-50ms per sentence encoding — perfectly fine for single-resume analysis.
- GPU would only help for batch processing thousands of resumes simultaneously.

---

### Q29. Can the model understand domain-specific terms like "MERN stack"?

Yes — `all-mpnet-base-v2` was trained on **1 billion+ sentences** from diverse sources including tech forums, Stack Overflow, and Q&A datasets. It understands that "MERN" relates to MongoDB, Express, React, Node.js.

---

### Q30. What happens if the model encounters a skill it's never seen?

The model uses **WordPiece tokenization** — unknown words are split into subword tokens:

```
"LangChain" → ["lang", "##chain"]
```

It still gets a meaningful embedding based on subword meanings, even if "LangChain" wasn't in the training data.

---

## Section 6: V1 vs V2 Comparison

### Q31. What changed from V1 to V2?

| Feature | V1 | V2 |
|---|---|---|
| **Resume input** | Full text blob | Labeled sections via font detection |
| **JD input** | Single text field | 4 structured fields (skills, experience, education, responsibilities) |
| **Comparison** | Full resume chunks vs full JD chunks | Section-wise (skills↔skills, edu↔edu) |
| **Skill matching** | Semantic only (broken — dilution) | Two-pass: text match + semantic |
| **Scoring** | Single similarity % | Per-section scores + weighted overall |
| **API** | `/analyze` only | `/analyze` + `/analyze-batch` (up to 5 resumes, ranked) |

---

## Section 7: Performance & Optimizations

### Q32. What performance optimizations were implemented?

| # | Optimization | File | Impact |
|---|---|---|---|
| 1 | **Single PDF open** — extract text + chars in one pass | `extraction.py` | ~30-40% extraction speedup |
| 2 | **Batch encoding** — single `model.encode(list)` instead of N calls | `skill_gap.py` | ~50-70% Pass 2 speedup |
| 3 | **Embedding cache** — avoid re-embedding same resume section | `embeddings.py` | Eliminates 2-4 redundant model calls |
| 5 | **Pre-compiled regex** — patterns compiled at module level | `extraction.py` | ~5-10ms saved per call |

---

### Q33. How does the embedding cache work?

In `compute_section_similarity()`, the same resume section text may be used in multiple comparisons (e.g., "projects" used for JD skills AND responsibilities). The cache stores embeddings keyed by text content — if the same text appears again, it returns the cached embedding instead of re-computing.

---

## Section 8: Limitations & Edge Cases

### Q34. What are the limitations of this system?

1. **Not a knowledge graph** — SBERT measures text similarity, not logical relationships. "Machine Learning" ↔ "Deep Learning" scores only ~38% even though DL is a subset of ML.
2. **PDF format dependent** — works with standard resume templates. Scanned image PDFs or two-column Canva layouts may not parse correctly.
3. **Cross-match is contextual, not promotional** — related matches are tagged but stay in `missing_skills`. The recruiter decides.
4. **Token limit** — texts over 290 words are chunked, which can lose cross-sentence context.

---

### Q35. How do you handle edge cases?

| Edge Case | How It's Handled |
|---|---|
| No headings detected in PDF | Fallback: `{"full_text": entire_resume}` — V1-style comparison |
| Unrecognized heading | Classified as "other" — skipped during section splitting |
| Missing resume section | Score = 0 for that section; weight redistributed |
| Empty JD field | Its weight redistributed to remaining sections |
| Scanned/image PDF | `ValueError` raised: "please upload a text-based PDF" |
| Bad PDF in batch | Error entry returned; doesn't crash the batch |
| Duplicate section headings | Content concatenated |

---

### Q36. How does batch processing work?

The `/analyze-batch` endpoint:
1. Accepts 1-5 resume PDFs + same 4 JD fields
2. Runs the full V2 pipeline on each resume independently
3. Sorts results by `overall_score` (highest first)
4. Assigns rank numbers (1, 2, 3...)
5. If one resume fails → error entry returned, others continue

---

## Section 9: Libraries & Dependencies

### Q37. What libraries does the project use and why?

| Library | Purpose |
|---|---|
| `sentence-transformers` | Loads and runs the SBERT model locally |
| `torch` (PyTorch) | Backend for sentence-transformers — tensor operations |
| `scikit-learn` | `cosine_similarity()` function for comparing embeddings |
| `pdfplumber` | PDF text extraction with character-level font metadata |
| `numpy` | Numerical operations on embedding vectors |
| `fastapi` | Web framework for the REST API |
| `uvicorn` | ASGI server to run FastAPI |
| `python-multipart` | Required for handling file uploads in FastAPI |

---

## Section 10: Deep Technical Questions

### Q38. What is self-attention and how does it work?

For each token, three vectors are computed:
- **Q (Query)**: "What am I looking for?"
- **K (Key)**: "What do I contain?"
- **V (Value)**: "What information do I carry?"

```
Attention(Q, K, V) = softmax(Q × Kᵀ / √dₖ) × V
```

- `Q × Kᵀ` = dot product → attention scores
- `√dₖ` = scaling factor (√64 = 8) to prevent vanishing gradients
- `softmax(...)` = normalize to probability distribution
- `× V` = weighted sum of values

**Multi-Head (12 heads):** Each head focuses on different relationships (syntax, semantics, position). Outputs are concatenated back to 768 dims.

---

### Q39. Why Mean Pooling over CLS token?

| Strategy | Description | Used? |
|---|---|---|
| CLS Token | Use only the [CLS] vector | ❌ Trained for next-sentence prediction, not similarity |
| **Mean Pooling** | Average all token vectors | ✅ Distributes information from ALL tokens |
| Max Pooling | Element-wise max | ❌ Loses information |

The SBERT paper demonstrated empirically that Mean Pooling produces better sentence embeddings for similarity tasks.

---

### Q40. What is transfer learning and how does it apply here?

Our model uses **two levels of transfer learning:**

1. **Pre-training** (MPNet) — trained on BookCorpus + Wikipedia to learn language understanding
2. **Fine-tuning** (SBERT) — the pre-trained model is further trained on 1B+ sentence pairs using Siamese networks for sentence similarity

We use the final fine-tuned model **as-is** (no further training) — we transfer its learned knowledge to our resume analysis task.

---

### Q41. What is the Siamese network architecture used in SBERT?

```
Sentence A                    Sentence B
    │                              │
    ▼                              ▼
┌──────────────┐           ┌──────────────┐
│ MPNet Encoder │           │ MPNet Encoder │
│ (SAME weights)│           │ (SAME weights)│
└──────┬───────┘           └──────┬───────┘
       │                          │
   Mean Pool                  Mean Pool
       │                          │
   Vector u                  Vector v
       │                          │
       └──────────┬───────────────┘
                  │
             Loss Function
```

The **same model** (shared weights) processes both sentences independently. During training, the loss function forces similar sentences to have close vectors and dissimilar sentences to have distant vectors.

---

### Q42. How does your system differ from a traditional ATS (Applicant Tracking System)?

| Feature | Traditional ATS | Our System |
|---|---|---|
| Matching | Exact keyword counting | SBERT semantic similarity |
| "react.js" vs "react" | ❌ Different strings | ✅ Semantic match |
| "html5" vs "html" | ❌ Miss | ✅ Version-tolerant |
| Section awareness | ❌ One blob | ✅ Section-wise comparison |
| Related skills | ❌ No concept | ✅ Cross-match tagging |
| Fresher fairness | ❌ Penalizes low experience | ✅ Experience weight = 10% |
| Score readability | ❌ Raw keyword count | ✅ Calibrated 0-100% |

---

### Q43. Why do you use word-boundary regex in Pass 1?

To avoid false positives:
- `\breact\b` matches "React" but NOT "reactive" or "reactor"
- Simple substring (`"react" in text`) would match "reactive programming" — incorrect

For multi-word phrases, substring matching is safe since phrases like "restful apis" are unlikely to appear as part of a larger word.

---

### Q44. What is GELU activation and why is it used?

```
GELU(x) = x × Φ(x)    where Φ is the standard normal CDF
```

Unlike ReLU which hard-clips at zero, GELU allows small negative values through:
- `ReLU(-1) = 0` (hard cutoff)
- `GELU(-1) ≈ -0.159` (smooth curve)

This helps with gradient flow during training — standard activation for all modern Transformers (BERT, GPT, MPNet).

---

### Q45. Can your system handle resumes in languages other than English?

The `all-mpnet-base-v2` model is **English-only**. For multilingual support, you would need `paraphrase-multilingual-mpnet-base-v2` (supports 50+ languages, same 768 dims). This would be a simple model swap in `embeddings.py`.

---

## Quick Reference Card

| Aspect | Value |
|---|---|
| Model | `all-mpnet-base-v2` |
| Architecture | Transformer (MPNet base) |
| Parameters | 110 million |
| Embedding Dims | 768 |
| Max Tokens | 384 (~290 words) |
| Tokenizer | WordPiece (30,522 vocab) |
| Encoder Layers | 12 |
| Attention Heads | 12 per layer (64 dims each) |
| FFN Inner Dim | 3,072 (4× expansion) |
| Activation | GELU |
| Pooling | Mean Pooling |
| Optimizer | AdamW |
| Model Size | ~438 MB |
| Inference Speed | ~20-50ms per sentence (CPU) |
| Similarity Metric | Cosine Similarity |
| Calibration Range | Raw 10-75% → 0-100% |
| Skill Match Threshold | 0.40 (40%) |
| Cross-Match Threshold | 0.60 (60%) |
| Section Weights | skills=0.50, exp=0.10, resp=0.25, edu=0.15 |

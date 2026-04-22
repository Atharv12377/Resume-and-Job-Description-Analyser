# SBERT & Model Concepts — Frequently Asked Questions

---

## 1. What is SBERT?

**SBERT (Sentence-BERT)** is not a single model — it's a **framework/technique** for turning BERT-like models into sentence-level embedding generators.

**The problem with vanilla BERT:**
- BERT was designed for **token-level** tasks (fill-in-the-blank, question answering)
- To compare two sentences with BERT, you'd need to feed BOTH sentences together through the model and get a score → **very slow** for comparing 10,000 sentence pairs
- Time complexity: O(n²) — comparing 10,000 sentences = 10,000 × 10,000 = 100 million forward passes

**What SBERT does:**
- Takes a pre-trained BERT-like model and **fine-tunes** it using **Siamese/Triplet networks** on sentence similarity datasets (like NLI — Natural Language Inference)
- After fine-tuning, you can pass ONE sentence through the model → get ONE fixed-size vector (embedding)
- Comparing two sentences = two independent forward passes + one cosine similarity (a dot product) → **blazing fast**
- Time complexity: O(n) — embed 10,000 sentences once, then compare with simple math

```
BERT approach:
  "React.js" + "React" → [BERT together] → similarity score
  (must do this for EVERY pair — slow!)

SBERT approach:
  "React.js" → [SBERT] → vector [0.12, -0.34, 0.56, ...]  (do once)
  "React"    → [SBERT] → vector [0.11, -0.33, 0.55, ...]  (do once)
  cosine_similarity(vec1, vec2) → 0.95  (instant math)
```

---

## 2. What is `all-mpnet-base-v2`?

`all-mpnet-base-v2` is a **specific pre-trained model** within the SBERT framework.

Think of it like this:

| Concept | Analogy |
|---|---|
| **SBERT** | The training technique (like "transfer learning") |
| **sentence-transformers** | The Python library that implements SBERT |
| **all-mpnet-base-v2** | A specific model trained using the SBERT technique |

### Breaking down the name:

| Part | Meaning |
|---|---|
| `all` | Trained on **all** available sentence similarity datasets (1 billion+ sentence pairs — NLI, paraphrases, Q&A, web search, forums, etc.) |
| `mpnet` | The **base architecture** — Microsoft's MPNet (Masked and Permuted Pre-training), an improvement over BERT |
| `base` | Model size — **110 million parameters** (vs `large` which would be 340M) |
| `v2` | Second version with improved training |

### So is it "SBERT" or "all-mpnet-base-v2"?

**Both.** It's like saying "Is it a car or a Toyota Camry?"

- **SBERT** = the type/category (sentence embedding model)
- **all-mpnet-base-v2** = the specific model (which one exactly)

When we say "we use SBERT" we mean the framework. When we say "we use all-mpnet-base-v2" we mean the exact model. Both are correct — one is general, one is specific.

---

## 3. Why MPNet instead of BERT?

MPNet (the base architecture of our model) improves on BERT in two ways:

| Feature | BERT | MPNet |
|---|---|---|
| **Pre-training** | Masked Language Modeling (MLM) only | MLM + Permuted Language Modeling (PLM) |
| **Token dependency** | [MASK] tokens are independent of each other | Considers dependencies between predicted tokens |
| **Result** | Good contextual understanding | **Better** contextual understanding |

In simpler terms: MPNet sees more context during training → produces better embeddings for semantic similarity tasks.

---

## 4. Why 768 dimensions and not 384?

### The two main options:

| Model | Dimensions | Parameters | Speed | Quality |
|---|---|---|---|---|
| `all-MiniLM-L6-v2` | **384** | 22M | ~5x faster | Good |
| `all-mpnet-base-v2` | **768** | 110M | Baseline | **Best** |

### What does "dimensions" mean?

Each sentence gets converted into a vector of N numbers. More dimensions = more information captured = better semantic representation.

```
384-dim: "React.js" → [0.12, -0.34, ..., 0.08]  (384 numbers)
768-dim: "React.js" → [0.12, -0.34, ..., 0.05, 0.19, ..., 0.08]  (768 numbers)
```

### Why we chose 768 (all-mpnet-base-v2):

1. **Accuracy matters more than speed for us**
   - We're processing ONE resume at a time, not millions
   - The difference is ~200ms vs ~40ms per encoding — both feel instant to the user
   - But the quality difference matters: `all-mpnet-base-v2` consistently ranks #1 on the [SBERT leaderboard](https://www.sbert.net/docs/pretrained_models.html) for semantic similarity

2. **Our use case needs fine-grained distinction**
   - We compare short skill phrases ("react.js") against short resume lines ("Technologies: React, Next.js, Express")
   - 768 dimensions capture subtle semantic differences better than 384
   - Example: `"react.js"` vs `"react"` (same thing) vs `"reactive programming"` (different thing) — 768 dims separates these more cleanly

3. **Memory is not a concern**
   - The model is ~420MB downloaded — loads once at startup
   - 384-dim model is ~80MB — saves space but we're running on a server, not a phone

### When WOULD you pick 384-dim?

- Real-time search across millions of documents
- Mobile/edge deployment where memory matters
- When you need sub-10ms latency per query

None of these apply to our single-resume analysis tool.

---

## 5. How does the embedding actually work?

```
Input: "React.js, Node.js, Express, MongoDB"
         ↓
   Tokenization (WordPiece)
   ["react", ".", "js", ",", "node", ".", "js", ...]
         ↓
   12 Transformer Layers (MPNet architecture)
   Each token gets a 768-dim contextual representation
         ↓
   Mean Pooling
   Average ALL token vectors → ONE 768-dim sentence vector
         ↓
Output: [0.0234, -0.1562, 0.0891, ..., 0.0445]  (768 numbers)
```

**Mean pooling** is key — it averages all token representations to get a single fixed-size vector. This is why a long sentence with 20 skills produces a "diluted" embedding — each skill's signal gets averaged with 19 others.

---

## 6. What is cosine similarity?

After embedding two texts into vectors, we compare them using **cosine similarity**:

```
cosine_similarity = (A · B) / (|A| × |B|)
```

- Measures the **angle** between two vectors, not the distance
- Range: -1 (opposite) to 1 (identical), but in practice all our scores are 0 to 1
- **Why cosine over Euclidean distance?** Cosine is **length-invariant** — a short skill phrase and a long resume line can still be semantically similar even if their vectors have different magnitudes

| Score | Meaning |
|---|---|
| 0.90+ | Nearly identical meaning |
| 0.60-0.90 | Strong semantic similarity |
| 0.40-0.60 | Moderate similarity (related concepts) |
| 0.20-0.40 | Weak similarity |
| 0.00-0.20 | Unrelated |

---

## 7. Probable Viva Questions & Answers

### Q: "Why not use TF-IDF or Word2Vec instead of SBERT?"

**TF-IDF** is bag-of-words — it has **no semantic understanding**. `"JavaScript"` and `"JS"` would be completely different tokens with 0% similarity. It also can't understand that "built REST APIs" is related to "API development experience".

**Word2Vec** gives single-word embeddings, not sentence embeddings. To compare a sentence, you'd average word vectors — which is exactly what SBERT does, but with **much better contextual understanding** because Transformers see the whole sentence at once.

### Q: "Why not use OpenAI's embeddings API?"

- **Cost** — OpenAI charges per token. Processing hundreds of resumes = real money
- **Privacy** — resume data is sensitive. Sending it to OpenAI's servers raises privacy concerns
- **Latency** — API calls add network latency. Our local model responds in ~50ms
- **Offline** — our system works without internet

### Q: "Can SBERT understand domain-specific terms like 'MERN stack'?"

Yes, because it was trained on **1 billion+ sentences** from diverse sources including tech forums, Stack Overflow, and Q&A datasets. It understands that "MERN" relates to MongoDB, Express, React, Node.js.

### Q: "What's the model size and can it run on CPU?"

- **Size:** ~420MB (downloaded once, cached locally)
- **Parameters:** 110 million
- **CPU:** Yes! We run it on CPU. Encoding a sentence takes ~20-50ms on CPU — perfectly fine for a single-resume analysis. GPU would help only for batch processing thousands of resumes simultaneously.

### Q: "What happens if the model encounters a skill it's never seen?"

The model uses **WordPiece tokenization** — any unknown word is split into subword tokens. For example, `"LangChain"` → `["lang", "chain"]`. It still gets a meaningful embedding based on the subword meanings, even if "LangChain" wasn't in the training data.

### Q: "Why 0.40 threshold specifically?"

Empirically tuned:
- At 0.40, naming variants like `react.js` ↔ `react` (44.6%) get matched ✅
- Related skills like `Node.js` ↔ `Next.js` (41.1%) get semantic credit ✅
- Genuinely absent skills like `debugging` (22.3%) are correctly marked missing ✅
- The confidence score still differentiates: 95% = exact text match, 41% = semantic match

# Sentence-BERT (SBERT) — Complete Deep Dive

> **Scope:** Architecture, layers, optimizers, training objectives, and the full pipeline from raw text → fixed-size embedding vector. Written for the context of our **Resume & Job Description Analyser** project which uses the `all-mpnet-base-v2` model.

---

## 1. What Kind of Model is SBERT? (Not CNN, Not RNN)

**SBERT is a Transformer-based model.** It is **not** a CNN, not an RNN, and not an LSTM.

| Architecture | Used in SBERT? | Why / Why Not |
|---|---|---|
| **CNN** (Convolutional Neural Network) | ❌ No | CNNs use fixed-size kernels — great for images and local patterns, but struggle with long-range word dependencies. "The developer who built the **React** app" requires understanding that "React" relates to "developer" across many tokens. |
| **RNN / LSTM** (Recurrent Neural Network) | ❌ No | RNNs process words sequentially (left → right). They suffer from vanishing gradients in long sequences and can't be parallelized — slow to train. |
| **Transformer** | ✅ **Yes** | Transformers use **self-attention** to look at ALL words in a sentence simultaneously. Every word can attend to every other word regardless of distance. Fully parallelizable → fast training on GPUs. |

### The family tree:

```
Transformer (2017, "Attention Is All You Need")
  └── BERT (2018, Bidirectional Encoder)
        └── MPNet (2020, Masked & Permuted Pre-training)
              └── all-mpnet-base-v2 (our model, fine-tuned with SBERT technique)
```

**SBERT itself is not a new architecture** — it's a **fine-tuning strategy** applied on top of an existing Transformer encoder (in our case, MPNet). The "Sentence" part means it was fine-tuned specifically to produce meaningful **sentence-level** embeddings.

---

## 2. Full Architecture — Layer by Layer

Our model (`all-mpnet-base-v2`) has **110 million parameters** organized into the following layers:

### 2.1 Input Layer: Tokenization (WordPiece)

**Before** anything enters the neural network, raw text is converted to token IDs.

```
Input:  "React.js and Node.js experience"

Step 1 — WordPiece Tokenization:
  ["[CLS]", "react", ".", "js", "and", "node", ".", "js", "experience", "[SEP]"]

Step 2 — Token ID Lookup (from vocabulary of ~30,522 tokens):
  [101, 10509, 1012, 17608, 1998, 13045, 1012, 17608, 3325, 102]

Step 3 — Three embedding lookups (all learnable parameters):
```

| Embedding Type | What It Encodes | Dimensions | Total Parameters |
|---|---|---|---|
| **Token Embeddings** | Meaning of each subword | vocab_size × 768 = 30,522 × 768 | ~23.4M params |
| **Position Embeddings** | Where the token is in the sequence | max_len × 768 = 514 × 768 | ~395K params |
| **Token Type Embeddings** | Which segment (sentence A vs B) | 2 × 768 | ~1.5K params |

```
Final Input = Token_Embedding + Position_Embedding + TokenType_Embedding
Shape: (sequence_length, 768)
```

> **Key insight:** At this stage, "React" in "React.js framework" and "React" in "React to danger" have the **same** token embedding. It's the Transformer layers below that make them different based on context.

---

### 2.2 The Transformer Encoder Stack (12 Layers)

This is the core of the model — **12 identical Transformer encoder layers** stacked on top of each other. Each layer has **~7.1M parameters** and consists of two sub-blocks:

```
┌─────────────────────────────────────────────────┐
│            Transformer Encoder Layer             │
│                                                  │
│  ┌───────────────────────────────────────────┐   │
│  │  Multi-Head Self-Attention (12 heads)     │   │
│  │    → Each token attends to ALL other      │   │
│  │      tokens to build contextual meaning   │   │
│  └─────────────────┬─────────────────────────┘   │
│                    │                              │
│          Add & Layer Norm (residual connection)   │
│                    │                              │
│  ┌─────────────────▼─────────────────────────┐   │
│  │  Feed-Forward Network (MLP)               │   │
│  │    768 → 3072 → 768                       │   │
│  │    (expand, apply GELU, compress back)    │   │
│  └─────────────────┬─────────────────────────┘   │
│                    │                              │
│          Add & Layer Norm (residual connection)   │
│                    │                              │
└────────────────────▼────────────────────────────┘
                     │
              (repeat × 12)
```

---

#### 2.2.1 Multi-Head Self-Attention (MHSA)

This is the **heart of the Transformer** — the mechanism that makes it understand context.

**Single Head Attention — Step by Step:**

For each token, three vectors are computed:

| Vector | Full Name | Purpose |
|---|---|---|
| **Q** (Query) | "What am I looking for?" | Represents the current token asking a question |
| **K** (Key) | "What do I contain?" | Represents each token's identity/label |
| **V** (Value) | "What information do I carry?" | The actual content to aggregate |

```
Attention(Q, K, V) = softmax(Q × Kᵀ / √dₖ) × V
```

Where:
- `Q × Kᵀ` = dot product of each query with all keys → attention scores
- `√dₖ` = scaling factor (√64 = 8) to prevent vanishingly small gradients from softmax
- `softmax(...)` = normalize scores to sum to 1 (probability distribution)
- `× V` = weighted sum of values based on attention scores

**Why "Multi-Head"?**

Instead of ONE attention mechanism with 768 dimensions, MPNet uses **12 parallel heads**, each operating on 64 dimensions (768 / 12 = 64).

| Parameter | Shape | Per Head | Total (12 heads) |
|---|---|---|---|
| Wq (Query weights) | 768 × 64 | 49,152 | 589,824 |
| Wk (Key weights) | 768 × 64 | 49,152 | 589,824 |
| Wv (Value weights) | 768 × 64 | 49,152 | 589,824 |
| Wo (Output projection) | 768 × 768 | — | 589,824 |
| **Total Attention params** | | | **~2.36M** |

Each head can learn to focus on different relationships:
- **Head 1** might learn syntactic relationships (subject-verb)
- **Head 5** might learn semantic similarity (synonyms)
- **Head 9** might learn positional patterns (adjacent words tend to be related)

**Concrete Example:**

```
Input: "3 years React experience"

Head 3 (hypothetical "skill-finder" head):
  "experience" attends strongly to "React" (0.6) and "3 years" (0.3)
  → The representation for "experience" now ENCODES that it's about React and 3 years

Head 7 (hypothetical "quantity" head):
  "years" attends strongly to "3" (0.8)
  → The representation for "years" now knows it's specifically 3 years
```

After all 12 heads compute their attention outputs (each 64-dim), they are **concatenated** back into a 768-dim vector and passed through the output projection matrix `Wo`.

---

#### 2.2.2 Feed-Forward Network (FFN / MLP)

After attention, each token's representation passes through a two-layer MLP **independently**:

```
FFN(x) = GELU(x × W₁ + b₁) × W₂ + b₂
```

| Layer | Shape | Parameters |
|---|---|---|
| W₁ (expand) | 768 × 3,072 | ~2.36M |
| b₁ | 3,072 | 3,072 |
| W₂ (compress) | 3,072 × 768 | ~2.36M |
| b₂ | 768 | 768 |
| **Total FFN params** | | **~4.72M** |

**Why expand to 3,072 then compress back?**

The expansion to 4× size (768 → 3,072) gives the network more capacity to learn complex transformations. Think of it as the network "thinking in a larger space" before compressing the insight back into the 768-dim representation. This is a standard design choice from the original Transformer paper.

**GELU Activation:**

```
GELU(x) = x × Φ(x)    where Φ is the standard normal CDF
```

GELU (Gaussian Error Linear Unit) is a smooth approximation of ReLU. Unlike ReLU which hard-clips at zero, GELU allows small negative values through, which helps with gradient flow during training.

```
Comparison:
 ReLU(x)  = max(0, x)           → hard cutoff at 0
 GELU(x)  = x × Φ(x)           → smooth curve near 0
 GELU(-1) ≈ -0.159  (not zero!)
 ReLU(-1) = 0
```

---

#### 2.2.3 Layer Normalization & Residual Connections

After **both** the attention block and the FFN block, two operations are applied:

1. **Residual Connection** (Skip Connection):
   ```
   output = sublayer(x) + x
   ```
   This lets gradients flow directly through the network, preventing the vanishing gradient problem in 12 stacked layers. Without residual connections, training deep Transformers is essentially impossible.

2. **Layer Normalization:**
   ```
   LayerNorm(x) = γ × (x - μ) / √(σ² + ε) + β
   ```
   - μ, σ² = mean and variance computed **per token** across the 768 dimensions
   - γ, β = learnable scale and shift parameters (768 each)
   - ε = small constant (1e-5) to prevent division by zero

   Layer Norm stabilizes training by normalizing activations, ensuring each layer receives inputs in a consistent range.

---

### 2.3 Pooling Layer — From Token Vectors to Sentence Vector

After 12 Transformer layers, we have contextual vectors for **every token**:

```
Transformer output shape: (sequence_length, 768)

Example for "React.js and Node.js experience":
  [CLS]       → [0.12, -0.34, 0.56, ..., 0.08]  (768 dims)
  react       → [0.45, -0.12, 0.33, ..., 0.15]
  .           → [0.01, -0.02, 0.01, ..., 0.00]
  js          → [0.38, -0.15, 0.29, ..., 0.11]
  and         → [0.05, -0.04, 0.02, ..., 0.01]
  node        → [0.41, -0.18, 0.35, ..., 0.22]
  .           → [0.01, -0.02, 0.01, ..., 0.00]
  js          → [0.39, -0.16, 0.31, ..., 0.13]
  experience  → [0.28, -0.22, 0.44, ..., 0.19]
  [SEP]       → [0.02, -0.01, 0.03, ..., 0.01]
```

We need **one** vector for the whole sentence. **SBERT uses Mean Pooling:**

```
sentence_vector = mean(all token vectors, excluding padding)
                = (vec_CLS + vec_react + vec_dot + ... + vec_SEP) / 10
```

| Pooling Strategy | Formula | Used in SBERT? |
|---|---|---|
| **CLS Token** | Use only the [CLS] vector | ❌ Vanilla BERT does this, but it's suboptimal for sentence similarity |
| **Mean Pooling** | Average all token vectors | ✅ **Default in all-mpnet-base-v2** — empirically best for similarity tasks |
| **Max Pooling** | Element-wise max across tokens | ❌ Sometimes used but loses information |

> **Why Mean > CLS?** The [CLS] token in vanilla BERT was trained for next-sentence prediction, not sentence similarity. Mean pooling distributes information from ALL tokens, giving a more representative sentence embedding. The SBERT paper demonstrated this empirically.

---

## 3. Complete End-to-End Pipeline

Here's the **full journey** from raw text to embedding vector:

```
"Built REST APIs using Node.js and Express"
                    │
                    ▼
    ┌──────────────────────────────┐
    │  1. TOKENIZATION (WordPiece) │
    │  Split into subword tokens   │
    │  Map to vocabulary IDs       │
    └──────────────┬───────────────┘
                   │
    Tokens: [CLS] built rest api ##s using node . js and express [SEP]
    IDs:    [101, 2328, 4717, 17928, 2015, 2478, 13045, 1012, ...]
                   │
                   ▼
    ┌──────────────────────────────┐
    │  2. EMBEDDING LOOKUP         │
    │  Token + Position + Type     │
    │  → shape (12, 768)          │
    └──────────────┬───────────────┘
                   │
                   ▼
    ┌──────────────────────────────┐
    │  3. TRANSFORMER ENCODER × 12 │
    │  Self-Attention + FFN        │
    │  → contextual vectors        │
    │  → shape (12, 768)          │
    └──────────────┬───────────────┘
                   │
                   ▼
    ┌──────────────────────────────┐
    │  4. MEAN POOLING             │
    │  Average all token vectors   │
    │  → shape (768,)             │
    └──────────────┬───────────────┘
                   │
                   ▼
    Output: [0.0234, -0.1562, 0.0891, ..., 0.0445]
            ← one 768-dimensional vector →
```

---

## 4. Training — How SBERT Learns

SBERT training happens in **two phases**: pre-training (the base model) and fine-tuning (the SBERT part).

### 4.1 Phase 1: Pre-Training (MPNet Base)

The MPNet base model was pre-trained on a massive text corpus using two objectives:

| Objective | What It Does |
|---|---|
| **Masked Language Modeling (MLM)** | Randomly mask 15% of tokens → model predicts them. Learns word meaning from context. |
| **Permuted Language Modeling (PLM)** | Predict tokens in a random order → model learns dependencies between masked tokens (BERT's MLM treats masked tokens as independent). |

**Training data:** BookCorpus (800M words) + English Wikipedia (2,500M words)

**Optimizer:** **AdamW** (Adam with decoupled weight decay)

```
AdamW update rule:
  m_t = β₁ × m_{t-1} + (1 - β₁) × g_t           (first moment / momentum)
  v_t = β₂ × v_{t-1} + (1 - β₂) × g_t²           (second moment / adaptive LR)
  θ_t = θ_{t-1} - lr × (m̂_t / (√v̂_t + ε) + λ × θ_{t-1})

Where:
  β₁ = 0.9    (momentum decay)
  β₂ = 0.999  (adaptive learning rate decay)
  ε = 1e-8    (numerical stability)
  λ = 0.01    (weight decay — L2 regularization, applied SEPARATELY from Adam)
  lr = 1e-4   (learning rate, with linear warmup + decay schedule)
```

**Why AdamW over SGD/Adam?**

| Optimizer | Issue |
|---|---|
| **SGD** | No adaptive learning rates → same LR for all parameters → slow convergence for Transformers |
| **Adam** | Weight decay is coupled with the adaptive step → regularization is inconsistent |
| **AdamW** ✅ | Decouples weight decay from gradient updates → proper L2 regularization → **standard for all modern Transformers** |

---

### 4.2 Phase 2: SBERT Fine-Tuning (Siamese Network)

This is the **key SBERT innovation** — fine-tuning the pre-trained model to produce good sentence embeddings using a **Siamese architecture**:

```
         Sentence A                    Sentence B
             │                              │
             ▼                              ▼
    ┌─────────────────┐           ┌─────────────────┐
    │  MPNet Encoder   │           │  MPNet Encoder   │
    │  (shared weights)│           │  (shared weights)│
    └────────┬────────┘           └────────┬────────┘
             │                              │
         Mean Pool                      Mean Pool
             │                              │
         Vector u                       Vector v
             │                              │
             └──────────┬──────────────────┘
                        │
                   Loss Function
```

**"Siamese" = the SAME model (same weights) processes both sentences independently.**

#### Training Datasets for `all-mpnet-base-v2`:

The `all-` prefix means it was trained on **all** available sentence pair datasets:

| Dataset | Size | Task |
|---|---|---|
| SNLI (Stanford NLI) | 570K pairs | Entailment / Contradiction / Neutral |
| MultiNLI | 433K pairs | Multi-genre NLI |
| MS MARCO | 500K+ pairs | Web search query ↔ passage matching |
| NQ (Natural Questions) | 100K+ pairs | Question ↔ answer matching |
| Community QA | Various | Forum question ↔ answer matching |
| Paraphrase datasets | Various | Sentence ↔ paraphrase matching |
| **Total** | **~1 Billion+ pairs** | Mixed |

#### Loss Functions Used:

**1. Softmax Loss (for NLI data — classification):**

Used when labels are categorical (entailment / neutral / contradiction):

```
Input: (u, v, |u-v|) concatenated → Dense layer → Softmax → 3 classes

Loss = -Σ yᵢ × log(ŷᵢ)    (Cross-Entropy Loss)
```

Where:
- u, v = sentence embeddings
- |u-v| = element-wise absolute difference (captures what's different between the sentences)
- The 3-way classifier forces the model to learn: similar sentences → close vectors, contradicting sentences → far vectors.

**2. Cosine Similarity Loss (for STS data — regression):**

Used when labels are continuous similarity scores (0.0 to 5.0):

```
Loss = MSE(cosine_similarity(u, v), gold_label)
```

**3. Multiple Negatives Ranking Loss (MNR — for retrieval data):**

Used for query-passage pairs where you only have positive examples:

```
Given a batch of (query, positive_passage) pairs:
  - The positive passage is the correct match
  - All OTHER passages in the batch serve as negatives
  - Loss = -log( exp(sim(q, p⁺)) / Σ exp(sim(q, pⱼ)) )
```

This is essentially **in-batch contrastive learning** — it makes the model push matching pairs close and non-matching pairs far apart in the embedding space.

---

### 4.3 Learning Rate Schedule

SBERT fine-tuning uses a **warmup + linear decay** schedule:

```
Learning Rate
     │
 2e-5│            ╱‾‾‾‾‾‾‾‾‾╲
     │           ╱             ╲
     │          ╱               ╲
     │         ╱                 ╲
     │        ╱                   ╲
     │       ╱                     ╲
 0   │──────╱                       ╲──────
     └──────────────────────────────────────
     0    10%                          100%
        warmup              linear decay
```

- **Warmup (first 10% of training):** LR linearly increases from 0 to 2e-5. This prevents large, destructive gradient updates early in training when the model hasn't yet adapted to the new task.
- **Linear Decay (remaining 90%):** LR linearly decreases back to 0. This allows finer-grained adjustments as training progresses.

---

## 5. Parameter Count Breakdown

| Component | Parameters | % of Total |
|---|---|---|
| Token Embeddings (30,522 × 768) | 23.4M | 21.3% |
| Position Embeddings (514 × 768) | 395K | 0.4% |
| Token Type Embeddings (2 × 768) | 1.5K | ~0% |
| 12 × Multi-Head Attention | 28.3M | 25.7% |
| 12 × Feed-Forward Network | 56.6M | 51.5% |
| 12 × Layer Norm (4 per block) | 37K | ~0% |
| Pooling Layer | 0 (no learnable params) | 0% |
| **Total** | **~110M** | **100%** |

> **Notable:** Over 50% of the model's parameters are in the Feed-Forward Networks, not in the attention mechanism. The FFN layers are where the model stores "knowledge" learned during pre-training.

---

## 6. How Words Become Embeddings — The Full Story

Let's trace exactly what happens when our project calls `model.encode("React.js")`:

### Step 1: WordPiece Tokenization

The tokenizer splits unknown words into known subword pieces from a 30,522-word vocabulary:

```
"React.js"  →  ["[CLS]", "react", ".", "js", "[SEP]"]
Token IDs:      [101,      10509, 1012, 17608, 102]
```

**WordPiece algorithm (simplified):**
1. Check if the whole word exists in vocabulary → "React.js" → No
2. Split into characters; try to merge the longest matching substrings:
   - "react" → exists in vocab ✅
   - "." → exists in vocab ✅
   - "js" → exists in vocab ✅

For completely novel words like "LangChain":
```
"LangChain" → ["lang", "##chain"]
```
The `##` prefix indicates a continuation token — it was part of a longer word.

### Step 2: Embedding Lookup (No Computation — Just Table Lookups)

Three lookup tables (all learned during pre-training):

```
token_embedding["react"]     = [0.12, -0.45, 0.33, ..., 0.08]  (768 dims)
position_embedding[pos=1]    = [0.01, -0.02, 0.01, ..., 0.003] (768 dims)
token_type_embedding[type=0] = [0.001, 0.000, -0.001, ..., 0.000] (768 dims)

input_vector = token_emb + position_emb + tokentype_emb
             = [0.131, -0.472, 0.340, ..., 0.083]  (768 dims)
```

### Step 3: 12 Transformer Layers (The Real Processing)

Each token's vector gets progressively refined through 12 layers of attention + FFN:

```
Layer 1:  "react" starts to notice "js" is nearby → its vector shifts to encode "js-related react"
Layer 4:  "react" now encodes "a JavaScript framework" meaning (not chemical reaction)
Layer 8:  The representation stabilizes — "react" fully encodes the JS library meaning
Layer 12: Final refined contextual representation
```

After Layer 12, "react" in "React.js framework" and "react" in "react to danger" have **completely different** 768-dim vectors, even though they started with the same token embedding.

### Step 4: Mean Pooling → Single Vector

```
sentence_embedding = mean([vec_CLS, vec_react, vec_dot, vec_js, vec_SEP])
                   = [0.0234, -0.1562, 0.0891, ..., 0.0445]  (768 dims)
```

This is the final output — a 768-dimensional vector that captures the semantic meaning of "React.js".

---

## 7. What Makes SBERT Special vs Other Approaches

| Approach | Architecture | Sentence Embedding? | Semantic Understanding? | Speed for 10K comparisons |
|---|---|---|---|---|
| **TF-IDF** | Bag-of-words (statistics, no NN) | ❌ Word frequencies | ❌ No ("JS" ≠ "JavaScript") | Fast (sparse matrix ops) |
| **Word2Vec** | Shallow 2-layer neural net | ⚠️ Average word vectors | ⚠️ Per-word only, no context | Fast |
| **ELMo** | Bi-LSTM (RNN-based) | ⚠️ Averaged contextualized | ✅ Yes, but sequential processing | Moderate |
| **BERT (vanilla)** | Transformer | ❌ Needs both sentences as input | ✅ Excellent | ❌ O(n²) — impossibly slow |
| **SBERT** ✅ | Transformer + Siamese fine-tuning | ✅ Fixed-size vector per sentence | ✅ Excellent | ✅ O(n) — encode once, compare with cosine |

---

## 8. How It Applies to Our Project

In our **Resume & Job Description Analyser**, `embeddings.py` uses SBERT as follows:

```python
model = SentenceTransformer("all-mpnet-base-v2")     # Load the model
embedding = model.encode("React.js", convert_to_numpy=True)  # Get 768-dim vector
```

**What happens under the hood of `.encode()`:**
1. Tokenize "React.js" → `[CLS] react . js [SEP]`
2. Look up token + position + type embeddings → shape (5, 768)
3. Pass through 12 Transformer layers → shape (5, 768) — now contextual
4. Mean pool → shape (768,) — one vector for the whole input
5. Return as numpy array

**We then compare embeddings using cosine similarity:**

```python
from sklearn.metrics.pairwise import cosine_similarity

sim = cosine_similarity([emb_resume], [emb_jd])  # → value between 0 and 1
```

This is what powers both our V1 (full-text comparison) and V2 (section-wise matching) scoring.

---

## 9. Summary Table

| Aspect | Detail |
|---|---|
| **Model Type** | Transformer (NOT CNN, NOT RNN) |
| **Base Architecture** | MPNet (improved BERT variant by Microsoft) |
| **Specific Model** | `all-mpnet-base-v2` |
| **Parameters** | ~110 million |
| **Embedding Dimensions** | 768 |
| **Max Input Tokens** | 384 (≈ 290 words) |
| **Tokenizer** | WordPiece (30,522 subword vocabulary) |
| **Encoder Layers** | 12 Transformer encoder blocks |
| **Attention Heads** | 12 per layer (64 dims each) |
| **FFN Inner Dimension** | 3,072 (4× expansion) |
| **Activation Function** | GELU |
| **Pooling Strategy** | Mean Pooling |
| **Pre-training Optimizer** | AdamW (lr=1e-4, β₁=0.9, β₂=0.999, weight_decay=0.01) |
| **Fine-tune Optimizer** | AdamW (lr=2e-5, warmup 10%, linear decay) |
| **Fine-tune Architecture** | Siamese network (shared weights) |
| **Loss Functions** | Softmax + Cosine Similarity + Multiple Negatives Ranking |
| **Training Data** | 1B+ sentence pairs (NLI, STS, MS MARCO, QA, etc.) |
| **Model Size on Disk** | ~438 MB |
| **Inference Speed (CPU)** | ~20-50ms per sentence |

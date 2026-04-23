"""
embeddings.py — Local SBERT model loading, text chunking, and similarity scoring

This module handles:
1. Loading the all-mpnet-base-v2 model locally via sentence-transformers
2. Chunking long texts to fit within the SBERT token limit (384 tokens ≈ 290 words)
3. Computing cosine similarity between resume and JD

V1: compute_similarity() — chunk-level comparison of full resume vs full JD
V2: compute_section_similarity() — section-wise matching with weighted scoring

Model: all-mpnet-base-v2 (sentence-transformers, loaded locally)
"""

import re
import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity

# ─── Load model once at startup ────────────────────────────────
# Downloads ~438 MB on first run, then cached locally.
# Runs on CPU by default (no GPU needed).
model = SentenceTransformer("all-mpnet-base-v2")

# ─── Chunking Config ───────────────────────────────────────────
# all-mpnet-base-v2 has a 384 token limit. ~1 word ≈ 1.3 tokens → ~290 words max.
CHUNK_WORD_LIMIT = 290


def chunk_text(text: str) -> list[str]:
    """
    Split text into chunks of ~290 words each, respecting sentence boundaries.

    If the text is under the word limit, returns it as-is in a single-element list.
    For longer texts, splits at sentence boundaries (periods, question marks, etc.)
    to keep chunks semantically coherent.

    Args:
        text: The input text to chunk

    Returns:
        List of text chunks, each ≤ CHUNK_WORD_LIMIT words
    """
    words = text.split()

    # If text is short enough, no chunking needed
    if len(words) <= CHUNK_WORD_LIMIT:
        return [text]

    # Split text into sentences first
    sentences = re.split(r'(?<=[.!?])\s+', text)

    chunks: list[str] = []
    current_chunk: list[str] = []
    current_word_count = 0

    for sentence in sentences:
        sentence_words = sentence.split()
        sentence_word_count = len(sentence_words)

        # If adding this sentence would exceed the limit, save current chunk and start new one
        if current_word_count + sentence_word_count > CHUNK_WORD_LIMIT and current_chunk:
            chunks.append(" ".join(current_chunk))
            current_chunk = []
            current_word_count = 0

        current_chunk.append(sentence)
        current_word_count += sentence_word_count

    # Don't forget the last chunk
    if current_chunk:
        chunks.append(" ".join(current_chunk))

    return chunks


def get_embedding(text: str) -> np.ndarray:
    """
    Get the 768-dim embedding for a single text using the local SBERT model.

    Args:
        text: Input text to embed (should be pre-chunked to ≤ 290 words)

    Returns:
        numpy array of shape (768,) — the sentence embedding
    """
    return model.encode(text, convert_to_numpy=True)


def get_embeddings_chunked(text: str) -> list[np.ndarray]:
    """
    Chunk text if needed and return a list of embeddings (one per chunk).

    Short texts (< 290 words) → 1 embedding.
    Long texts → multiple embeddings, one per chunk.
    Uses batch encoding for efficiency when there are multiple chunks.

    Args:
        text: Input text of any length

    Returns:
        List of numpy arrays, each of shape (768,)
    """
    chunks = chunk_text(text)

    # Batch encode all chunks at once (faster than one-by-one)
    embeddings = model.encode(chunks, convert_to_numpy=True)

    # model.encode returns a 2D array for a list input; split into list of 1D arrays
    return [embeddings[i] for i in range(len(chunks))]


def compute_similarity(resume_text: str, jd_text: str) -> float:
    """
    (V1) Compute overall similarity between a resume and job description.

    Handles long texts by chunking both, comparing all chunk pairs,
    and aggregating using "best match per JD chunk" strategy:
    - For each JD chunk, find the resume chunk with the highest similarity
    - Average those best scores across all JD chunks

    Args:
        resume_text: Full resume text (any length)
        jd_text: Full job description text (any length)

    Returns:
        Similarity score as a percentage (0.0 to 100.0)
    """
    # Get embeddings for all chunks
    resume_embeddings = get_embeddings_chunked(resume_text)
    jd_embeddings = get_embeddings_chunked(jd_text)

    # Build similarity matrix: each JD chunk vs each resume chunk
    # Shape: (num_jd_chunks, num_resume_chunks)
    resume_matrix = np.array(resume_embeddings)  # (R, 768)
    jd_matrix = np.array(jd_embeddings)          # (J, 768)

    similarity_matrix = cosine_similarity(jd_matrix, resume_matrix)  # (J, R)

    # For each JD chunk, take the best (max) similarity from any resume chunk
    best_per_jd_chunk = similarity_matrix.max(axis=1)  # (J,)

    # Average across all JD chunks → final score
    final_score = float(best_per_jd_chunk.mean()) * 100  # convert to percentage

    # Clamp to 0-100 range
    return round(float(max(0.0, min(100.0, final_score))), 2)


# ─── V2: Section-Wise Matching ─────────────────────────────────

# Which resume sections to compare each JD section against.
# From the V2 plan matching rules table.
# Certifications validate skills and are educational.
# Publications and achievements demonstrate experience.
SECTION_MATCHING_RULES = {
    "skills":            ["skills", "projects", "certifications"],
    "experience":        ["experience", "publications", "achievements"],
    "education":         ["education", "certifications"],
    "responsibilities":  ["experience", "projects"],
}

# Default weights for each JD section in the overall score.
# Tuned for freshers: skills matter most, experience is low since freshers
# won't have much, education matters more for freshers than seniors.
SECTION_WEIGHTS = {
    "skills": 0.50,           # most important — right tech stack?
    "experience": 0.10,       # freshers won't have much, don't penalize
    "responsibilities": 0.25, # projects show what they can do
    "education": 0.15,        # matters more for freshers
}

# ─── Score Calibration ─────────────────────────────────────────
# SBERT cosine similarity has a natural range of roughly 15-70%.
# Even near-identical texts rarely score above 70%, and completely
# unrelated texts still score ~15-20% (due to how embeddings work).
# This makes raw scores misleading — a 55% looks mediocre to a
# human but is actually a strong match in SBERT terms.
#
# Calibration maps the raw SBERT range to a 0-100% human-friendly scale:
#   RAW_FLOOR (15%) → 0%   (below this = no meaningful similarity)
#   RAW_CEILING (70%) → 100%  (realistic max for strong matches)
#
# Formula: calibrated = clamp((raw - FLOOR) / (CEILING - FLOOR) × 100, 0, 100)
# Example: raw 55% → (55-15)/(70-15) × 100 = 72.7%

RAW_FLOOR = 10.0     # Below this, similarity is noise
RAW_CEILING = 75.0   # Realistic max for good matches


def _calibrate_score(raw_score: float) -> float:
    """
    Map a raw SBERT cosine similarity percentage to a human-friendly scale.

    Raw SBERT range is roughly 15-70% for meaningful comparisons.
    This maps that range to 0-100% so scores feel intuitive:
      - 15% raw → 0% calibrated  (no real similarity)
      - 42% raw → 49% calibrated (moderate match)
      - 55% raw → 73% calibrated (good match)
      - 70% raw → 100% calibrated (excellent match)

    Args:
        raw_score: Raw cosine similarity as percentage (0-100)

    Returns:
        Calibrated score as percentage (0-100), rounded to 2 decimal places
    """
    calibrated = (raw_score - RAW_FLOOR) / (RAW_CEILING - RAW_FLOOR) * 100
    calibrated = max(0.0, min(100.0, calibrated))  # clamp to 0-100
    return round(calibrated, 2)


def _compute_pair_similarity(text_a: str, text_b: str) -> float:
    """
    Compute cosine similarity between two texts as a percentage (0-100).

    Handles chunking internally — if either text is long, it gets chunked
    and we use the "best match per chunk" strategy.

    Args:
        text_a: First text (e.g., JD section)
        text_b: Second text (e.g., resume section)

    Returns:
        Similarity score as a percentage (0.0 to 100.0)
    """
    embeddings_a = get_embeddings_chunked(text_a)
    embeddings_b = get_embeddings_chunked(text_b)

    matrix_a = np.array(embeddings_a)  # (A, 768)
    matrix_b = np.array(embeddings_b)  # (B, 768)

    sim_matrix = cosine_similarity(matrix_a, matrix_b)  # (A, B)

    # For each chunk in text_a, take its best match from text_b
    best_per_a = sim_matrix.max(axis=1)  # (A,)

    raw_score = float(best_per_a.mean()) * 100
    raw_score = round(float(max(0.0, min(100.0, raw_score))), 2)

    # Calibrate: map SBERT's natural range (15-70%) to human-friendly (0-100%)
    return _calibrate_score(raw_score)


def _compute_pair_similarity_cached(
    text_a: str, text_b: str, cache_fn: callable
) -> float:
    """
    Same as _compute_pair_similarity but uses a cache function for embeddings.
    (Optimization #3: avoids re-embedding the same text across multiple comparisons.)

    Args:
        text_a: First text (e.g., JD section)
        text_b: Second text (e.g., resume section)
        cache_fn: Function that takes text and returns cached embeddings

    Returns:
        Similarity score as a percentage (0.0 to 100.0), calibrated
    """
    embeddings_a = cache_fn(text_a)
    embeddings_b = cache_fn(text_b)

    matrix_a = np.array(embeddings_a)
    matrix_b = np.array(embeddings_b)

    sim_matrix = cosine_similarity(matrix_a, matrix_b)

    best_per_a = sim_matrix.max(axis=1)

    raw_score = float(best_per_a.mean()) * 100
    raw_score = round(float(max(0.0, min(100.0, raw_score))), 2)

    return _calibrate_score(raw_score)


def compute_section_similarity(
    resume_sections: dict[str, str],
    jd_sections: dict[str, str],
) -> dict:
    """
    (V2) Compute section-wise similarity between resume and JD.

    For each JD section, compares it against the matched resume section(s)
    as defined by SECTION_MATCHING_RULES. Produces per-section scores and
    a weighted overall score.

    If a JD section is provided but the resume lacks the matching section,
    the score for that section will be 0.
    If a JD section is not provided (empty), its weight gets redistributed
    to the remaining sections.

    Args:
        resume_sections: Dict of {section_name: text} from extract_sections()
                         May contain "full_text" key if no sections were detected.
        jd_sections: Dict of structured JD fields, e.g.:
                     {"skills": "React, Docker...", "experience": "3+ years..."}

    Returns:
        Dict with:
        - overall_score: Weighted average (0-100)
        - section_scores: Dict of {section_name: score}
    """
    section_scores: dict[str, float] = {}

    # ── Optimization #3: Embedding cache ────────────────────────
    # Cache chunked embeddings by text, so the same resume section
    # isn't re-embedded when it appears in multiple matching rules.
    # e.g., "projects" is used for skills, experience, AND responsibilities.
    _embedding_cache: dict[str, list[np.ndarray]] = {}

    def _get_cached_embeddings(text: str) -> list[np.ndarray]:
        """Get chunked embeddings from cache or compute + cache them."""
        if text not in _embedding_cache:
            _embedding_cache[text] = get_embeddings_chunked(text)
        return _embedding_cache[text]

    # Handle fallback case: if resume has no detected sections (full_text key),
    # compare each JD section against the entire resume text
    is_fallback = "full_text" in resume_sections and len(resume_sections) == 1
    fallback_text = resume_sections.get("full_text", "")

    for jd_section_name, jd_text in jd_sections.items():
        if not jd_text.strip():
            continue

        if is_fallback:
            # No sections detected — compare against full resume text
            section_scores[jd_section_name] = _compute_pair_similarity(jd_text, fallback_text)
            continue

        # Look up which resume sections to compare against
        matching_rules = SECTION_MATCHING_RULES.get(jd_section_name, [jd_section_name])

        # Concatenate text from all matching resume sections
        matched_resume_texts: list[str] = []
        for resume_section_name in matching_rules:
            if resume_section_name in resume_sections:
                matched_resume_texts.append(resume_sections[resume_section_name])

        if matched_resume_texts:
            combined_resume_text = "\n".join(matched_resume_texts)
            section_scores[jd_section_name] = _compute_pair_similarity_cached(
                jd_text, combined_resume_text, _get_cached_embeddings
            )
        else:
            # Resume doesn't have the required section(s) — score is 0
            section_scores[jd_section_name] = 0.0

    # ── Weighted overall score with redistribution ─────────────
    # Only include sections that were actually scored
    active_weights = {}
    for section_name in section_scores:
        if section_name in SECTION_WEIGHTS:
            active_weights[section_name] = SECTION_WEIGHTS[section_name]
        else:
            # Unknown section (shouldn't happen, but be safe) — give small weight
            active_weights[section_name] = 0.1

    # Redistribute weights so they sum to 1.0
    total_weight = sum(active_weights.values())
    if total_weight > 0:
        normalized_weights = {k: v / total_weight for k, v in active_weights.items()}
    else:
        normalized_weights = {}

    # Compute weighted average
    overall_score = 0.0
    for section_name, score in section_scores.items():
        weight = normalized_weights.get(section_name, 0.0)
        overall_score += score * weight

    overall_score = round(float(max(0.0, min(100.0, overall_score))), 2)

    return {
        "overall_score": overall_score,
        "section_scores": section_scores,
    }

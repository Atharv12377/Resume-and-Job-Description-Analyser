"""
skill_gap.py — V2 Skill gap analysis (two-pass matching against resume sections)

This module handles the skill gap analysis pipeline:
1. Takes JD skills (comma-separated from the structured form) and resume sections dict
2. Pass 1 (Text Match): Word-wise check of each JD skill against
   resume skills section + projects section text
3. Pass 2 (Semantic Match): For skills NOT found in Pass 1,
   compares skill embeddings against the SKILLS SECTION embedding
   (not 290-word chunks like V1 — fixes the dilution problem)

V2 change: No longer uses spaCy for skill extraction (skills come structured).
           Matches against section text instead of full resume chunks.
"""

import re
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from embeddings import get_embedding, get_embeddings_chunked, model


def _clean_skill(skill: str) -> str:
    """
    Normalize a single skill string: lowercase, strip whitespace,
    remove trailing periods/commas.
    """
    skill = skill.strip().lower()
    skill = skill.rstrip(".,;:")

    # Strip leading "and"/"or" (common in "X, Y, and Z" lists)
    skill = re.sub(r'^(and|or)\s+', '', skill)

    return skill


def _parse_jd_skills(jd_skills_text: str) -> list[str]:
    """
    Parse comma-separated JD skills text into a clean, deduplicated list.

    Handles:
    - Basic comma separation: "React, Node.js" → ["react", "node.js"]
    - Compound splitting: "Git and GitHub" → ["git", "github"]
    - Parenthetical lists: "AI/ML libraries (TensorFlow, PyTorch)" → ["tensorflow", "pytorch"]
    - Noise filtering: drops "similar", "etc", "others" from inside parentheses

    Args:
        jd_skills_text: Comma-separated skills string from the structured JD form

    Returns:
        List of unique, cleaned skill strings
    """
    # ── Step 1: Flatten parenthetical lists ────────────────────
    # "working with AI/ML libraries (TensorFlow, PyTorch, or similar)"
    # → extract "TensorFlow, PyTorch" from parens as separate skills,
    #   keep "working with AI/ML libraries" as the outer skill
    PAREN_NOISE = {"similar", "etc", "others", "or similar", "and similar",
                   "and others", "or others", "e.g.", "i.e."}

    flattened_text = jd_skills_text
    paren_skills: list[str] = []

    # Find all parenthetical groups and extract their contents
    for match in re.finditer(r'\(([^)]+)\)', jd_skills_text):
        inner = match.group(1)
        # Split inner content by commas
        inner_items = [_clean_skill(s) for s in inner.split(",")]
        # Filter out noise words
        inner_items = [s for s in inner_items if s and s not in PAREN_NOISE
                       and len(s) >= 2]
        paren_skills.extend(inner_items)
        # Remove the entire parenthetical from the main text
        flattened_text = flattened_text.replace(match.group(0), "")

    # ── Step 2: Split the main text by commas ──────────────────
    raw_skills = flattened_text.split(",")

    cleaned_skills: list[str] = []
    seen: set[str] = set()

    # Add the parenthetical skills first
    for skill in paren_skills:
        skill = _clean_skill(skill)
        if len(skill) >= 2 and skill not in seen:
            seen.add(skill)
            cleaned_skills.append(skill)

    # Process the main comma-separated skills
    for raw_skill in raw_skills:
        cleaned = _clean_skill(raw_skill)

        # Split compound skills: "git and github" → ["git", "github"]
        if " and " in cleaned:
            sub_skills = [s.strip() for s in cleaned.split(" and ")]
        elif " or " in cleaned:
            sub_skills = [s.strip() for s in cleaned.split(" or ")]
        else:
            sub_skills = [cleaned]

        for skill in sub_skills:
            if len(skill) < 2:
                continue
            if skill not in seen:
                seen.add(skill)
                cleaned_skills.append(skill)

    return cleaned_skills


def _text_contains_skill(text_lower: str, skill: str) -> bool:
    """
    Check if a text contains the skill as a word-wise match.
    Uses word boundary matching for single words to avoid false positives
    (e.g., "react" matches "React" but not "reactive").
    Uses substring check for multi-word phrases.

    Args:
        text_lower: Lowercased text to search in
        skill: Lowercased skill string to look for

    Returns:
        True if the skill is found in the text
    """
    if len(skill.split()) == 1:
        # Single word: use word boundary regex to avoid partial matches
        pattern = r'\b' + re.escape(skill) + r'\b'
        if re.search(pattern, text_lower):
            return True

        # Version-tolerant fallback: "html5" → try "html", "css3" → try "css"
        # Strip trailing digits to match base technology name
        base_skill = re.sub(r'\d+$', '', skill)
        if base_skill and base_skill != skill:
            base_pattern = r'\b' + re.escape(base_skill) + r'\b'
            if re.search(base_pattern, text_lower):
                return True

        return False
    else:
        # Multi-word: substring check
        if skill in text_lower:
            return True

        # Check for parenthetical content: "authentication (jwt)"
        # Try matching the term inside parentheses as a standalone skill
        paren_match = re.search(r'\(([^)]+)\)', skill)
        if paren_match:
            inner = paren_match.group(1).strip()
            if re.search(r'\b' + re.escape(inner) + r'\b', text_lower):
                return True

        return False


def analyze_skill_gaps(
    resume_sections: dict[str, str],
    jd_skills_text: str,
    threshold: float = 0.40,
) -> dict:
    """
    Analyze which JD skills the resume has (matched) and lacks (missing).

    Uses a TWO-PASS approach against the resume SECTIONS (not full text chunks):

    PASS 1 — Word-Wise Text Match:
        Check if each JD skill appears literally in the resume's
        skills section + projects section text.
        Fast, accurate, no embedding calls needed.
        e.g., "react" found as "React" in skills text → match at 95%

    PASS 2 — Semantic Embedding Match (for remaining skills only):
        For skills NOT found by text match, split the skills + projects
        sections into individual LINES and compare each JD skill embedding
        against each line embedding. Takes the MAX score across all lines.
        This is generalized — works for all resume formats (comma lists,
        bullet points, paragraphs, etc.) and avoids the dilution problem
        of comparing a short skill against an entire section embedding.
        e.g., "react.js" ↔ line "Technologies: React, Next.js, Express" → ~65%

    Args:
        resume_sections: Dict of {section_name: text} from extract_sections()
                         May contain "full_text" key if no sections were detected.
        jd_skills_text: Comma-separated skills from structured JD form
                        (e.g., "React, Node.js, Docker, PostgreSQL")
        threshold: Minimum cosine similarity to consider a skill "matched"
                   during Pass 2 (default: 0.45)

    Returns:
        Dictionary with:
        - matched_skills: list of {"skill": str, "confidence": float}
        - missing_skills: list of {"skill": str, "confidence": float}
        - skill_coverage_percent: float (0-100)
    """
    # Parse JD skills from comma-separated text
    jd_skills = _parse_jd_skills(jd_skills_text)

    if not jd_skills:
        return {
            "matched_skills": [],
            "missing_skills": [],
            "skill_coverage_percent": 0.0,
        }

    # ── Build search text from resume sections ─────────────────
    # For text matching (Pass 1): search in skills + projects sections
    # For embedding matching (Pass 2): compare against individual lines

    # Handle fallback: if no sections detected, use full text for both passes
    if "full_text" in resume_sections:
        search_text = resume_sections["full_text"]
        embedding_text = resume_sections["full_text"]
    else:
        # Combine skills + projects text for Pass 1 text search
        search_parts: list[str] = []
        if "skills" in resume_sections:
            search_parts.append(resume_sections["skills"])
        if "projects" in resume_sections:
            search_parts.append(resume_sections["projects"])

        search_text = "\n".join(search_parts) if search_parts else ""

        # For Pass 2 embedding: use skills section only (fixes V1 dilution)
        embedding_text = resume_sections.get("skills", "")

    search_text_lower = search_text.lower()

    matched_skills = []
    missing_skills = []
    semantic_check_skills = []  # Skills that need Pass 2

    # ── PASS 1: Word-Wise Text Match (fast, no embeddings) ─────
    for skill in jd_skills:
        if search_text_lower and _text_contains_skill(search_text_lower, skill):
            # Direct text match found → high confidence
            matched_skills.append({"skill": skill, "confidence": 95.0})
        else:
            # Not found by text → needs semantic check in Pass 2
            semantic_check_skills.append(skill)

    # ── PASS 2: Semantic Embedding Match (line-by-line) ──────────
    # Instead of comparing each JD skill against the ENTIRE section embedding
    # (which dilutes short skills), we split skills + projects into individual
    # lines and compare against each line. This is generalized — works for
    # all resume formats (comma lists, bullet points, paragraphs, etc.)
    if semantic_check_skills and embedding_text:
        # Collect lines from skills section AND projects section
        embedding_lines: list[str] = []

        # Add skills section lines
        if "skills" in resume_sections:
            for line in resume_sections["skills"].split("\n"):
                line = line.strip()
                if len(line) >= 5:  # Skip empty/tiny lines
                    embedding_lines.append(line)

        # Add projects section lines (bullet points describe tech used)
        if "projects" in resume_sections:
            for line in resume_sections["projects"].split("\n"):
                line = line.strip()
                if len(line) >= 5:
                    embedding_lines.append(line)

        # Fallback: if no lines were extracted, use the full embedding text
        if not embedding_lines:
            embedding_lines = [embedding_text]

        # Batch-embed all lines at once (Optimization #2: single model.encode() call)
        line_embeddings = model.encode(embedding_lines, convert_to_numpy=True)

        # Batch-embed all unmatched skills at once (Optimization #2)
        skill_embeddings = model.encode(semantic_check_skills, convert_to_numpy=True)

        # Compute full similarity matrix: (num_skills, num_lines)
        sim_matrix = cosine_similarity(skill_embeddings, line_embeddings)

        for idx, skill in enumerate(semantic_check_skills):
            best_similarity = float(sim_matrix[idx].max())
            confidence = round(float(best_similarity * 100), 1)

            skill_entry = {"skill": skill, "confidence": confidence}

            if best_similarity >= threshold:
                matched_skills.append(skill_entry)
            else:
                missing_skills.append(skill_entry)
    elif semantic_check_skills:
        # No skills/embedding text available — all remaining skills are missing
        for skill in semantic_check_skills:
            missing_skills.append({"skill": skill, "confidence": 0.0})

    # Sort: matched by confidence (high→low), missing by confidence (high→low)
    matched_skills.sort(key=lambda x: x["confidence"], reverse=True)
    missing_skills.sort(key=lambda x: x["confidence"], reverse=True)

    # ── PASS 3: Cross-Match (missing vs matched skill inference) ──
    # Goes beyond keyword matching: if a missing skill is semantically
    # related to a matched skill, tag it with "related_match".
    # Example: express.js is missing but node.js is matched → related_match: "node.js"
    # This doesn't auto-promote — it adds context for the recruiter.
    CROSS_MATCH_THRESHOLD = 0.60  # Only tag if similarity > 60%

    if matched_skills and missing_skills:
        # Batch-embed all skill names at once (Optimization #2)
        matched_names = [s["skill"] for s in matched_skills]
        matched_embeddings = model.encode(matched_names, convert_to_numpy=True)

        missing_names = [s["skill"] for s in missing_skills]
        missing_embeddings = model.encode(missing_names, convert_to_numpy=True)

        # Compute similarity matrix: (num_missing, num_matched)
        cross_sim = cosine_similarity(missing_embeddings, matched_embeddings)

        for i, skill_entry in enumerate(missing_skills):
            best_idx = int(cross_sim[i].argmax())
            best_sim = float(cross_sim[i, best_idx])

            if best_sim >= CROSS_MATCH_THRESHOLD:
                skill_entry["related_match"] = matched_names[best_idx]
            else:
                skill_entry["related_match"] = None

    total = len(jd_skills)
    coverage = round(float((len(matched_skills) / total) * 100), 1) if total > 0 else 0.0

    return {
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "skill_coverage_percent": coverage,
    }

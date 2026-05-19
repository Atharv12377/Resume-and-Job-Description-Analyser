"""
gemini_insights.py — AI-powered resume insights using Google Gemini API

This module:
1. Takes the analysis results (scores, matched/missing skills, sections) from the
   SBERT pipeline and packages them into a structured prompt.
2. Sends the prompt to Gemini API for actionable, personalized resume advice.
3. Returns structured JSON with 4 insight categories.

Called ONLY when the user clicks "AI Insights" — never automatically.
This saves API quota since not every user needs AI-generated advice.
"""

import os
import json
import re
import requests
from dotenv import load_dotenv

# Load .env file for local development
load_dotenv()

# ─── Gemini API Config ─────────────────────────────────────────
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"


# ─── The Prompt ────────────────────────────────────────────────

def _build_prompt(analysis_data: dict) -> str:
    """
    Build a detailed prompt for Gemini using the SBERT analysis results.

    The prompt instructs Gemini to act as a senior career advisor and
    produce structured, actionable feedback in 4 categories.

    Args:
        analysis_data: Dict containing overall_score, section_scores,
                       matched_skills, missing_skills, skill_coverage_percent,
                       resume_sections_detected, and jd_fields.

    Returns:
        The full prompt string to send to Gemini.
    """
    # Extract fields with safe defaults
    overall_score = analysis_data.get("overall_score", 0)
    section_scores = analysis_data.get("section_scores", {})
    matched_skills = analysis_data.get("matched_skills", [])
    missing_skills = analysis_data.get("missing_skills", [])
    skill_coverage = analysis_data.get("skill_coverage_percent", 0)
    resume_sections = analysis_data.get("resume_sections_detected", [])
    jd_fields = analysis_data.get("jd_fields", {})

    # Format skills for the prompt
    matched_str = ", ".join(
        s["skill"] if isinstance(s, dict) else s for s in matched_skills
    ) or "None"

    missing_list = []
    for s in missing_skills:
        if isinstance(s, dict):
            skill_name = s["skill"]
            related = s.get("related_match")
            if related:
                missing_list.append(f"{skill_name} (related to: {related})")
            else:
                missing_list.append(skill_name)
        else:
            missing_list.append(s)
    missing_str = ", ".join(missing_list) or "None"

    # Format section scores
    section_scores_str = "\n".join(
        f"  - {section}: {score:.1f}%"
        for section, score in section_scores.items()
    ) or "  No section scores available."

    # Format JD requirements
    jd_str_parts = []
    if jd_fields.get("skills"):
        jd_str_parts.append(f"  Required Skills: {jd_fields['skills']}")
    if jd_fields.get("experience"):
        jd_str_parts.append(f"  Experience: {jd_fields['experience']}")
    if jd_fields.get("education"):
        jd_str_parts.append(f"  Education: {jd_fields['education']}")
    if jd_fields.get("responsibilities"):
        jd_str_parts.append(f"  Responsibilities: {jd_fields['responsibilities']}")
    jd_str = "\n".join(jd_str_parts) or "  No JD details provided."

    prompt = f"""You are a senior career advisor and ATS (Applicant Tracking System) expert.

A candidate's resume has been analyzed against a job description using AI-powered semantic matching. Below are the results. Based on this data, provide specific, actionable advice.

═══════════════════════════════════════
ANALYSIS RESULTS
═══════════════════════════════════════

Overall Match Score: {overall_score:.1f}/100
Skill Coverage: {skill_coverage:.1f}%

Section-wise Scores:
{section_scores_str}

Matched Skills (found in resume): {matched_str}
Missing Skills (NOT found in resume): {missing_str}

Resume Sections Detected: {', '.join(resume_sections) if resume_sections else 'Unknown'}

Job Description Requirements:
{jd_str}

═══════════════════════════════════════
YOUR TASK
═══════════════════════════════════════

Analyze the above data and respond with a JSON object containing exactly these 4 keys. Each key should have a list of 3-5 concise, specific bullet points (strings). Do NOT use generic advice — tailor every point to the actual skills, scores, and gaps shown above.

{{
  "resume_gaps": [
    "Specific things missing from the resume content, structure, or sections that hurt the match score. Reference actual missing skills and weak section scores."
  ],
  "learn_immediately": [
    "Skills or technologies the candidate should learn RIGHT NOW to become competitive for this role. Prioritize by impact — which missing skills are most critical for the job?"
  ],
  "additional_improvements": [
    "Broader improvements to the overall resume — things to add, rephrase, or restructure. Include project suggestions, certifications to pursue, and sections to strengthen."
  ],
  "ats_tips": [
    "Specific tips to improve this resume's score in traditional keyword-based ATS systems. Include formatting advice, keyword optimization, and common ATS pitfalls to avoid."
  ]
}}

RULES:
1. Return ONLY the JSON object — no markdown, no explanation, no code fences.
2. Each bullet point should be 1-2 sentences max.
3. Reference specific skills, scores, and sections from the data above.
4. If a category has fewer than 3 relevant points, still include at least 2.
5. Be direct and practical — the candidate should be able to act on every point immediately."""

    return prompt


# ─── Gemini API Call ───────────────────────────────────────────

def generate_insights(analysis_data: dict) -> dict:
    """
    Send analysis results to Gemini and get structured AI insights.

    Args:
        analysis_data: Dict with the SBERT analysis results + JD fields.

    Returns:
        Dict with 4 insight categories (resume_gaps, learn_immediately,
        additional_improvements, ats_tips), each containing a list of strings.

    Raises:
        ValueError: If GEMINI_API_KEY is not set.
        RuntimeError: If the Gemini API call fails.
    """
    if not GEMINI_API_KEY:
        raise ValueError(
            "GEMINI_API_KEY is not set. Add it to your .env file or "
            "set it as an environment variable / HF Space secret."
        )

    prompt = _build_prompt(analysis_data)

    # ── Call Gemini API ────────────────────────────────────────
    headers = {"Content-Type": "application/json"}
    payload = {
        "contents": [
            {
                "parts": [{"text": prompt}]
            }
        ],
        "generationConfig": {
            "temperature": 0.7,
            "maxOutputTokens": 1024,
        },
    }

    try:
        response = requests.post(
            f"{GEMINI_API_URL}?key={GEMINI_API_KEY}",
            headers=headers,
            json=payload,
            timeout=30,
        )
        response.raise_for_status()
    except requests.exceptions.RequestException as e:
        # IMPORTANT: Never leak the API key in error messages!
        # The requests library includes the full URL (with key) in exceptions.
        error_msg = str(e)
        if GEMINI_API_KEY:
            error_msg = error_msg.replace(GEMINI_API_KEY, "***REDACTED***")
        raise RuntimeError(f"Gemini API request failed: {error_msg}")

    # ── Parse response ─────────────────────────────────────────
    try:
        response_json = response.json()
        raw_text = (
            response_json["candidates"][0]["content"]["parts"][0]["text"]
        )
    except (KeyError, IndexError) as e:
        raise RuntimeError(f"Unexpected Gemini response format: {str(e)}")

    # ── Extract JSON from response ─────────────────────────────
    # Gemini sometimes wraps JSON in code fences — strip them
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        # Remove ```json ... ``` wrapper
        cleaned = re.sub(r'^```(?:json)?\s*', '', cleaned)
        cleaned = re.sub(r'\s*```$', '', cleaned)

    try:
        insights = json.loads(cleaned)
    except json.JSONDecodeError:
        # If JSON parsing fails, return the raw text as a fallback
        raise RuntimeError(
            f"Gemini returned non-JSON response. Raw output: {raw_text[:500]}"
        )

    # Validate structure — ensure all 4 keys exist
    expected_keys = ["resume_gaps", "learn_immediately", "additional_improvements", "ats_tips"]
    for key in expected_keys:
        if key not in insights:
            insights[key] = ["No specific recommendations for this category."]

    return insights

"""
main.py — FastAPI application for Resume & JD Analyzer V2

Endpoints:
  GET  /health  → Server status check
  POST /analyze → Upload resume PDF + structured JD fields, get section-wise scores + skill gap

V2 pipeline:
  extraction.py (sections) → embeddings.py (section matching) → skill_gap.py (two-pass) → JSON
"""

from typing import Optional
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from extraction import extract_text_from_pdf, extract_sections
from embeddings import compute_section_similarity
from skill_gap import analyze_skill_gaps

# ─── App Setup ─────────────────────────────────────────────────
app = FastAPI(
    title="Resume & JD Analyzer",
    description="Analyzes resume-JD fit using SBERT semantic similarity (V2 — section-wise)",
    version="2.0.0",
)

# CORS middleware — allows frontend (any origin for now) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],       # In production, restrict to your frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Endpoints ─────────────────────────────────────────────────

@app.get("/health")
def health_check():
    """Simple health check to verify the server is running."""
    return {
        "status": "ok",
        "model": "all-mpnet-base-v2",
        "message": "Resume Analyzer V2 is running",
    }


@app.post("/analyze")
async def analyze(
    resume: UploadFile = File(..., description="Resume PDF file"),
    jd_skills: Optional[str] = Form(None, description="Required skills (comma-separated)"),
    jd_experience: Optional[str] = Form(None, description="Experience requirements"),
    jd_education: Optional[str] = Form(None, description="Education requirements"),
    jd_responsibilities: Optional[str] = Form(None, description="Job responsibilities"),
):
    """
    Analyze a resume against a structured job description (V2).

    Accepts:
      - resume: PDF file (multipart/form-data)
      - jd_skills: Required skills, comma-separated (e.g., "React, Node.js, Docker")
      - jd_experience: Experience requirements text
      - jd_education: Education requirements text
      - jd_responsibilities: Responsibilities/duties text

    Returns:
      - overall_score: Weighted average of section scores (0-100)
      - section_scores: Per-section similarity scores
      - matched_skills: Skills from JD found in the resume
      - missing_skills: Skills from JD not found in the resume
      - skill_coverage_percent: Percentage of JD skills matched
      - resume_sections_detected: List of sections found in the resume
    """
    # ── Step 1: Validate inputs ────────────────────────────────
    if not resume.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=422, detail="Only PDF files are accepted.")

    # Build structured JD dict from non-empty fields
    jd_sections = {}
    if jd_skills and jd_skills.strip():
        jd_sections["skills"] = jd_skills.strip()
    if jd_experience and jd_experience.strip():
        jd_sections["experience"] = jd_experience.strip()
    if jd_education and jd_education.strip():
        jd_sections["education"] = jd_education.strip()
    if jd_responsibilities and jd_responsibilities.strip():
        jd_sections["responsibilities"] = jd_responsibilities.strip()

    if not jd_sections:
        raise HTTPException(
            status_code=422,
            detail="At least one JD field (skills, experience, education, or responsibilities) must be provided.",
        )

    # ── Step 2: Extract sections from resume PDF ───────────────
    try:
        pdf_bytes = await resume.read()
        resume_sections = extract_sections(pdf_bytes)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process PDF: {str(e)}")

    # ── Step 3: Section-wise similarity scoring ────────────────
    try:
        section_results = compute_section_similarity(resume_sections, jd_sections)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Section matching error: {str(e)}")

    # ── Step 4: Skill gap analysis (two-pass) ──────────────────
    skill_results = {"matched_skills": [], "missing_skills": [], "skill_coverage_percent": 0.0}

    if "skills" in jd_sections:
        try:
            skill_results = analyze_skill_gaps(resume_sections, jd_sections["skills"])
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Skill analysis error: {str(e)}")

    # ── Step 5: Return V2 response ─────────────────────────────
    # Detect which sections were found in the resume
    known_sections = {"skills", "experience", "projects", "education",
                      "certifications", "publications", "achievements", "summary"}
    resume_sections_detected = [s for s in resume_sections.keys() if s in known_sections]

    return {
        "overall_score": section_results["overall_score"],
        "section_scores": section_results["section_scores"],
        "matched_skills": skill_results["matched_skills"],
        "missing_skills": skill_results["missing_skills"],
        "skill_coverage_percent": skill_results["skill_coverage_percent"],
        "resume_sections_detected": resume_sections_detected,
    }

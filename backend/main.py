"""
main.py — FastAPI application for Resume & JD Analyzer V2

Endpoints:
  GET  /health         → Server status check
  POST /analyze        → Single resume analysis (V2 section-wise)
  POST /analyze-batch  → Multiple resumes (up to 5), ranked by score
  POST /ai-insights    → Gemini-powered resume advice (on-demand)

V2 pipeline:
  extraction.py (sections) → embeddings.py (section matching) → skill_gap.py (two-pass) → JSON
"""

from typing import Optional, List
from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from extraction import extract_text_from_pdf, extract_sections
from embeddings import compute_section_similarity
from skill_gap import analyze_skill_gaps
from gemini_insights import generate_insights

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


# ─── Helper: shared JD validation ──────────────────────────────

def _build_jd_sections(
    jd_skills: Optional[str],
    jd_experience: Optional[str],
    jd_education: Optional[str],
    jd_responsibilities: Optional[str],
) -> dict[str, str]:
    """Build a JD sections dict from the form fields, raising 422 if all empty."""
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
    return jd_sections


def _analyze_single_resume(
    pdf_bytes: bytes,
    filename: str,
    jd_sections: dict[str, str],
) -> dict:
    """
    Run the full V2 pipeline on a single resume and return its result dict.

    If the resume fails to process (bad PDF, no text, etc.), returns an
    error entry instead of raising — so one bad resume doesn't kill the batch.
    """
    known_sections = {"skills", "experience", "projects", "education",
                      "certifications", "publications", "achievements", "summary"}

    try:
        # Step 1: Extract sections
        resume_sections = extract_sections(pdf_bytes)

        # Step 2: Section-wise similarity
        section_results = compute_section_similarity(resume_sections, jd_sections)

        # Step 3: Skill gap analysis
        skill_results = {"matched_skills": [], "missing_skills": [], "skill_coverage_percent": 0.0}
        if "skills" in jd_sections:
            skill_results = analyze_skill_gaps(resume_sections, jd_sections["skills"])

        # Step 4: Detect resume sections
        resume_sections_detected = [s for s in resume_sections.keys() if s in known_sections]

        return {
            "filename": filename,
            "overall_score": section_results["overall_score"],
            "section_scores": section_results["section_scores"],
            "matched_skills": skill_results["matched_skills"],
            "missing_skills": skill_results["missing_skills"],
            "skill_coverage_percent": skill_results["skill_coverage_percent"],
            "resume_sections_detected": resume_sections_detected,
        }
    except Exception as e:
        # Return error entry instead of crashing the batch
        return {
            "filename": filename,
            "overall_score": None,
            "error": str(e),
        }


# ─── Batch Endpoint ────────────────────────────────────────────

@app.post("/analyze-batch")
async def analyze_batch(
    resumes: List[UploadFile] = File(..., description="Up to 5 resume PDF files"),
    jd_skills: Optional[str] = Form(None, description="Required skills (comma-separated)"),
    jd_experience: Optional[str] = Form(None, description="Experience requirements"),
    jd_education: Optional[str] = Form(None, description="Education requirements"),
    jd_responsibilities: Optional[str] = Form(None, description="Job responsibilities"),
):
    """
    Analyze multiple resumes (up to 5) against the same structured JD.

    Runs the full V2 pipeline on each resume independently, then sorts
    results by overall_score (highest first) and assigns rank numbers.

    Accepts:
      - resumes: 1-5 PDF files (multipart/form-data)
      - jd_skills, jd_experience, jd_education, jd_responsibilities: same as /analyze

    Returns:
      - rankings: List of results sorted by overall_score (highest first)
      - total_resumes: Number of resumes processed
    """
    # ── Validate inputs ─────────────────────────────────────────
    if not resumes:
        raise HTTPException(status_code=422, detail="At least one resume PDF is required.")

    if len(resumes) > 5:
        raise HTTPException(status_code=422, detail="Maximum 5 resumes allowed per batch.")

    # Validate all files are PDFs
    for resume_file in resumes:
        if not resume_file.filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=422,
                detail=f"Only PDF files are accepted. '{resume_file.filename}' is not a PDF.",
            )

    # Build JD sections (shared across all resumes)
    jd_sections = _build_jd_sections(jd_skills, jd_experience, jd_education, jd_responsibilities)

    # ── Process each resume ─────────────────────────────────────
    results = []
    for resume_file in resumes:
        pdf_bytes = await resume_file.read()
        result = _analyze_single_resume(pdf_bytes, resume_file.filename, jd_sections)
        results.append(result)

    # ── Sort by overall_score (highest first) and assign ranks ──
    # Resumes with errors (overall_score=None) go to the bottom
    results.sort(key=lambda r: r["overall_score"] if r["overall_score"] is not None else -1, reverse=True)

    for i, result in enumerate(results):
        result["rank"] = i + 1

    return {
        "rankings": results,
        "total_resumes": len(results),
    }


# ─── AI Insights Endpoint (On-Demand) ──────────────────────────

class InsightsRequest(BaseModel):
    """Request body for the /ai-insights endpoint."""
    overall_score: float = 0.0
    section_scores: dict = {}
    matched_skills: list = []
    missing_skills: list = []
    skill_coverage_percent: float = 0.0
    resume_sections_detected: list = []
    jd_fields: dict = {}  # {skills, experience, education, responsibilities}


@app.post("/ai-insights")
async def ai_insights(request: InsightsRequest):
    """
    Generate AI-powered resume improvement advice using Google Gemini.

    This endpoint is called ON-DEMAND — only when the user clicks the
    "AI Insights" button. It does NOT run automatically during analysis
    to conserve Gemini API quota.

    Accepts:
      JSON body with the analysis results from /analyze or /analyze-batch:
      - overall_score, section_scores, matched_skills, missing_skills
      - skill_coverage_percent, resume_sections_detected
      - jd_fields: the original JD inputs {skills, experience, education, responsibilities}

    Returns:
      JSON with 4 insight categories:
      - resume_gaps: What's missing in the resume
      - learn_immediately: Skills to learn right now
      - additional_improvements: Broader improvements and additions
      - ats_tips: Tips for traditional ATS scoring
    """
    try:
        insights = generate_insights(request.model_dump())
        return insights
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI insights error: {str(e)}")

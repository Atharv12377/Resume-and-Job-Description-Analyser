"""
test_api.py — Test script for V2 Resume Analyzer API

Usage:
    1. Start the server: uvicorn main:app --reload
    2. Run this script: python test_api.py

Tests both /analyze (single resume) and /analyze-batch (multiple resumes).
"""

import requests
import os

# ─── Config ────────────────────────────────────────────────────
API_URL = "http://127.0.0.1:8000"

# ─── Structured JD Fields (V2) ─────────────────────────────────
jd_skills = "React, Node.js, PostgreSQL, Docker, TypeScript, REST APIs, MongoDB, Git"
jd_experience = "3+ years of experience in full stack web development using modern JavaScript frameworks"
jd_education = "B.Tech in Computer Science or equivalent"
jd_responsibilities = "Build and maintain REST APIs, implement responsive user interfaces, manage databases, write unit tests, participate in code reviews"


def _print_result(result: dict, indent: str = ""):
    """Pretty-print a single resume result."""
    print(f"{indent} Overall Score: {result['overall_score']}%")

    print(f"{indent} Section Scores:")
    for section, score in result.get("section_scores", {}).items():
        print(f"{indent}   {section:20s} → {score}%")

    sections = result.get("resume_sections_detected", [])
    print(f"{indent} Resume Sections Detected: {sections}")

    print(f"{indent} Skill Coverage: {result.get('skill_coverage_percent', 0)}%")

    print(f"{indent} Matched Skills:")
    for s in result.get("matched_skills", []):
        print(f"{indent}   ✓ {s['skill']:20s} ({s['confidence']}%)")

    print(f"{indent} Missing Skills:")
    for s in result.get("missing_skills", []):
        print(f"{indent}   ✗ {s['skill']:20s} ({s['confidence']}%)")


def test_single_analyze():
    """Test the single-resume /analyze endpoint."""
    resume_path = "test_resume.pdf"

    try:
        with open(resume_path, "rb") as resume_file:
            files = {"resume": (resume_path, resume_file, "application/pdf")}
            data = {
                "jd_skills": jd_skills,
                "jd_experience": jd_experience,
                "jd_education": jd_education,
                "jd_responsibilities": jd_responsibilities,
            }

            print(f"Sending request to {API_URL}/analyze ...")
            response = requests.post(f"{API_URL}/analyze", files=files, data=data)

        if response.status_code == 200:
            result = response.json()
            print(f"\n{'='*50}")
            print(f"  RESUME ANALYZER V2 — SINGLE RESULT")
            print(f"{'='*50}")
            _print_result(result)
        else:
            print(f"Error {response.status_code}: {response.text}")

    except FileNotFoundError:
        print(f"Error: {resume_path} not found. Place a test resume PDF in the backend directory.")
    except requests.ConnectionError:
        print("Error: Could not connect to server. Is it running? (uvicorn main:app --reload)")


def test_batch_analyze():
    """Test the batch /analyze-batch endpoint with multiple resumes."""
    # Look for PDF files in the current directory and Docs folder
    pdf_search_dirs = [".", "../Docs"]
    pdf_files = []

    for search_dir in pdf_search_dirs:
        if os.path.exists(search_dir):
            for f in os.listdir(search_dir):
                if f.lower().endswith(".pdf"):
                    pdf_files.append(os.path.join(search_dir, f))

    if not pdf_files:
        print("Error: No PDF files found. Place resume PDFs in backend/ or Docs/ directory.")
        return

    # Use up to 5 PDFs
    pdf_files = pdf_files[:5]

    try:
        # Build list of file tuples for multipart upload
        files = []
        open_handles = []
        for pdf_path in pdf_files:
            fh = open(pdf_path, "rb")
            open_handles.append(fh)
            files.append(("resumes", (os.path.basename(pdf_path), fh, "application/pdf")))

        data = {
            "jd_skills": jd_skills,
            "jd_experience": jd_experience,
            "jd_education": jd_education,
            "jd_responsibilities": jd_responsibilities,
        }

        print(f"\nSending {len(pdf_files)} resumes to {API_URL}/analyze-batch ...")
        for pf in pdf_files:
            print(f"  - {os.path.basename(pf)}")

        response = requests.post(f"{API_URL}/analyze-batch", files=files, data=data)

        # Close all file handles
        for fh in open_handles:
            fh.close()

        if response.status_code == 200:
            result = response.json()
            print(f"\n{'='*60}")
            print(f"  RESUME ANALYZER V2 — BATCH RESULTS ({result['total_resumes']} resumes)")
            print(f"{'='*60}")

            for entry in result["rankings"]:
                rank = entry.get("rank", "?")
                filename = entry.get("filename", "unknown")
                score = entry.get("overall_score")

                print(f"\n{'─'*60}")
                if score is None:
                    print(f"  Rank {rank}: {filename} — ERROR: {entry.get('error', 'Unknown')}")
                else:
                    print(f"  Rank {rank}: {filename} — {score}%")
                    _print_result(entry, indent="  ")
        else:
            print(f"Error {response.status_code}: {response.text}")

    except requests.ConnectionError:
        print("Error: Could not connect to server. Is it running? (uvicorn main:app --reload)")


if __name__ == "__main__":
    print("=" * 60)
    print("  Testing /analyze (single resume)")
    print("=" * 60)
    test_single_analyze()

    print("\n\n")

    print("=" * 60)
    print("  Testing /analyze-batch (multiple resumes)")
    print("=" * 60)
    test_batch_analyze()

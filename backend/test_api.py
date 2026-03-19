"""
test_api.py — Test script for V2 Resume Analyzer API

Usage:
    1. Start the server: uvicorn main:app --reload
    2. Run this script: python test_api.py

Sends a test request with a resume PDF and structured JD fields
to the V2 /analyze endpoint.
"""

import requests

# ─── Config ────────────────────────────────────────────────────
API_URL = "http://127.0.0.1:8000/analyze"
RESUME_PATH = "test_resume.pdf"  # Put a test resume PDF here

# ─── Structured JD Fields (V2) ─────────────────────────────────
jd_skills = "React, Node.js, PostgreSQL, Docker, TypeScript, REST APIs, MongoDB, Git"
jd_experience = "3+ years of experience in full stack web development using modern JavaScript frameworks"
jd_education = "B.Tech in Computer Science or equivalent"
jd_responsibilities = "Build and maintain REST APIs, implement responsive user interfaces, manage databases, write unit tests, participate in code reviews"


def test_analyze():
    """Send a test request to the V2 /analyze endpoint."""
    try:
        with open(RESUME_PATH, "rb") as resume_file:
            files = {"resume": (RESUME_PATH, resume_file, "application/pdf")}
            data = {
                "jd_skills": jd_skills,
                "jd_experience": jd_experience,
                "jd_education": jd_education,
                "jd_responsibilities": jd_responsibilities,
            }

            print(f"Sending request to {API_URL}...")
            response = requests.post(API_URL, files=files, data=data)

        if response.status_code == 200:
            result = response.json()

            print(f"\n{'='*50}")
            print(f"  RESUME ANALYZER V2 — RESULTS")
            print(f"{'='*50}")

            # Overall score
            print(f"\n Overall Score: {result['overall_score']}%")

            # Section scores
            print(f"\n Section Scores:")
            for section, score in result["section_scores"].items():
                print(f"   {section:20s} → {score}%")

            # Resume sections detected
            print(f"\n Resume Sections Detected: {result['resume_sections_detected']}")

            # Skill gap
            print(f"\n Skill Coverage: {result['skill_coverage_percent']}%")

            print(f"\n Matched Skills:")
            for s in result["matched_skills"]:
                print(f"   ✓ {s['skill']:20s} ({s['confidence']}%)")

            print(f"\n Missing Skills:")
            for s in result["missing_skills"]:
                print(f"   ✗ {s['skill']:20s} ({s['confidence']}%)")

        else:
            print(f"Error {response.status_code}: {response.text}")

    except FileNotFoundError:
        print(f"Error: {RESUME_PATH} not found. Place a test resume PDF in the backend directory.")
    except requests.ConnectionError:
        print("Error: Could not connect to server. Is it running? (uvicorn main:app --reload)")


if __name__ == "__main__":
    test_analyze()

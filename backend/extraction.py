"""
extraction.py — PDF text extraction, cleaning, and section detection

Takes raw PDF bytes (from an uploaded file) and returns clean, readable text.
Uses pdfplumber to extract text from each page, then cleans up artifacts
like extra whitespace, special characters, and encoding issues.

V2 addition: extract_sections() uses pdfplumber font metadata to detect
headings and split the resume into labeled sections (skills, experience, etc.).
"""

import re
import io
from collections import Counter
import pdfplumber

# ─── Pre-compiled regex patterns (Optimization #5) ──────────────
# Compiled once at module load instead of on every clean_text() call.
_RE_NON_ASCII = re.compile(r'[^\x20-\x7E\n]')
_RE_MULTI_SPACE = re.compile(r'[ \t]+')
_RE_MULTI_NEWLINE = re.compile(r'\n{3,}')
_RE_LEADING_PUNCTUATION = re.compile(r'^[:\-|]+\s*')


def clean_text(text: str) -> str:
    """
    Clean extracted text by removing noise and normalizing whitespace.

    What it does:
    1. Replaces common encoding artifacts (bullets, dashes, quotes)
    2. Removes non-printable / special characters
    3. Collapses multiple spaces/newlines into single ones
    4. Strips leading/trailing whitespace
    """
    # Replace common PDF artifacts with readable equivalents
    text = text.replace("\u2022", " ")   # bullet points → space
    text = text.replace("\u2013", "-")   # en-dash → hyphen
    text = text.replace("\u2014", "-")   # em-dash → hyphen
    text = text.replace("\u2018", "'")   # left single quote
    text = text.replace("\u2019", "'")   # right single quote
    text = text.replace("\u201c", '"')   # left double quote
    text = text.replace("\u201d", '"')   # right double quote

    # Remove any remaining non-ASCII / control characters (keep basic printable + newlines)
    text = _RE_NON_ASCII.sub(' ', text)

    # Collapse multiple spaces into one
    text = _RE_MULTI_SPACE.sub(' ', text)

    # Collapse multiple newlines into max two (preserve paragraph breaks)
    text = _RE_MULTI_NEWLINE.sub('\n\n', text)

    # Strip each line individually
    lines = [line.strip() for line in text.split('\n')]
    text = '\n'.join(lines)

    # Final strip
    return text.strip()


def _parse_pdf(pdf_bytes: bytes) -> tuple[str, list[tuple]]:
    """
    Open the PDF ONCE and extract both full text and character metadata.
    (Optimization #1: avoids opening the PDF twice.)

    Args:
        pdf_bytes: Raw bytes of the uploaded PDF file

    Returns:
        Tuple of (cleaned_full_text, all_chars) where all_chars is
        a list of (page_index, char_dict) tuples for heading detection.
    """
    text_parts = []
    all_chars: list[tuple] = []

    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page_idx, page in enumerate(pdf.pages):
            # Extract text for this page
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
            # Collect character metadata for heading detection
            if page.chars:
                for char in page.chars:
                    all_chars.append((page_idx, char))

    # Join all pages and clean
    full_text = clean_text("\n".join(text_parts))

    return full_text, all_chars


def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    """
    Extract text from a PDF file given its raw bytes.

    Args:
        pdf_bytes: Raw bytes of the uploaded PDF file

    Returns:
        Cleaned text string extracted from all pages

    Raises:
        ValueError: If the PDF has no extractable text (e.g., scanned image PDF)
    """
    full_text, _ = _parse_pdf(pdf_bytes)

    # Validate: if no text was extracted, the PDF might be a scanned image
    if not full_text or len(full_text.strip()) < 50:
        raise ValueError(
            "Could not extract meaningful text from this PDF. "
            "It may be a scanned image — please upload a text-based PDF."
        )

    return full_text


# ─── V2: Section Detection ─────────────────────────────────────

# Dictionary of known resume section headings.
# Each key is a canonical section name; values are common variations.
SECTION_HEADERS = {
    "skills": [
        "skills", "technical skills", "tech stack", "core competencies",
        "technologies", "tools", "proficiencies", "areas of expertise",
        "technical proficiency", "programming languages",
    ],
    "experience": [
        "experience", "work experience", "professional experience",
        "employment", "employment history", "career history", "work history",
        "internship", "internships",
    ],
    "projects": [
        "projects", "technical projects", "personal projects",
        "academic projects", "key projects", "side projects",
    ],
    "education": [
        "education", "academic background", "qualifications",
        "academic qualifications", "degrees",
    ],
    "certifications": [
        "certifications", "certificates", "licenses",
        "professional certifications", "courses", "training",
    ],
    "publications": [
        "publications", "research papers", "papers",
        "published works", "research",
    ],
    "achievements": [
        "achievements", "accomplishments", "awards",
        "honors", "recognition", "extracurricular",
    ],
    "summary": [
        "summary", "about", "about me", "profile", "objective",
        "professional summary", "career objective", "introduction",
    ],
}

# Build a reverse lookup: variation → canonical section name
# e.g., "tech stack" → "skills", "work experience" → "experience"
_HEADER_LOOKUP: dict[str, str] = {}
for _section_name, _variations in SECTION_HEADERS.items():
    for _variation in _variations:
        _HEADER_LOOKUP[_variation] = _section_name


def _classify_heading(heading_text: str) -> str:
    """
    Match a heading string to a canonical section name using the dictionary.

    Args:
        heading_text: The detected heading text (already lowercased and stripped)

    Returns:
        Canonical section name (e.g., "skills", "experience") or "other"
    """
    # Try exact match first
    if heading_text in _HEADER_LOOKUP:
        return _HEADER_LOOKUP[heading_text]

    # Try substring match — e.g., heading "Technical Skills & Tools" contains "technical skills"
    for variation, section_name in _HEADER_LOOKUP.items():
        if variation in heading_text:
            return section_name

    return "other"


def _build_line_text(chars: list) -> str:
    """
    Build readable text from a list of pdfplumber char dicts.

    Sorts characters by x-position and inserts spaces where there are
    significant gaps between characters (word boundaries).

    This handles ALL PDF fonts correctly — LaTeX small caps, standard fonts,
    etc. — because it detects word boundaries from actual character positions
    rather than relying on space characters in the char stream.

    Args:
        chars: List of pdfplumber char dicts with 'text', 'x0', 'x1' keys

    Returns:
        Reconstructed line text with proper word spacing
    """
    if not chars:
        return ""

    # Sort chars left-to-right by x-position
    sorted_chars = sorted(chars, key=lambda c: c["x0"])

    # Build text, inserting spaces at word boundaries
    parts: list[str] = []
    for i, c in enumerate(sorted_chars):
        if i > 0:
            prev_x1 = float(sorted_chars[i - 1]["x1"])
            curr_x0 = float(c["x0"])
            char_width = float(c["x1"]) - curr_x0
            gap = curr_x0 - prev_x1

            # If gap > 30% of character width, it's a word boundary
            # This threshold works across font sizes and types
            if char_width > 0 and gap > char_width * 0.3:
                parts.append(" ")

        parts.append(c["text"])

    text = "".join(parts).strip()
    # Collapse any multiple spaces
    return re.sub(r'\s+', ' ', text).strip()


def _extract_headings_from_chars(all_chars: list[tuple]) -> list[dict]:
    """
    Use pdfplumber font metadata to find heading lines in the PDF.
    (Optimization #1: accepts pre-extracted chars instead of re-opening PDF.)

    Logic:
    1. Use the pre-extracted characters with their font size and font name.
    2. Find the most common font size (= body text size).
    3. Lines whose characters are larger than body size OR have a bold font → headings.

    Args:
        all_chars: List of (page_index, char_dict) tuples from _parse_pdf()

    Returns:
        List of dicts: [{"text": "Technical Skills", "page": 0, "top": 120.5}, ...]
        Sorted by page number then vertical position (top).
    """
    if not all_chars:
        return []

    # ── Step 1: Find the most common (body) font size ──────────
    font_sizes = [char["size"] for _, char in all_chars]
    size_counter = Counter(round(float(s), 1) for s in font_sizes)
    body_font_size = size_counter.most_common(1)[0][0]

    # ── Step 2: Group characters into lines by (page, top position) ──
    # Characters on the same line share a similar "top" value.
    # We round to 0 decimals to group characters on the same baseline.
    lines: dict[tuple, list] = {}  # key: (page_idx, rounded_top) → list of char dicts
    for page_idx, char in all_chars:
        line_key = (page_idx, round(char["top"], 0))
        if line_key not in lines:
            lines[line_key] = []
        lines[line_key].append(char)

    # ── Step 3: Identify heading lines ─────────────────────────
    headings: list[dict] = []

    for (page_idx, top), chars in lines.items():
        # Build the line text with proper word spacing
        line_text = _build_line_text(chars)

        # Skip empty or very short lines (likely noise)
        if len(line_text) < 2:
            continue

        # Skip lines that are too long to be a heading (>60 chars)
        if len(line_text) > 60:
            continue

        # Check if this line's font is larger than body text
        avg_size = sum(c["size"] for c in chars) / len(chars)
        is_larger = round(float(avg_size), 1) > body_font_size

        # Check if font is bold (font name usually contains "Bold" or "bold")
        font_names = set(c.get("fontname", "") for c in chars)
        is_bold = any("bold" in fn.lower() for fn in font_names)

        if is_larger or is_bold:
            headings.append({
                "text": line_text,
                "page": page_idx,
                "top": top,
            })

    # Sort by page, then by vertical position (top of page → bottom)
    headings.sort(key=lambda h: (h["page"], h["top"]))

    return headings


def extract_sections(pdf_bytes: bytes) -> dict[str, str]:
    """
    Extract labeled sections from a resume PDF using font metadata + dictionary matching.
    (Optimization #1: opens PDF only ONCE via _parse_pdf.)

    Process:
    1. Open PDF once — extract both full text AND character metadata.
    2. Detect headings using font metadata (larger/bolder than body text).
    3. Classify each heading to a canonical section name (skills, experience, etc.).
    4. Split the full text between headings to get section content.

    Edge cases:
    - No headings detected → returns {"full_text": <entire resume text>}
    - Unrecognized heading → stored as "other" (ignored during matching)
    - Missing section → simply not present in the output dict

    Args:
        pdf_bytes: Raw bytes of the uploaded PDF file

    Returns:
        Dictionary of {section_name: section_text}, e.g.:
        {"skills": "JavaScript, React...", "experience": "SWE at XYZ..."}
    """
    # Open PDF ONCE — get both text and char metadata (Optimization #1)
    full_text, all_chars = _parse_pdf(pdf_bytes)

    # Validate text
    if not full_text or len(full_text.strip()) < 50:
        raise ValueError(
            "Could not extract meaningful text from this PDF. "
            "It may be a scanned image — please upload a text-based PDF."
        )

    # Detect headings from pre-extracted character metadata
    headings = _extract_headings_from_chars(all_chars)

    # ── Edge case: No headings found → fallback to full text ───
    if not headings:
        return {"full_text": full_text}

    # ── Split text between headings ────────────────────────────
    # Strategy: find each heading in the full text, then slice between them.
    sections: dict[str, str] = {}
    full_text_lower = full_text.lower()

    # Find the position of each heading in the full text
    heading_positions: list[tuple] = []  # (start_index, heading_text, section_name)

    for heading in headings:
        heading_text_clean = heading["text"].strip()
        heading_lower = heading_text_clean.lower()

        # Classify this heading to a canonical section name
        section_name = _classify_heading(heading_lower)

        # Skip "other" headings — these are sub-headings (job titles, dates,
        # project names) that shouldn't split the document into sections.
        # Only recognized section headings should act as section dividers.
        if section_name == "other":
            continue

        # Find where this heading appears in the full text
        # Try exact match first
        pos = full_text_lower.find(heading_lower)

        # If exact match fails (e.g., different spacing in extract_text output),
        # try flexible regex: match the words with optional whitespace between them
        if pos == -1:
            words = heading_lower.split()
            if len(words) > 1:
                pattern = r'\s+'.join(re.escape(w) for w in words)
                match = re.search(pattern, full_text_lower)
                if match:
                    pos = match.start()
                    # Use the actual matched text for correct slicing
                    heading_text_clean = full_text[pos:match.end()]

        if pos != -1:
            heading_positions.append((pos, heading_text_clean, section_name))

    # Sort by position in text (should already be ordered, but ensure it)
    heading_positions.sort(key=lambda x: x[0])

    if not heading_positions:
        # Headings were detected by font but not found in extracted text
        return {"full_text": full_text}

    # Extract text between consecutive headings
    for i, (pos, heading_text, section_name_raw) in enumerate(heading_positions):
        section_name_str: str = str(section_name_raw)

        # Content starts after the heading text
        content_start: int = pos + len(heading_text)

        # Content ends at the start of the next heading (or end of text)
        if i + 1 < len(heading_positions):
            content_end: int = heading_positions[i + 1][0]
        else:
            content_end = len(full_text)

        section_content = full_text[content_start:content_end].strip()

        # Clean up: remove leading colons, dashes, pipes that sometimes follow headings
        section_content = _RE_LEADING_PUNCTUATION.sub('', section_content)

        if section_content:  # Only add non-empty sections
            # If the same section appears twice (e.g., two "experience" headings),
            # concatenate the content
            if section_name_str in sections:
                sections[section_name_str] += "\n" + section_content
            else:
                sections[section_name_str] = section_content

    # If no sections were successfully extracted, fallback
    if not sections:
        return {"full_text": full_text}

    return sections

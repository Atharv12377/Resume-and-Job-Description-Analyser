/**
 * /api/ai-insights — Vercel Serverless Function
 * 
 * Proxies AI resume analysis through Groq's API (Llama 3.3 70B).
 * The GROQ_API_KEY is stored in Vercel Environment Variables (never exposed to browser).
 * 
 * Flow: Frontend → Vercel serverless → Groq API → Response
 */

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

function buildPrompt(data) {
  const overallScore = data.overall_score || 0;
  const sectionScores = data.section_scores || {};
  const matchedSkills = data.matched_skills || [];
  const missingSkills = data.missing_skills || [];
  const skillCoverage = data.skill_coverage_percent || 0;
  const resumeSections = data.resume_sections_detected || [];
  const jdFields = data.jd_fields || {};

  const matchedStr = matchedSkills
    .map(s => (typeof s === 'object' ? s.skill : s))
    .join(', ') || 'None';

  const missingList = missingSkills.map(s => {
    if (typeof s === 'object') {
      const related = s.related_match;
      return related ? `${s.skill} (related to: ${related})` : s.skill;
    }
    return s;
  });
  const missingStr = missingList.join(', ') || 'None';

  const sectionScoresStr = Object.entries(sectionScores)
    .map(([section, score]) => `  - ${section}: ${Number(score).toFixed(1)}%`)
    .join('\n') || '  No section scores available.';

  const jdParts = [];
  if (jdFields.skills) jdParts.push(`  Required Skills: ${jdFields.skills}`);
  if (jdFields.experience) jdParts.push(`  Experience: ${jdFields.experience}`);
  if (jdFields.education) jdParts.push(`  Education: ${jdFields.education}`);
  if (jdFields.responsibilities) jdParts.push(`  Responsibilities: ${jdFields.responsibilities}`);
  const jdStr = jdParts.join('\n') || '  No JD details provided.';

  return `You are a senior career advisor and ATS (Applicant Tracking System) expert.

A candidate's resume has been analyzed against a job description using AI-powered semantic matching. Below are the results. Based on this data, provide specific, actionable advice.

═══════════════════════════════════════
ANALYSIS RESULTS
═══════════════════════════════════════

Overall Match Score: ${overallScore.toFixed(1)}/100
Skill Coverage: ${skillCoverage.toFixed(1)}%

Section-wise Scores:
${sectionScoresStr}

Matched Skills (found in resume): ${matchedStr}
Missing Skills (NOT found in resume): ${missingStr}

Resume Sections Detected: ${resumeSections.length > 0 ? resumeSections.join(', ') : 'Unknown'}

Job Description Requirements:
${jdStr}

═══════════════════════════════════════
YOUR TASK
═══════════════════════════════════════

Analyze the above data and respond with a JSON object containing exactly these 6 keys. Each key should have a list of 3-5 concise, specific bullet points (strings). Do NOT use generic advice — tailor every point to the actual skills, scores, and gaps shown above.

{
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
  ],
  "skill_gap_roadmap": [
    "A step-by-step learning roadmap to close the skill gap. Each bullet should be a phase like: 'Week 1-2: Learn X using Y resource — this fills the gap for [specific missing skill]'. Order from highest priority to lowest. Be specific about resources, courses, or projects."
  ],
  "resume_roast": [
    "A brutally honest, witty, and slightly sarcastic critique of this resume. Be savage but constructive — roast the weak points, missing skills, and bad scores with humor. Think of it like a comedy roast but for resumes. Each bullet should sting but also teach something."
  ]
}

RULES:
1. Return ONLY the JSON object — no markdown, no explanation, no code fences.
2. Each bullet point should be 1-2 sentences max.
3. Reference specific skills, scores, and sections from the data above.
4. If a category has fewer than 3 relevant points, still include at least 2.
5. Be direct and practical — the candidate should be able to act on every point immediately.
6. For skill_gap_roadmap, structure as a timeline (Week 1-2, Week 3-4, etc.).
7. For resume_roast, be funny and savage but ultimately helpful.`;
}

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ detail: 'Method not allowed' });
  }

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const GROQ_API_KEY = process.env.GROQ_API_KEY;
  if (!GROQ_API_KEY) {
    return res.status(500).json({ detail: 'GROQ_API_KEY not configured in Vercel environment variables.' });
  }

  try {
    const prompt = buildPrompt(req.body);

    const groqRes = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: 'You are a career advisor AI. Always respond with valid JSON only — no markdown, no explanation.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 1024,
        response_format: { type: 'json_object' },
      }),
    });

    if (!groqRes.ok) {
      const errorData = await groqRes.json().catch(() => ({}));
      const errorMsg = errorData?.error?.message || `Groq API returned ${groqRes.status}`;
      // Never leak the API key
      const safeMsg = GROQ_API_KEY ? errorMsg.replace(GROQ_API_KEY, '***REDACTED***') : errorMsg;
      return res.status(502).json({ detail: `AI API error: ${safeMsg}` });
    }

    const data = await groqRes.json();
    let rawText = data?.choices?.[0]?.message?.content;

    if (!rawText) {
      return res.status(502).json({ detail: 'Unexpected API response format.' });
    }

    // Strip code fences if present
    let cleaned = rawText.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    }

    const insights = JSON.parse(cleaned);

    // Ensure all 4 keys exist
    const expectedKeys = ['resume_gaps', 'learn_immediately', 'additional_improvements', 'ats_tips', 'skill_gap_roadmap', 'resume_roast'];
    for (const key of expectedKeys) {
      if (!insights[key]) {
        insights[key] = ['No specific recommendations for this category.'];
      }
    }

    return res.status(200).json(insights);

  } catch (err) {
    let safeError = err.message || 'Unknown error';
    const key = process.env.GROQ_API_KEY;
    if (key) safeError = safeError.replace(key, '***REDACTED***');
    return res.status(500).json({ detail: `AI insights error: ${safeError}` });
  }
}

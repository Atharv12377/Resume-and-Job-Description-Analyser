import { Award, CheckCircle2, XCircle, RotateCcw, ChevronDown, ChevronUp, BarChart3, UserCheck, Sparkles, TrendingUp, AlertTriangle, Zap, BookOpen, Lightbulb, FileSearch, Loader2, Map, Flame } from 'lucide-react';
import { useState } from 'react';
import { getAIInsights } from '../services/api';

export default function ResultsStep({ results, jdData, onStartOver }) {
  const [expandedRow, setExpandedRow] = useState(0);

  // AI Insights state — per candidate (keyed by index)
  const [insightsData, setInsightsData] = useState({});   // { [idx]: {...} }
  const [insightsLoading, setInsightsLoading] = useState({}); // { [idx]: true/false }
  const [insightsError, setInsightsError] = useState({});     // { [idx]: "error msg" }

  if (!results || !results.rankings || results.rankings.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">No results data available.</p>
        <button onClick={onStartOver} className="mt-4 text-indigo-600 underline">Start Over</button>
      </div>
    );
  }

  const topCandidate = results.rankings[0];

  // ── AI Insights handler (on-demand, per candidate) ──────────
  const handleGetInsights = async (candidate, idx) => {
    // Don't re-fetch if already loaded
    if (insightsData[idx]) return;

    setInsightsLoading(prev => ({ ...prev, [idx]: true }));
    setInsightsError(prev => ({ ...prev, [idx]: null }));

    try {
      const payload = {
        overall_score: candidate.overall_score || 0,
        section_scores: candidate.section_scores || {},
        matched_skills: candidate.matched_skills || [],
        missing_skills: candidate.missing_skills || [],
        skill_coverage_percent: candidate.skill_coverage_percent || 0,
        resume_sections_detected: candidate.resume_sections_detected || [],
        jd_fields: {
          skills: jdData?.skills || '',
          experience: jdData?.experience || '',
          education: jdData?.education || '',
          responsibilities: jdData?.responsibilities || '',
        },
      };

      const data = await getAIInsights(payload);
      setInsightsData(prev => ({ ...prev, [idx]: data }));
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'Failed to generate insights.';
      setInsightsError(prev => ({ ...prev, [idx]: msg }));
    } finally {
      setInsightsLoading(prev => ({ ...prev, [idx]: false }));
    }
  };

  // ── Insight section config ──────────────────────────────────
  const insightSections = [
    { key: 'resume_gaps', label: 'Resume Gaps', icon: FileSearch, color: 'text-red-500', bg: 'bg-red-50', border: 'border-red-100' },
    { key: 'learn_immediately', label: 'Learn Immediately', icon: Zap, color: 'text-amber-500', bg: 'bg-amber-50', border: 'border-amber-100' },
    { key: 'additional_improvements', label: 'Additional Improvements', icon: Lightbulb, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-blue-100' },
    { key: 'ats_tips', label: 'ATS Optimization Tips', icon: BookOpen, color: 'text-green-500', bg: 'bg-green-50', border: 'border-green-100' },
    { key: 'skill_gap_roadmap', label: 'Skill Gap Roadmap', icon: Map, color: 'text-purple-500', bg: 'bg-purple-50', border: 'border-purple-100' },
    { key: 'resume_roast', label: 'Resume Roast 🔥', icon: Flame, color: 'text-orange-500', bg: 'bg-orange-50', border: 'border-orange-100' },
  ];

  return (
    <div className="animate-in fade-in duration-500">
      
      {/* Top Summary Dashboard */}
      <div className="bg-indigo-900 rounded-t-3xl p-8 lg:p-10 text-white relative overflow-hidden">
        {/* Decorative background elements */}
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 rounded-full bg-white opacity-5 blur-3xl"></div>
        <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-blue-400 opacity-10 blur-3xl"></div>
        
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <h2 className="text-3xl font-bold flex items-center gap-3">
              <Sparkles className="text-indigo-400" />
              Analysis Complete
            </h2>
            <p className="text-indigo-200 mt-2 text-lg">We processed {results.total_resumes} resume{results.total_resumes !== 1 ? 's' : ''} against your criteria.</p>
          </div>

          <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10">
            <div className="text-center px-4 border-r border-white/20">
              <p className="text-indigo-200 text-sm font-medium mb-1">Top Match</p>
              <p className="text-3xl font-extrabold text-green-400">{topCandidate.overall_score?.toFixed(1)}</p>
            </div>
            <div className="text-center px-4">
              <p className="text-indigo-200 text-sm font-medium mb-1">Coverage</p>
              <p className="text-3xl font-extrabold text-white">{topCandidate.skill_coverage_percent?.toFixed(0)}%</p>
            </div>
          </div>
        </div>
      </div>

      <div className="p-8 lg:p-10 bg-slate-50 rounded-b-3xl">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-bold text-slate-900">Ranked Candidates</h3>
          <button
            onClick={onStartOver}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 rounded-lg font-medium transition-colors border border-slate-200 shadow-sm text-sm"
          >
            <RotateCcw size={16} /> New Analysis
          </button>
        </div>

        <div className="space-y-4">
          {results.rankings.map((candidate, idx) => {
            const isExpanded = expandedRow === idx;
            const scoreColor =
              candidate.overall_score >= 80 ? 'text-green-600 bg-green-50 border-green-200' :
                candidate.overall_score >= 60 ? 'text-amber-600 bg-amber-50 border-amber-200' :
                  'text-red-600 bg-red-50 border-red-200';

            const scoreBarColor =
              candidate.overall_score >= 80 ? 'bg-green-500' :
                candidate.overall_score >= 60 ? 'bg-amber-500' :
                  'bg-red-500';

            // Generate Insights
            const strengths = candidate.matched_skills?.slice(0, 3).map(s => typeof s === 'object' ? s.skill : s) || [];
            const gaps = candidate.missing_skills?.slice(0, 2).map(s => typeof s === 'object' ? s.skill : s) || [];

            // AI Insights state for this candidate
            const candidateInsights = insightsData[idx];
            const isLoadingInsights = insightsLoading[idx];
            const insightError = insightsError[idx];

            return (
              <div
                key={idx}
                className={`bg-white rounded-2xl overflow-hidden transition-all duration-300 border ${isExpanded ? 'border-indigo-300 shadow-lg shadow-indigo-100/50 ring-1 ring-indigo-50' : 'border-slate-200 hover:border-indigo-200 hover:shadow-md'}`}
              >
                {/* Card Header (Always visible) */}
                <div
                  className={`p-6 flex flex-col md:flex-row md:items-center gap-4 cursor-pointer ${isExpanded ? 'bg-indigo-50/30' : 'bg-white'}`}
                  onClick={() => setExpandedRow(isExpanded ? -1 : idx)}
                >
                  <div className="flex items-center gap-4 flex-grow min-w-0">
                    <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center text-xl font-bold border-2
                      ${idx === 0 ? 'bg-gradient-to-br from-amber-200 to-yellow-400 text-yellow-900 border-yellow-200 shadow-sm' : 
                      'bg-slate-100 text-slate-500 border-slate-200'}`}>
                      #{candidate.rank}
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-xl font-bold text-slate-900 truncate">
                        {candidate.filename}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-sm text-slate-500 font-medium">
                        <span className="flex items-center gap-1"><Award size={14} className="text-indigo-400" /> Skill Match: {candidate.skill_coverage_percent?.toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-6 mt-4 md:mt-0">
                    <div className="text-right">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Score</p>
                      <div className={`text-2xl font-extrabold px-4 py-1 rounded-xl border ${scoreColor}`}>
                        {candidate.overall_score ? candidate.overall_score.toFixed(1) : 'N/A'}
                      </div>
                    </div>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${isExpanded ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                      {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </div>
                  </div>
                </div>

                {/* Card Body (Expanded) */}
                <div className={`transition-all duration-500 ease-in-out overflow-hidden ${isExpanded ? 'max-h-[4000px] opacity-100' : 'max-h-0 opacity-0'}`}>
                  <div className="p-6 md:p-8 border-t border-slate-100">
                    {candidate.error ? (
                      <div className="p-4 bg-red-50 border border-red-100 text-red-700 rounded-xl flex items-center gap-3">
                        <AlertTriangle size={20} />
                        <span className="font-medium">Error processing resume: {candidate.error}</span>
                      </div>
                    ) : (
                      <div className="space-y-8">
                        <div className="grid lg:grid-cols-2 gap-10">

                          {/* Left Column: Skills & Insights */}
                          <div className="space-y-8">
                            
                            {/* Quick Insights (existing) */}
                            <div className="bg-indigo-50/50 rounded-2xl p-6 border border-indigo-100">
                              <h4 className="text-sm font-bold text-indigo-900 uppercase tracking-wider mb-4 flex items-center gap-2">
                                <Sparkles size={16} className="text-indigo-500" /> Quick Insights
                              </h4>
                              <div className="space-y-3">
                                {strengths.length > 0 && (
                                  <div className="flex items-start gap-2">
                                    <TrendingUp size={16} className="text-green-500 mt-0.5 flex-shrink-0" />
                                    <p className="text-sm text-slate-700"><strong>Strengths:</strong> Strong match for <span className="text-slate-900 font-medium">{strengths.join(', ')}</span>.</p>
                                  </div>
                                )}
                                {gaps.length > 0 && (
                                  <div className="flex items-start gap-2">
                                    <AlertTriangle size={16} className="text-amber-500 mt-0.5 flex-shrink-0" />
                                    <p className="text-sm text-slate-700"><strong>Gaps:</strong> Lacks explicit experience with <span className="text-slate-900 font-medium">{gaps.join(', ')}</span>.</p>
                                  </div>
                                )}
                                {strengths.length === 0 && gaps.length === 0 && (
                                  <p className="text-sm text-slate-500 italic">No specific insights generated.</p>
                                )}
                              </div>
                            </div>

                            {/* Skills Pills */}
                            <div>
                              <div className="mb-6">
                                <p className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                                  <CheckCircle2 size={16} className="text-green-500" /> Matched Skills
                                  <span className="bg-green-100 text-green-700 py-0.5 px-2 rounded-full text-xs">{candidate.matched_skills?.length || 0}</span>
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {candidate.matched_skills?.length > 0 ? candidate.matched_skills.map((skillItem, i) => (
                                    <span key={i} className="px-3 py-1.5 bg-green-50 border border-green-200 text-green-800 rounded-lg text-sm font-medium shadow-sm">
                                      {typeof skillItem === 'object' ? skillItem.skill : skillItem}
                                    </span>
                                  )) : <span className="text-sm text-slate-400 italic">No skills matched.</span>}
                                </div>
                              </div>

                              <div>
                                <p className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                                  <XCircle size={16} className="text-red-500" /> Missing & Related Skills
                                  <span className="bg-red-100 text-red-700 py-0.5 px-2 rounded-full text-xs">{candidate.missing_skills?.length || 0}</span>
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {candidate.missing_skills?.length > 0 ? candidate.missing_skills.map((skillItem, i) => {
                                    const skill = typeof skillItem === 'object' ? skillItem.skill : skillItem;
                                    const relatedMatch = typeof skillItem === 'object' ? skillItem.related_match : null;
                                    
                                    return relatedMatch ? (
                                      <span key={i} className="px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-lg text-sm font-medium shadow-sm" title={`Candidate likely knows this — related to ${relatedMatch}`}>
                                        {skill} <span className="text-amber-500 ml-1">↔ {relatedMatch}</span>
                                      </span>
                                    ) : (
                                      <span key={i} className="px-3 py-1.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm font-medium shadow-sm">
                                        {skill}
                                      </span>
                                    );
                                  }) : <span className="text-sm text-slate-400 italic">No missing skills!</span>}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Right Column: Sections & Breakdown */}
                          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm h-fit">
                            <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-6 flex items-center gap-2 border-b border-slate-100 pb-4">
                              <BarChart3 size={16} className="text-indigo-500" /> Score Breakdown
                            </h4>

                            {candidate.section_scores && Object.keys(candidate.section_scores).length > 0 ? (
                              <div className="space-y-5">
                                {Object.entries(candidate.section_scores).map(([section, score]) => (
                                  <div key={section} className="group">
                                    <div className="flex justify-between text-sm mb-1.5">
                                      <span className="capitalize font-semibold text-slate-700">{section}</span>
                                      <span className="font-bold text-slate-900">{Number(score).toFixed(0)}%</span>
                                    </div>
                                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all duration-1000 ease-out ${score >= 80 ? 'bg-green-500' : score >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                                        style={{ width: isExpanded ? `${Math.max(Math.min(score, 100), 2)}%` : '0%' }}
                                      ></div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-slate-500 italic">No section scores available.</p>
                            )}

                            <div className="mt-8 pt-6 border-t border-slate-100">
                              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <UserCheck size={14} /> Detected Resume Sections
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {candidate.resume_sections_detected?.map((sec, i) => (
                                  <span key={i} className="px-2.5 py-1 bg-slate-100 text-slate-600 border border-slate-200 rounded-md text-xs font-medium capitalize">
                                    {sec}
                                  </span>
                                ))}
                              </div>
                            </div>

                          </div>
                        </div>

                        {/* ── AI Insights Section (On-Demand) ──────────── */}
                        <div className="border-t border-slate-100 pt-6">
                          {!candidateInsights && !isLoadingInsights && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleGetInsights(candidate, idx);
                              }}
                              className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-2xl font-bold text-base transition-all duration-300 shadow-lg shadow-indigo-200/50 hover:shadow-xl hover:shadow-indigo-300/50 hover:-translate-y-0.5 active:translate-y-0"
                            >
                              <Sparkles size={20} />
                              Generate AI Insights
                              <span className="text-xs font-normal opacity-75 ml-1">Powered by Groq</span>
                            </button>
                          )}

                          {isLoadingInsights && (
                            <div className="flex flex-col items-center justify-center py-10 gap-4">
                              <div className="relative">
                                <div className="w-14 h-14 rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-200/50">
                                  <Loader2 size={24} className="text-white animate-spin" />
                                </div>
                                <div className="absolute -inset-2 rounded-full bg-indigo-400/20 animate-ping"></div>
                              </div>
                              <div className="text-center">
                                <p className="text-sm font-bold text-slate-700">Generating AI Insights...</p>
                                <p className="text-xs text-slate-400 mt-1">Analyzing your resume with Gemini AI</p>
                              </div>
                            </div>
                          )}

                          {insightError && (
                            <div className="p-4 bg-red-50 border border-red-100 text-red-700 rounded-xl flex items-start gap-3">
                              <AlertTriangle size={18} className="mt-0.5 flex-shrink-0" />
                              <div>
                                <p className="font-medium text-sm">Failed to generate insights</p>
                                <p className="text-xs text-red-500 mt-1">{insightError}</p>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInsightsError(prev => ({ ...prev, [idx]: null }));
                                    handleGetInsights(candidate, idx);
                                  }}
                                  className="text-xs text-red-600 underline mt-2 hover:text-red-800"
                                >
                                  Try again
                                </button>
                              </div>
                            </div>
                          )}

                          {candidateInsights && (
                            <div className="space-y-4">
                              <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                <Sparkles size={16} className="text-violet-500" /> AI-Powered Insights
                                <span className="text-xs font-normal text-slate-400 normal-case ml-2">by Groq</span>
                              </h4>
                              <div className="grid md:grid-cols-2 gap-4">
                                {insightSections.map(({ key, label, icon: Icon, color, bg, border }) => (
                                  <div key={key} className={`${bg} rounded-xl p-5 border ${border}`}>
                                    <h5 className={`text-sm font-bold ${color} mb-3 flex items-center gap-2`}>
                                      <Icon size={16} /> {label}
                                    </h5>
                                    <ul className="space-y-2">
                                      {(candidateInsights[key] || []).map((point, i) => (
                                        <li key={i} className="text-sm text-slate-700 leading-relaxed flex items-start gap-2">
                                          <span className={`mt-1.5 w-1.5 h-1.5 rounded-full ${color.replace('text-', 'bg-')} flex-shrink-0`}></span>
                                          {point}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

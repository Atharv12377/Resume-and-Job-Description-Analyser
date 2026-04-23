import { Award, CheckCircle2, XCircle, RotateCcw, ChevronDown, ChevronUp, BarChart3, UserCheck, Search } from 'lucide-react';
import { useState } from 'react';

export default function ResultsStep({ results, onStartOver }) {
  const [expandedRow, setExpandedRow] = useState(0);

  if (!results || !results.rankings) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">No results data available.</p>
        <button onClick={onStartOver} className="mt-4 text-blue-600 underline">Start Over</button>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in duration-300">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Award className="text-blue-600" />
            Candidate Rankings
          </h2>
          <p className="text-slate-500 text-sm mt-1">Processed {results.total_resumes} resume{results.total_resumes !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={onStartOver}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors text-sm"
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

          return (
            <div
              key={idx}
              className={`border rounded-xl overflow-hidden transition-all duration-300 ${isExpanded ? 'border-blue-200 shadow-md ring-1 ring-blue-50' : 'border-slate-200 hover:border-blue-100 hover:shadow-sm'}`}
            >
              {/* Card Header (Always visible) */}
              <div
                className={`p-5 flex items-center gap-4 cursor-pointer ${isExpanded ? 'bg-blue-50/30' : 'bg-white'}`}
                onClick={() => setExpandedRow(isExpanded ? -1 : idx)}
              >
                <div className="flex-shrink-0 w-10 h-10 bg-slate-100 text-slate-600 font-bold rounded-full flex items-center justify-center text-lg">
                  #{candidate.rank}
                </div>

                <div className="flex-grow min-w-0">
                  <h3 className="text-lg font-semibold text-slate-900 truncate">
                    {candidate.filename}
                  </h3>
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Search size={12} /> Skill Coverage Percentage: {candidate.skill_coverage_percent?.toFixed(0)}%</span>
                  </div>
                </div>

                <div className="flex-shrink-0 flex items-center gap-4">
                  <div className="text-right">
                    <div className={`text-xl font-bold px-3 py-1 rounded-lg border ${scoreColor}`}>
                      {candidate.overall_score ? candidate.overall_score.toFixed(1) : 'N/A'}
                    </div>
                  </div>
                  <div className="text-slate-400">
                    {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </div>
                </div>
              </div>

              {/* Card Body (Expanded) */}
              {isExpanded && (
                <div className="p-6 pt-2 bg-white border-t border-slate-100">
                  {candidate.error ? (
                    <div className="p-4 bg-red-50 text-red-600 rounded-lg text-sm">
                      Error processing resume: {candidate.error}
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-8 mt-4">

                      {/* Left Column: Skills */}
                      <div>
                        <h4 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                          <CheckCircle2 size={16} className="text-slate-400" /> Skill Analysis
                        </h4>

                        <div className="mb-4">
                          <p className="text-xs font-semibold text-green-600 uppercase mb-2 flex items-center gap-1">
                            <CheckCircle2 size={14} /> Matched Skills ({candidate.matched_skills?.length || 0})
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {candidate.matched_skills?.length > 0 ? candidate.matched_skills.map((skillItem, i) => (
                              <span key={i} className="px-2.5 py-1 bg-green-50 border border-green-100 text-green-700 rounded-md text-xs font-medium">
                                {typeof skillItem === 'object' ? skillItem.skill : skillItem}
                              </span>
                            )) : <span className="text-sm text-slate-400">No skills matched.</span>}
                          </div>
                        </div>

                        <div>
                          <p className="text-xs font-semibold text-red-500 uppercase mb-2 flex items-center gap-1">
                            <XCircle size={14} /> Missing Skills ({candidate.missing_skills?.length || 0})
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {candidate.missing_skills?.length > 0 ? candidate.missing_skills.map((skillItem, i) => {
                              const skill = typeof skillItem === 'object' ? skillItem.skill : skillItem;
                              const relatedMatch = typeof skillItem === 'object' ? skillItem.related_match : null;
                              
                              return relatedMatch ? (
                                <span key={i} className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-700 rounded-md text-xs font-medium" title={`Candidate likely knows this — related to ${relatedMatch}`}>
                                  {skill} <span className="text-amber-400">↔ {relatedMatch}</span>
                                </span>
                              ) : (
                                <span key={i} className="px-2.5 py-1 bg-red-50 border border-red-100 text-red-600 rounded-md text-xs font-medium">
                                  {skill}
                                </span>
                              );
                            }) : <span className="text-sm text-slate-400">No missing skills!</span>}
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Sections & Breakdown */}
                      <div>
                        <h4 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                          <BarChart3 size={16} className="text-slate-400" /> Section Breakdown
                        </h4>

                        {candidate.section_scores && Object.keys(candidate.section_scores).length > 0 ? (
                          <div className="space-y-3">
                            {Object.entries(candidate.section_scores).map(([section, score]) => (
                              <div key={section}>
                                <div className="flex justify-between text-sm mb-1">
                                  <span className="capitalize font-medium text-slate-600">{section}</span>
                                  <span className="font-semibold text-slate-900">{Number(score).toFixed(0)}%</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-1.5">
                                  <div
                                    className={`h-1.5 rounded-full ${score >= 70 ? 'bg-blue-500' : 'bg-slate-400'}`}
                                    style={{ width: `${Math.max(Math.min(score, 100), 2)}%` }}
                                  ></div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-500">No section scores available.</p>
                        )}

                        <div className="mt-6 pt-4 border-t border-slate-100">
                          <p className="text-xs font-semibold text-slate-500 uppercase mb-2 flex items-center gap-1">
                            <UserCheck size={14} /> Sections Found
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {candidate.resume_sections_detected?.map((sec, i) => (
                              <span key={i} className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-xs capitalize">
                                {sec}
                              </span>
                            ))}
                          </div>
                        </div>

                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

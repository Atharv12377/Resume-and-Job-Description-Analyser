import { useState } from 'react';
import { Briefcase, ArrowLeft, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { analyzeBatch } from '../services/api';

export default function JdFormStep({ jdData, setJdData, files, onBack, onResults }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setJdData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!jdData.skills && !jdData.experience && !jdData.education && !jdData.responsibilities) {
      setError('At least one JD field (besides Role Title) must be provided.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await analyzeBatch(files, jdData);
      onResults(response);
    } catch (err) {
      console.error('API Error:', err);
      setError(err.response?.data?.detail || 'An error occurred during analysis.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-in fade-in duration-500 p-8 lg:p-12">
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-slate-900 mb-2">Define Job Criteria</h2>
        <p className="text-slate-500 text-lg">Tell us what you are looking for so our AI can accurately rank the candidates.</p>
      </div>

      {error && (
        <div className="mb-8 p-4 bg-red-50 border border-red-100 text-red-700 rounded-xl flex items-center gap-3 shadow-sm animate-in slide-in-from-top-2">
          <AlertCircle className="flex-shrink-0" size={20} />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-10">
        
        {/* Section 1: Role Info */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-6 pb-4 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Briefcase size={18} />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Role Information</h3>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Role Title
            </label>
            <input
              type="text"
              name="roleTitle"
              value={jdData.roleTitle}
              onChange={handleChange}
              placeholder="e.g. Senior Frontend Engineer"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-slate-50 hover:bg-slate-100 focus:bg-white"
            />
            <p className="text-xs text-slate-500 mt-2">Optional but helpful for context.</p>
          </div>
        </div>

        {/* Section 2: Requirements */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-6 opacity-5 pointer-events-none">
            <Sparkles size={120} />
          </div>

          <div className="flex items-center gap-2 mb-6 pb-4 border-b border-slate-100 relative z-10">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Sparkles size={18} />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Key Requirements</h3>
          </div>

          <div className="space-y-6 relative z-10">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-semibold text-slate-700">
                  Skills Required <span className="text-red-500">*</span>
                </label>
                <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">Most important</span>
              </div>
              <textarea
                name="skills"
                value={jdData.skills}
                onChange={handleChange}
                placeholder="e.g. React, TypeScript, Node.js, state management, team leadership..."
                rows={3}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-slate-50 hover:bg-slate-100 focus:bg-white resize-none"
              />
              <div className="flex justify-between items-center mt-2">
                <p className="text-xs text-slate-500">Separate skills with commas for best results.</p>
                <p className={`text-xs font-medium ${jdData.skills.length > 5 ? 'text-indigo-600' : 'text-slate-400'}`}>
                  {jdData.skills.length} chars
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Experience Required
                </label>
                <input
                  type="text"
                  name="experience"
                  value={jdData.experience}
                  onChange={handleChange}
                  placeholder="e.g. 5+ years in frontend development"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-slate-50 hover:bg-slate-100 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Education Required
                </label>
                <input
                  type="text"
                  name="education"
                  value={jdData.education}
                  onChange={handleChange}
                  placeholder="e.g. Bachelor's in CS or equivalent"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-slate-50 hover:bg-slate-100 focus:bg-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Responsibilities */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Key Responsibilities & Projects
          </label>
          <textarea
            name="responsibilities"
            value={jdData.responsibilities}
            onChange={handleChange}
            placeholder="Describe the main projects or day-to-day responsibilities. Our semantic engine will match these against candidate experiences."
            rows={4}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-slate-50 hover:bg-slate-100 focus:bg-white resize-none"
          />
        </div>

        {/* Action Buttons */}
        <div className="pt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900 transition-colors flex items-center justify-center gap-2"
          >
            <ArrowLeft size={16} /> Back to Upload
          </button>

          <button
            type="submit"
            disabled={loading}
            className={`w-full sm:w-auto font-bold py-4 px-10 rounded-xl transition-all flex items-center justify-center gap-2
              ${loading 
                ? 'bg-slate-100 text-slate-400 cursor-wait' 
                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200 hover:-translate-y-0.5'
              }`}
          >
            {loading ? (
              <>
                <Loader2 size={20} className="animate-spin text-indigo-500" /> 
                <span className="text-indigo-600 font-semibold">Running AI Analysis...</span>
              </>
            ) : (
              <>
                Analyze Candidates <Sparkles size={18} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

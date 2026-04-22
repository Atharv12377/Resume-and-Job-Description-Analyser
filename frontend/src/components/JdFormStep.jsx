import { useState } from 'react';
import { Briefcase, ArrowLeft, Loader2 } from 'lucide-react';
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
    <div className="animate-in fade-in duration-300">
      <div className="flex items-center gap-2 mb-6">
        <Briefcase className="text-blue-600" size={24} />
        <h2 className="text-2xl font-bold text-slate-900">Analysis Criteria</h2>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-100 text-red-700 rounded-xl text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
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
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-slate-50 focus:bg-white"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Skills Required <span className="text-red-500">*</span>
          </label>
          <textarea
            name="skills"
            value={jdData.skills}
            onChange={handleChange}
            placeholder="e.g. React, TypeScript, Node.js, team leadership..."
            rows={3}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-slate-50 focus:bg-white resize-none"
          />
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
              placeholder="e.g. 5+ years"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-slate-50 focus:bg-white"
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
              placeholder="e.g. Bachelor's in CS"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-slate-50 focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Key Responsibilities / Projects
          </label>
          <textarea
            name="responsibilities"
            value={jdData.responsibilities}
            onChange={handleChange}
            placeholder="Describe the main projects or day-to-day responsibilities..."
            rows={4}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all bg-slate-50 focus:bg-white resize-none"
          />
        </div>

        <hr className="border-slate-100 my-8" />

        <div className="flex items-center justify-between mt-8">
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-3 rounded-full border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 transition-colors flex items-center gap-2"
          >
            <ArrowLeft size={16} /> Back
          </button>

          <button
            type="submit"
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 px-8 rounded-full transition-colors flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Analyzing...
              </>
            ) : (
              'Analyze & Rank'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

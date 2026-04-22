import { Link } from 'react-router-dom';
import { ArrowRight, FileText, CheckCircle, Search } from 'lucide-react';

export default function Home() {
  return (
    <div className="flex flex-col items-center">
      {/* Hero Section */}
      <section className="w-full max-w-5xl mx-auto px-6 py-20 text-center flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-600 text-sm font-medium mb-8">
          <Search size={16} />
          Next-gen AI Candidate Screening
        </div>

        <h1 className="text-5xl md:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight mb-6">
          Hire the <span className="text-blue-600">top </span><br />
          without the manual screen.
        </h1>

        <p className="text-xl text-slate-600 max-w-2xl mb-10 leading-relaxed">
          Upload up to 5 resumes and define your criteria. Our AI evaluates each candidate and ranks them based on relevant skills and experience.
        </p>

        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-8 py-4 rounded-full transition-all hover:shadow-lg hover:shadow-blue-200 transform hover:-translate-y-0.5"
        >
          Start Parsing Resumes <ArrowRight size={20} />
        </Link>
      </section>

      {/* Features Section */}
      <section className="w-full bg-white py-20 border-t border-slate-100">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-slate-900 mb-4">Smarter screening, <span className="text-blue-600">better teams.</span></h2>
            <p className="text-slate-500 max-w-xl mx-auto text-lg">
              Leverage pure semantic extraction to match project impact with your actual requirements.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="bg-slate-50 rounded-2xl p-8 border border-slate-100 transition-all hover:shadow-md hover:border-blue-100">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mb-6">
                <Search size={24} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">Deep Semantic Match</h3>
              <p className="text-slate-600 leading-relaxed">
                We go beyond keywords. ResumeIQ understands context, linking a candidate's projects to your required skills.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-slate-50 rounded-2xl p-8 border border-slate-100 transition-all hover:shadow-md hover:border-blue-100">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mb-6">
                <FileText size={24} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">Bulk PDF Processing</h3>
              <p className="text-slate-600 leading-relaxed">
                Drag and drop up to 5 resumes at once. Our engine parses complex multi-column PDFs in seconds.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-slate-50 rounded-2xl p-8 border border-slate-100 transition-all hover:shadow-md hover:border-blue-100">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mb-6">
                <CheckCircle size={24} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">Objective Bias Reduction</h3>
              <p className="text-slate-600 leading-relaxed">
                Candidates are ranked strictly via algorithmic adherence to your job description, ensuring pure merit-based filtering.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

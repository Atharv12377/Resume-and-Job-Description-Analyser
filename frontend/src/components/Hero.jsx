import { Link } from 'react-router-dom';
import { ArrowRight, Play, CheckCircle2 } from 'lucide-react';

export default function Hero() {
  return (
    <section className="relative pt-20 pb-24 lg:pt-32 lg:pb-32 overflow-hidden">
      {/* Background Gradients */}
      <div className="absolute inset-0 bg-slate-50 -z-10" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] opacity-30 pointer-events-none -z-10 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-200 via-white to-transparent" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-8 items-center">
          {/* Left Column: Text Content */}
          <div className="text-left">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-sm font-semibold mb-8 shadow-sm">
              <span className="flex h-2 w-2 rounded-full bg-indigo-600 animate-pulse"></span>
              ResuMatch 2.0 is Live
            </div>

            {/* Headline */}
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight mb-6">
              AI-Powered Resume{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-blue-500">
                Matching in Seconds
              </span>
            </h1>

            {/* Subtext */}
            <p className="text-base md:text-lg text-slate-600 mb-8 leading-relaxed font-light max-w-lg">
              Compare up to 5 resumes with a job description and get ranked results with skill gap insights. Built for modern hiring teams.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-start gap-4 mb-10">
              <Link
                to="/analyze"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-8 py-4 rounded-xl transition-all shadow-lg shadow-indigo-200 hover:shadow-xl hover:-translate-y-0.5 text-lg"
              >
                Analyze Now <ArrowRight size={20} />
              </Link>
              <a
                href="#how-it-works"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-8 py-4 rounded-xl border border-slate-200 transition-all hover:border-slate-300 text-lg shadow-sm"
              >
                <Play size={20} className="text-slate-500" /> View Demo
              </a>
            </div>

            {/* Trust points */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4 text-sm font-medium text-slate-500">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="text-green-500" /> No credit card required
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="text-green-500" /> Instant Analysis
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="text-green-500" /> Secure Processing
              </div>
            </div>
          </div>

          {/* Right Column: Dashboard Preview / Illustration */}
          <div className="relative w-[95%] lg:w-[90%] mx-auto lg:ml-auto mt-10 lg:mt-0">
            <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-blue-400 rounded-[2rem] blur-xl opacity-30"></div>
            <div className="relative rounded-[2rem] bg-white border border-slate-200 shadow-2xl p-2 sm:p-4 overflow-hidden w-full">
              <div className="rounded-xl border border-slate-100 bg-slate-50 aspect-square sm:aspect-video lg:aspect-[4/3] overflow-hidden relative flex flex-col">
                {/* Fake Dashboard Header */}
                <div className="h-10 sm:h-12 border-b border-slate-200 bg-white flex items-center px-3 sm:px-4 gap-2 shrink-0">
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-red-400"></div>
                    <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-amber-400"></div>
                    <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-green-400"></div>
                  </div>
                  <div className="ml-2 sm:ml-4 h-4 sm:h-6 w-32 sm:w-64 bg-slate-100 rounded-md"></div>
                </div>
                {/* Fake Dashboard Content */}
                <div className="flex-1 p-3 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-6 overflow-hidden">
                  <div className="hidden md:flex md:col-span-4 flex-col gap-4">
                    <div className="h-32 bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between shrink-0">
                      <div className="h-4 w-24 bg-slate-100 rounded"></div>
                      <div className="flex items-end justify-between">
                        <div className="h-10 w-20 bg-indigo-100 rounded"></div>
                        <div className="h-12 w-12 rounded-full border-[3px] border-indigo-500 flex items-center justify-center text-xs font-bold text-slate-400">92%</div>
                      </div>
                    </div>
                    <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm p-4 overflow-hidden">
                      <div className="h-4 w-32 bg-slate-100 rounded mb-4"></div>
                      <div className="space-y-3">
                        <div className="h-8 bg-slate-50 rounded"></div>
                        <div className="h-8 bg-slate-50 rounded"></div>
                        <div className="h-8 bg-slate-50 rounded"></div>
                      </div>
                    </div>
                  </div>
                  <div className="col-span-1 md:col-span-8 bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6 overflow-hidden flex flex-col">
                    <div className="flex justify-between items-center mb-6 shrink-0">
                      <div className="h-5 w-32 sm:w-40 bg-slate-100 rounded"></div>
                      <div className="h-8 w-20 sm:w-24 bg-indigo-50 rounded-full"></div>
                    </div>
                    <div className="space-y-4 flex-1 overflow-hidden">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex items-center gap-3 sm:gap-4 p-2 sm:p-3 rounded-lg border border-slate-100">
                          <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-indigo-100 shrink-0"></div>
                          <div className="flex-1 min-w-0">
                            <div className="h-3 sm:h-4 w-24 sm:w-32 bg-slate-200 rounded mb-2"></div>
                            <div className="h-2 sm:h-3 w-32 sm:w-48 bg-slate-100 rounded"></div>
                          </div>
                          <div className="h-5 sm:h-6 w-12 sm:w-16 bg-green-100 rounded-full shrink-0"></div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

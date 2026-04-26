import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Zap, FileText, UserX } from 'lucide-react';

export default function CTA() {
  return (
    <section className="py-24 bg-white relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="relative rounded-[24px] p-8 md:p-16 lg:p-20 text-center overflow-hidden shadow-2xl shadow-indigo-500/20 group">
          {/* Background Gradient */}
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-700"></div>
          
          {/* Subtle glow / floating elements */}
          <div className="absolute top-0 right-0 -mr-32 -mt-32 w-96 h-96 rounded-full bg-white opacity-10 blur-3xl group-hover:opacity-20 transition-opacity duration-1000"></div>
          <div className="absolute bottom-0 left-0 -ml-32 -mb-32 w-96 h-96 rounded-full bg-purple-400 opacity-20 blur-3xl group-hover:opacity-30 transition-opacity duration-1000"></div>

          {/* Floating Badge (Preview Hint) */}
          <div className="hidden lg:flex absolute top-12 left-12 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-3 items-center gap-3 animate-bounce shadow-xl" style={{ animationDuration: '3s' }}>
            <div className="w-10 h-10 rounded-full bg-green-400 flex items-center justify-center text-white font-bold text-sm shadow-inner">#1</div>
            <div className="text-left">
              <div className="text-white text-sm font-bold">Top Match Found</div>
              <div className="text-indigo-100 text-xs">98% Skill Overlap</div>
            </div>
          </div>

          <div className="relative z-10 max-w-3xl mx-auto">
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-white mb-6 tracking-tight leading-tight">
              Screen Smarter. <br className="hidden sm:block" /> Hire Faster.
            </h2>
            <p className="text-indigo-100 text-lg md:text-xl mb-12 font-light leading-relaxed max-w-2xl mx-auto">
              Upload resumes, match with job descriptions, and get ranked candidates with skill gap insights — all in under 10 seconds.
            </p>
            
            {/* CTA Button Wrapper with Glow */}
            <div className="relative inline-block mb-12">
              <div className="absolute -inset-1 bg-white opacity-30 blur-xl rounded-xl group-hover:opacity-50 transition-opacity duration-300"></div>
              <Link
                to="/analyze"
                className="relative flex items-center justify-center gap-2 bg-white text-indigo-700 hover:text-indigo-800 font-bold px-10 py-5 rounded-xl transition-all shadow-xl text-lg transform hover:scale-105 active:scale-95 group/btn"
              >
                Start Free Analysis <ArrowRight size={22} className="group-hover/btn:translate-x-1 transition-transform" />
              </Link>
            </div>

            {/* Trust Indicators */}
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 text-sm font-medium text-indigo-100/90">
              <div className="flex items-center gap-2">
                <UserX size={18} className="text-indigo-300" /> No signup required
              </div>
              <div className="flex items-center gap-2">
                <Zap size={18} className="text-indigo-300" /> Results in &lt; 10 seconds
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-indigo-300" /> Secure processing
              </div>
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-indigo-300" /> Supports PDF resumes
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

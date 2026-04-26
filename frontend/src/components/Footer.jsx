import { Heart } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-slate-900 border-t border-slate-800 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          
          {/* Logo & Copyright */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="bg-indigo-600 text-white p-1.5 rounded-lg">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
              </div>
              <span className="font-extrabold text-xl tracking-tight text-white">
                Resu<span className="text-indigo-400">Match</span>
              </span>
            </div>
            <p className="text-slate-400 text-sm">
              &copy; {new Date().getFullYear()} ResuMatch. All rights reserved.
            </p>
          </div>

          {/* Tech Stack & Trust */}
          <div className="md:text-right">
            <p className="text-slate-300 font-medium mb-3 flex items-center md:justify-end gap-2">
              Built using state-of-the-art NLP models <Heart className="w-4 h-4 text-red-500 fill-current" />
            </p>
            <div className="flex flex-wrap items-center md:justify-end gap-3 text-sm">
              <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                SBERT (all-mpnet-base-v2)
              </span>
              <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                FastAPI
              </span>
              <span className="px-3 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                React
              </span>
            </div>
          </div>
          
        </div>
      </div>
    </footer>
  );
}

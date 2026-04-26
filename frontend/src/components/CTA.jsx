import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function CTA() {
  return (
    <section className="py-24 bg-white relative overflow-hidden">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="bg-indigo-600 rounded-3xl p-8 md:p-16 text-center relative overflow-hidden shadow-2xl shadow-indigo-200">
          {/* Decorative background elements */}
          <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 rounded-full bg-white opacity-10 blur-3xl"></div>
          <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-blue-400 opacity-20 blur-3xl"></div>
          
          <div className="relative z-10 max-w-2xl mx-auto">
            <h2 className="text-3xl md:text-5xl font-bold text-white mb-6">
              Start analyzing resumes now
            </h2>
            <p className="text-indigo-100 text-lg md:text-xl mb-10">
              Join modern teams who have automated their initial screening process and focus on what matters: interviewing the right people.
            </p>
            
            <Link
              to="/analyze"
              className="inline-flex items-center justify-center gap-2 bg-white text-indigo-600 hover:bg-indigo-50 font-bold px-10 py-5 rounded-xl transition-all shadow-lg text-lg transform hover:-translate-y-1"
            >
              Analyze Resume <ArrowRight size={20} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

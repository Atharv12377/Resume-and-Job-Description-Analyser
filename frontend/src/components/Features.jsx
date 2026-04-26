import { Brain, Target, Users, BarChart3, CheckCircle2 } from 'lucide-react';

export default function Features() {
  const features = [
    {
      icon: <Brain className="w-6 h-6 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Smart Matching",
      points: [
        "Understands meaning, not just keywords",
        "Finds hidden skill matches",
        "More accurate candidate ranking"
      ]
    },
    {
      icon: <Target className="w-6 h-6 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Skill Gap Detection",
      points: [
        "Identifies missing skills instantly",
        "Highlights strengths vs weaknesses",
        "Suggests improvement areas"
      ]
    },
    {
      icon: <Users className="w-6 h-6 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Batch Ranking",
      points: [
        "Compare multiple resumes at once",
        "Automatically rank candidates",
        "Save hours of manual screening"
      ]
    },
    {
      icon: <BarChart3 className="w-6 h-6 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Section-wise Analysis",
      points: [
        "Score skills, experience, education separately",
        "Clear breakdown of candidate profile",
        "Easy-to-understand insights"
      ]
    }
  ];

  return (
    <section id="features" className="py-24 bg-slate-50 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-0 inset-x-0 h-40 bg-gradient-to-b from-white to-transparent pointer-events-none"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-4xl md:text-5xl font-extrabold text-slate-900 mb-6 tracking-tight">
            Everything you need to screen faster
          </h2>
          <p className="text-xl text-slate-600 font-light">
            Automate your screening process to identify the best candidates instantly.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((feature, index) => (
            <div 
              key={index} 
              className="group relative p-8 bg-white rounded-[16px] border border-slate-200 shadow-sm hover:shadow-2xl hover:shadow-indigo-500/10 hover:border-indigo-300 transition-all duration-300 hover:scale-[1.03] cursor-pointer overflow-hidden"
            >
              {/* Subtle top gradient glow on hover */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-indigo-500 to-purple-500 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              
              <div className="w-14 h-14 rounded-xl flex items-center justify-center mb-6 bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-100 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300 shadow-inner">
                {feature.icon}
              </div>
              
              <h4 className="text-xl font-bold text-slate-900 mb-5 group-hover:text-indigo-700 transition-colors">
                {feature.title}
              </h4>
              
              <ul className="space-y-3">
                {feature.points.map((point, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-600">
                    <CheckCircle2 className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

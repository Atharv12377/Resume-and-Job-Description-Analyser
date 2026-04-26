import { Brain, Target, Users, BarChart3 } from 'lucide-react';

export default function Features() {
  const features = [
    {
      icon: <Brain className="w-6 h-6 text-indigo-600" />,
      title: "Smart Matching",
      description: "Utilizes SBERT-based semantic similarity to understand context beyond simple keyword matching.",
      color: "bg-indigo-100"
    },
    {
      icon: <Target className="w-6 h-6 text-indigo-600" />,
      title: "Skill Gap Detection",
      description: "Automatically identifies missing, matching, and related skills to highlight exactly what a candidate brings.",
      color: "bg-indigo-100"
    },
    {
      icon: <Users className="w-6 h-6 text-indigo-600" />,
      title: "Batch Ranking",
      description: "Upload and compare up to 5 resumes simultaneously against a single job description to find the top fit instantly.",
      color: "bg-indigo-100"
    },
    {
      icon: <BarChart3 className="w-6 h-6 text-indigo-600" />,
      title: "Section-wise Analysis",
      description: "Get granular insights with separate scores for Skills, Experience, Education, and Responsibilities.",
      color: "bg-indigo-100"
    }
  ];

  return (
    <section id="features" className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-indigo-600 font-semibold tracking-wide uppercase text-sm mb-3">Capabilities</h2>
          <h3 className="text-3xl md:text-4xl font-bold text-slate-900 mb-6">
            Everything you need to screen faster
          </h3>
          <p className="text-lg text-slate-600">
            Stop reading every line of every resume. ResuMatch parses, understands, and ranks candidates using state-of-the-art NLP models.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((feature, index) => (
            <div 
              key={index} 
              className="relative group p-8 bg-white border border-slate-200 rounded-2xl hover:shadow-xl hover:border-indigo-200 transition-all duration-300 hover:-translate-y-1"
            >
              <div className={`w-14 h-14 rounded-xl flex items-center justify-center mb-6 ${feature.color} group-hover:scale-110 transition-transform duration-300`}>
                {feature.icon}
              </div>
              <h4 className="text-xl font-bold text-slate-900 mb-3">{feature.title}</h4>
              <p className="text-slate-600 leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

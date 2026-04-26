import { UploadCloud, FileText, BarChart, CheckCircle2 } from 'lucide-react';

export default function HowItWorks() {
  const steps = [
    {
      icon: <UploadCloud className="w-7 h-7 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Upload Resumes",
      number: "01",
      time: "5 sec",
      points: [
        "Drag & drop up to 5 resumes",
        "Supports complex PDF layouts",
        "Ready in seconds"
      ]
    },
    {
      icon: <FileText className="w-7 h-7 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Enter Job Description",
      number: "02",
      time: "10 sec",
      points: [
        "Paste job requirements quickly",
        "Focus on skills & experience",
        "AI prepares matching instantly"
      ]
    },
    {
      icon: <BarChart className="w-7 h-7 text-indigo-600 group-hover:text-purple-600 transition-colors" />,
      title: "Get Ranked Results",
      number: "03",
      time: "20-30 sec",
      points: [
        "View top candidates instantly",
        "See skill gaps and strengths",
        "Clear ranking with scores"
      ]
    }
  ];

  return (
    <section id="how-it-works" className="py-24 bg-white relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-4xl md:text-5xl font-extrabold text-slate-900 mb-6 tracking-tight">
            Simple 3-Step Process
          </h2>
          <p className="text-xl text-slate-600 font-light">
            From raw PDFs to actionable candidate insights in under a minute.
          </p>
        </div>

        <div className="relative">
          {/* Gradient Connecting Line (Desktop) */}
          <div className="hidden md:block absolute top-20 left-[16%] right-[16%] h-1.5 bg-slate-100 rounded-full overflow-hidden z-0">
            <div className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-500 opacity-10"></div>
            {/* Animated line indicator */}
            <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full animate-[pulse_3s_ease-in-out_infinite]"></div>
          </div>

          <div className="grid md:grid-cols-3 gap-8 lg:gap-12 relative z-10">
            {steps.map((step, index) => (
              <div 
                key={index} 
                className="group relative flex flex-col items-center bg-white p-6 md:p-8 rounded-[16px] hover:shadow-2xl hover:shadow-indigo-500/10 border border-transparent hover:border-indigo-100 transition-all duration-500 hover:-translate-y-2"
              >
                {/* Step Header: Icon and Number */}
                <div className="relative mb-8 flex flex-col items-center">
                  <div className="w-20 h-20 rounded-full bg-white border-[6px] border-white shadow-xl flex items-center justify-center relative z-10 group-hover:scale-110 transition-transform duration-500">
                    <div className="w-full h-full rounded-full bg-gradient-to-br from-indigo-50 to-purple-50 flex items-center justify-center border border-indigo-100 group-hover:border-purple-200 transition-colors">
                      {step.icon}
                    </div>
                  </div>
                  {/* Step Number Badge */}
                  <div className="absolute -bottom-3 w-10 h-10 bg-slate-900 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-md group-hover:bg-gradient-to-r group-hover:from-indigo-600 group-hover:to-purple-600 transition-all duration-300 z-20">
                    {step.number}
                  </div>
                </div>

                <div className="w-full text-center mb-6">
                  <h3 className="text-xl lg:text-2xl font-bold text-slate-900 mb-3 group-hover:text-indigo-700 transition-colors">{step.title}</h3>
                  <div className="inline-flex items-center px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 text-xs font-bold uppercase tracking-wider">
                    <span className="mr-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
                    {step.time}
                  </div>
                </div>

                {/* Bullet Points */}
                <ul className="w-full space-y-3 text-left">
                  {step.points.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-600">
                      <CheckCircle2 className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5 group-hover:text-purple-500 transition-colors" />
                      <span className="leading-relaxed">{point}</span>
                    </li>
                  ))}
                </ul>

                {/* Result Preview Card for Step 3 */}
                {index === 2 && (
                  <div className="mt-8 w-full bg-gradient-to-br from-slate-50 to-indigo-50/30 p-4 rounded-xl border border-indigo-100/50 shadow-sm relative overflow-hidden group-hover:shadow-md transition-shadow">
                    <div className="absolute -right-4 -top-4 w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-full opacity-10 blur-xl group-hover:opacity-20 transition-opacity"></div>
                    <div className="flex items-center justify-between mb-3 relative z-10">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Top Match</div>
                      <div className="text-xs font-extrabold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-md">78% Match</div>
                    </div>
                    <div className="space-y-2 relative z-10">
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 w-[78%] relative">
                          <div className="absolute inset-0 bg-white/20 animate-[pulse_2s_ease-in-out_infinite]"></div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500 flex justify-between font-medium">
                        <span>Missing: React Native</span>
                        <span>Rank: #1</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

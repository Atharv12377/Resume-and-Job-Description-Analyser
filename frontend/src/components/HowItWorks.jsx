import { UploadCloud, FileEdit, Award } from 'lucide-react';

export default function HowItWorks() {
  const steps = [
    {
      icon: <UploadCloud className="w-8 h-8 text-white" />,
      title: "Upload Resumes",
      description: "Upload 1 to 5 resumes in PDF format. We handle complex multi-column layouts automatically.",
      number: "01"
    },
    {
      icon: <FileEdit className="w-8 h-8 text-white" />,
      title: "Enter Job Description",
      description: "Paste your job requirements, focusing on skills, experience, and responsibilities.",
      number: "02"
    },
    {
      icon: <Award className="w-8 h-8 text-white" />,
      title: "Get Ranked Results",
      description: "Instantly view scored profiles, identified skill gaps, and a ranked list of the best candidates.",
      number: "03"
    }
  ];

  return (
    <section id="how-it-works" className="py-24 bg-slate-50 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-6">
            Simple 3-Step Process
          </h2>
          <p className="text-lg text-slate-600">
            From raw PDFs to actionable candidate insights in less than a minute.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-12 relative">
          {/* Connecting Line */}
          <div className="hidden md:block absolute top-12 left-[15%] right-[15%] h-[2px] bg-indigo-100 -z-10"></div>

          {steps.map((step, index) => (
            <div key={index} className="relative flex flex-col items-center text-center group">
              <div className="w-24 h-24 rounded-full bg-white border-[8px] border-slate-50 shadow-xl flex items-center justify-center relative mb-8 z-10 group-hover:border-indigo-50 transition-colors duration-300">
                <div className="w-16 h-16 rounded-full bg-indigo-600 flex items-center justify-center">
                  {step.icon}
                </div>
                <div className="absolute -top-2 -right-2 w-8 h-8 bg-slate-900 rounded-full flex items-center justify-center text-white font-bold text-sm">
                  {step.number}
                </div>
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-4">{step.title}</h3>
              <p className="text-slate-600 leading-relaxed max-w-sm">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

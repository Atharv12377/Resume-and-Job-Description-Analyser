import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import UploadStep from '../components/UploadStep';
import JdFormStep from '../components/JdFormStep';
import ResultsStep from '../components/ResultsStep';

export default function AnalyzerFlow() {
  const [currentStep, setCurrentStep] = useState(1);
  const [files, setFiles] = useState([]);
  const [jdData, setJdData] = useState({
    roleTitle: '',
    skills: '',
    experience: '',
    education: '',
    responsibilities: '',
  });
  const [results, setResults] = useState(null);

  const steps = [
    { num: 1, label: 'Upload Resumes', desc: 'Select candidates' },
    { num: 2, label: 'Job Description', desc: 'Define requirements' },
    { num: 3, label: 'AI Analysis', desc: 'View ranked results' },
  ];

  const handleNext = () => setCurrentStep((prev) => Math.min(prev + 1, 3));
  const handleBack = () => setCurrentStep((prev) => Math.max(prev - 1, 1));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-5xl mb-8">
        <Link to="/" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-indigo-600 mb-6 transition-colors group">
          <ArrowLeft size={16} className="mr-1 group-hover:-translate-x-1 transition-transform" /> Back to Home
        </Link>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Candidate Analysis</h1>
            <p className="text-slate-500 mt-2 text-lg">Step {currentStep} of 3</p>
          </div>
        </div>
      </div>

      {/* Enhanced Stepper */}
      <div className="w-full max-w-5xl mb-10">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex items-center justify-between relative overflow-hidden">
          <div className="absolute top-1/2 left-10 right-10 h-1 bg-slate-100 -translate-y-1/2 z-0 rounded-full" />
          <div 
            className="absolute top-1/2 left-10 h-1 bg-indigo-600 -translate-y-1/2 z-0 rounded-full transition-all duration-500 ease-in-out" 
            style={{ width: `calc(${(currentStep - 1) * 50}% - ${currentStep === 1 ? '0px' : '40px'})` }}
          />

          {steps.map((step) => {
            const isCompleted = currentStep > step.num;
            const isCurrent = currentStep === step.num;

            return (
              <div key={step.num} className="relative z-10 flex flex-col items-center group w-1/3">
                <div 
                  className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-base transition-all duration-300 shadow-sm
                    ${isCompleted ? 'bg-indigo-600 text-white border-4 border-indigo-100' : 
                      isCurrent ? 'bg-white border-4 border-indigo-600 text-indigo-600 ring-4 ring-indigo-50' : 
                      'bg-white border-2 border-slate-200 text-slate-400'}`}
                >
                  {isCompleted ? <Check size={20} strokeWidth={3} /> : step.num}
                </div>
                <div className="mt-3 text-center bg-white px-2">
                  <span className={`block text-sm font-bold ${isCurrent ? 'text-slate-900' : isCompleted ? 'text-slate-700' : 'text-slate-400'}`}>
                    {step.label}
                  </span>
                  <span className={`hidden md:block text-xs mt-0.5 ${isCurrent ? 'text-indigo-600 font-medium' : 'text-slate-400'}`}>
                    {step.desc}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden relative min-h-[500px]">
        {currentStep === 1 && (
          <UploadStep 
            files={files} 
            setFiles={setFiles} 
            onNext={handleNext} 
          />
        )}
        {currentStep === 2 && (
          <JdFormStep 
            jdData={jdData} 
            setJdData={setJdData} 
            files={files}
            onBack={handleBack} 
            onResults={(data) => {
              setResults(data);
              setCurrentStep(3);
            }} 
          />
        )}
        {currentStep === 3 && (
          <ResultsStep 
            results={results}
            jdData={jdData}
            onStartOver={() => {
              setFiles([]);
              setResults(null);
              setCurrentStep(1);
            }} 
          />
        )}
      </div>
    </div>
  );
}

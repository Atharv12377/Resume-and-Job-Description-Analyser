import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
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
    { num: 1, label: 'Upload Resume' },
    { num: 2, label: 'Add Job Description' },
    { num: 3, label: 'View Results' },
  ];

  const handleNext = () => setCurrentStep((prev) => Math.min(prev + 1, 3));
  const handleBack = () => setCurrentStep((prev) => Math.max(prev - 1, 1));

  return (
    <div className="max-w-4xl mx-auto px-6 py-12">
      <div className="mb-8">
        <Link to="/" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-slate-900 mb-6 transition-colors">
          <ArrowLeft size={16} className="mr-1" /> Exit Dashboard
        </Link>
        <div className="text-center mb-10">
          <h1 className="text-4xl font-extrabold text-slate-900 mb-4 tracking-tight">Intelligent Ranking</h1>
          <p className="text-slate-500 text-lg">
            Upload potential candidates and let our AI engine instantly evaluate and score them against your job criteria.
          </p>
        </div>

        {/* Stepper */}
        <div className="flex items-center justify-center mb-12">
          {steps.map((step, index) => (
            <div key={step.num} className="flex items-center">
              <div className="flex flex-col items-center relative z-10">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border-2 transition-colors ${
                  currentStep >= step.num 
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm shadow-blue-200' 
                    : 'bg-white border-slate-200 text-slate-400'
                }`}>
                  {step.num}
                </div>
                <span className={`absolute top-12 text-xs font-semibold whitespace-nowrap ${
                  currentStep >= step.num ? 'text-slate-900' : 'text-slate-400'
                }`}>
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div className={`w-24 md:w-32 h-1 -mx-2 z-0 transition-colors ${
                  currentStep > step.num ? 'bg-blue-600' : 'bg-slate-200'
                }`} />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 pb-12 mt-12 min-h-[400px]">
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

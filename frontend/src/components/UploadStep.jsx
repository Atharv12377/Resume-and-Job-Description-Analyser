import { useRef, useState } from 'react';
import { Upload, X, FileText, AlertCircle, ArrowRight, CheckCircle2, Zap, BrainCircuit } from 'lucide-react';

export default function UploadStep({ files, setFiles, onNext }) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const processFiles = (newFiles) => {
    setError('');
    const validFiles = Array.from(newFiles).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    
    if (validFiles.length !== newFiles.length) {
      setError('Only PDF files are accepted.');
    }
    
    if (files.length + validFiles.length > 5) {
      setError('Maximum 5 resumes allowed per batch.');
      return;
    }

    setFiles([...files, ...validFiles].slice(0, 5));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleChange = (e) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFiles(e.target.files);
    }
  };

  const removeFile = (index) => {
    const newFiles = [...files];
    newFiles.splice(index, 1);
    setFiles(newFiles);
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="animate-in fade-in duration-500 p-8 lg:p-12">
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-slate-900 mb-2">Upload Candidates</h2>
        <p className="text-slate-500 text-lg">Upload up to 5 resumes and let our AI evaluate them instantly.</p>
      </div>

      {error && (
        <div className="mb-8 p-4 bg-red-50 border border-red-100 text-red-700 rounded-xl flex items-center gap-3 shadow-sm animate-in slide-in-from-top-2">
          <AlertCircle className="flex-shrink-0" size={20} />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-10">
        
        {/* Left Column: Dropzone & Files */}
        <div className="lg:col-span-2 space-y-8">
          <div 
            className={`relative border-2 border-dashed rounded-3xl p-12 text-center transition-all duration-300 ease-in-out cursor-pointer group
              ${dragActive ? 'border-indigo-500 bg-indigo-50/50 scale-[1.02] shadow-xl shadow-indigo-100' : 
              files.length >= 5 ? 'border-slate-200 bg-slate-50 opacity-50 cursor-not-allowed' :
              'border-slate-300 hover:border-indigo-400 hover:bg-slate-50/50 hover:shadow-md'}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => files.length < 5 && fileInputRef.current?.click()}
          >
            <input 
              ref={fileInputRef}
              type="file" 
              multiple 
              accept=".pdf,application/pdf"
              className="hidden" 
              onChange={handleChange}
              disabled={files.length >= 5}
            />
            
            <div className="flex flex-col items-center justify-center relative z-10">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 transition-all duration-300 
                ${dragActive ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 scale-110' : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100'}`}>
                <Upload size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                {dragActive ? 'Drop files here!' : 'Click or drag files to upload'}
              </h3>
              <p className="text-slate-500 font-medium">PDF documents up to 10MB each</p>
            </div>
            
            {/* Animated dashed border glow effect */}
            {dragActive && (
              <div className="absolute inset-0 border-2 border-indigo-400 border-dashed rounded-3xl animate-pulse pointer-events-none" />
            )}
          </div>

          {files.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h4 className="font-bold text-slate-900 flex items-center gap-2">
                  <FileText size={18} className="text-indigo-600" />
                  Attached Files
                </h4>
                <div className="flex items-center gap-2">
                  <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-indigo-600 transition-all duration-500" 
                      style={{ width: `${(files.length / 5) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-slate-500">{files.length}/5</span>
                </div>
              </div>
              
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {files.map((file, idx) => (
                  <li key={idx} className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors group animate-in zoom-in-95 duration-200">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-red-500 shadow-sm flex-shrink-0">
                        <FileText size={20} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-700 truncate">{file.name}</p>
                        <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                      </div>
                    </div>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(idx);
                      }} 
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-white rounded-lg transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-sm"
                      title="Remove file"
                    >
                      <X size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right Column: Information Panel */}
        <div className="bg-gradient-to-br from-indigo-50 to-blue-50 rounded-3xl p-8 border border-indigo-100/50 h-fit lg:sticky top-8">
          <h3 className="text-lg font-bold text-indigo-900 mb-6">What happens next?</h3>
          
          <div className="space-y-6">
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center text-indigo-600 mt-1">
                <FileText size={20} />
              </div>
              <div>
                <h4 className="font-bold text-slate-900">1. Data Extraction</h4>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">We parse the PDFs to cleanly extract text, skills, education, and experience.</p>
              </div>
            </div>
            
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center text-indigo-600 mt-1">
                <BrainCircuit size={20} />
              </div>
              <div>
                <h4 className="font-bold text-slate-900">2. Semantic Analysis</h4>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">Our SBERT model understands the context of candidate experience beyond keywords.</p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center text-indigo-600 mt-1">
                <Zap size={20} />
              </div>
              <div>
                <h4 className="font-bold text-slate-900">3. Smart Ranking</h4>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">Candidates are objectively scored and ranked against your specific job criteria.</p>
              </div>
            </div>
          </div>
          
          <div className="mt-8 pt-6 border-t border-indigo-200/50 flex items-center gap-2 text-sm font-medium text-indigo-700">
            <CheckCircle2 size={16} className="text-green-500" /> Secure & private processing
          </div>
        </div>

      </div>

      {/* Footer / Next Button */}
      <div className="mt-10 pt-6 border-t border-slate-100 flex justify-end">
        <button 
          onClick={onNext}
          disabled={files.length === 0}
          className="group bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold py-4 px-8 rounded-xl transition-all flex items-center gap-2 shadow-lg shadow-indigo-200 disabled:shadow-none hover:-translate-y-0.5"
        >
          Continue to Job Description
          <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
        </button>
      </div>
    </div>
  );
}

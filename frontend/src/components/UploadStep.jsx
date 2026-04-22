import { useRef, useState } from 'react';
import { Upload, X, File, AlertCircle, ArrowLeft } from 'lucide-react';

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

  return (
    <div className="animate-in fade-in duration-300">
      <div className="flex items-center gap-2 mb-6">
        <File className="text-blue-600" size={24} />
        <h2 className="text-2xl font-bold text-slate-900">Upload Candidates</h2>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 text-red-700 rounded-xl flex items-center gap-2 text-sm">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      <div 
        className={`relative border-2 border-dashed rounded-xl p-12 text-center transition-all ${
          dragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
        }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input 
          ref={fileInputRef}
          type="file" 
          multiple 
          accept=".pdf,application/pdf"
          className="hidden" 
          onChange={handleChange}
        />
        <div className="flex flex-col items-center justify-center cursor-pointer">
          <Upload size={48} className={`mb-4 ${dragActive ? 'text-blue-500' : 'text-slate-400'}`} />
          <h3 className="text-lg font-semibold text-slate-900 mb-1">Click to upload or drag and drop</h3>
          <p className="text-slate-500 text-sm">PDF documents up to 10MB each (max 5 files)</p>
        </div>
      </div>

      {files.length > 0 && (
        <div className="mt-8">
          <h4 className="text-sm font-semibold text-slate-700 mb-3 uppercase tracking-wider">Attached Resumes ({files.length}/5)</h4>
          <ul className="space-y-2">
            {files.map((file, idx) => (
              <li key={idx} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-100 rounded-lg">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="p-2 bg-white rounded text-blue-600 border border-slate-100 shadow-sm">
                    <File size={16} />
                  </div>
                  <span className="text-sm font-medium text-slate-700 truncate">{file.name}</span>
                </div>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFile(idx);
                  }} 
                  className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-white rounded-md transition-colors"
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-10 flex justify-end">
        <button 
          onClick={onNext}
          disabled={files.length === 0}
          className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 disabled:cursor-not-allowed text-white font-semibold py-3 px-8 rounded-full transition-colors flex items-center gap-2"
        >
          Next Step <ArrowLeft size={16} className="rotate-180" />
        </button>
      </div>
    </div>
  );
}

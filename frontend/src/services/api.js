import axios from 'axios';

const api = axios.create({
  baseURL: 'https://AtharvNayak-Resume-Analyser.hf.space',
});

export const analyzeBatch = async (files, jdData) => {
  const formData = new FormData();
  
  files.forEach((file) => {
    formData.append('resumes', file);
  });
  
  if (jdData.skills) formData.append('jd_skills', jdData.skills);
  if (jdData.experience) formData.append('jd_experience', jdData.experience);
  if (jdData.education) formData.append('jd_education', jdData.education);
  if (jdData.responsibilities) formData.append('jd_responsibilities', jdData.responsibilities);

  const response = await api.post('/analyze-batch', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  console.log('=== BACKEND RESPONSE ===');
  console.log(JSON.stringify(response.data, null, 2));
  
  return response.data;
};

export const checkHealth = async () => {
  const response = await api.get('/health');
  return response.data;
};

export const getAIInsights = async (analysisData) => {
  // Calls our Vercel serverless function, NOT the HF Space backend.
  // This keeps the Gemini API key server-side and avoids HF shared IP rate limits.
  const response = await axios.post('/api/ai-insights', analysisData);
  return response.data;
};

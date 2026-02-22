import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { Video, Loader2, Play, Download, X, Key } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

interface VideoGeneratorProps {
  onClose: () => void;
}

const VideoGenerator: React.FC<VideoGeneratorProps> = ({ onClose }) => {
  const [prompt, setPrompt] = useState('A simulation of a futuristic CAD software being controlled by hand gestures in a dark room with neon interfaces.');
  const [isGenerating, setIsGenerating] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    checkKey();
  }, []);

  const checkKey = async () => {
    const selected = await window.aistudio.hasSelectedApiKey();
    setHasKey(selected);
  };

  const handleOpenKey = async () => {
    await window.aistudio.openSelectKey();
    setHasKey(true);
  };

  const generateVideo = async () => {
    if (!hasKey) {
      await handleOpenKey();
    }

    setIsGenerating(true);
    setVideoUrl(null);
    setStatus('Initializing Veo 3.1...');

    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY || '';
      const ai = new GoogleGenAI({ apiKey });
      
      setStatus('Sending request to Veo...');
      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt,
        config: {
          numberOfVideos: 1,
          resolution: '720p',
          aspectRatio: '16:9'
        }
      });

      setStatus('Generating video... this may take a few minutes.');
      
      // Poll for completion
      while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, 10000));
        setStatus('Still generating... hang tight!');
        operation = await ai.operations.getVideosOperation({ operation: operation });
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      
      if (downloadLink) {
        setStatus('Fetching video data...');
        const response = await fetch(downloadLink, {
          method: 'GET',
          headers: {
            'x-goog-api-key': apiKey,
          },
        });
        
        if (!response.ok) throw new Error('Failed to download video');
        
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        setVideoUrl(url);
        setStatus('Generation complete!');
      } else {
        throw new Error('No video URI returned');
      }
    } catch (error: any) {
      console.error('Video generation error:', error);
      setStatus(`Error: ${error.message || 'Something went wrong'}`);
      if (error.message?.includes('Requested entity was not found')) {
        setHasKey(false);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-white/10 flex items-center justify-between bg-neutral-800/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-400">
              <Video size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Veo 3 Simulation</h2>
              <p className="text-xs text-white/50">Generate a video simulation of this software</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-full text-white/50 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-8 space-y-6">
          {!videoUrl && !isGenerating && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/70">Simulation Prompt</label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="w-full h-32 bg-black/30 border border-white/10 rounded-xl p-4 text-white resize-none focus:outline-none focus:border-indigo-500/50 transition-colors"
                  placeholder="Describe the simulation..."
                />
              </div>

              {!hasKey && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-3">
                  <Key className="text-amber-500 shrink-0 mt-0.5" size={18} />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-amber-200">API Key Required</p>
                    <p className="text-xs text-amber-200/60">
                      Veo video generation requires a paid Google Cloud project API key. 
                      <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="underline ml-1">Learn more about billing.</a>
                    </p>
                  </div>
                </div>
              )}

              <button
                onClick={generateVideo}
                disabled={!prompt.trim()}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20"
              >
                {hasKey ? <Play size={20} /> : <Key size={20} />}
                {hasKey ? 'Generate Simulation' : 'Select API Key to Start'}
              </button>
            </div>
          )}

          {isGenerating && (
            <div className="py-12 flex flex-col items-center justify-center space-y-6 text-center">
              <div className="relative">
                <Loader2 className="text-indigo-500 animate-spin" size={64} />
                <div className="absolute inset-0 blur-xl bg-indigo-500/20 animate-pulse" />
              </div>
              <div className="space-y-2">
                <p className="text-lg font-bold text-white">{status}</p>
                <p className="text-sm text-white/50 max-w-xs">
                  Video generation is a complex process and can take 2-5 minutes. Please don't close this window.
                </p>
              </div>
            </div>
          )}

          {videoUrl && (
            <div className="space-y-6">
              <div className="aspect-video bg-black rounded-xl overflow-hidden border border-white/10 shadow-inner relative group">
                <video 
                  src={videoUrl} 
                  controls 
                  autoPlay 
                  loop 
                  className="w-full h-full object-contain"
                />
              </div>
              
              <div className="flex gap-3">
                <a
                  href={videoUrl}
                  download="simulation.mp4"
                  className="flex-1 py-3 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <Download size={20} />
                  Download Video
                </a>
                <button
                  onClick={() => {
                    setVideoUrl(null);
                    setStatus('');
                  }}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <Video size={20} />
                  Generate Another
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default VideoGenerator;

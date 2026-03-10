import React, { useState, useRef, useEffect } from 'react';
import { Camera, Image as ImageIcon, RefreshCw, Leaf, AlertCircle, CheckCircle2, History, Scan, TreeDeciduous, Info, ChevronRight, Sprout, Languages } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';
import { motion, AnimatePresence } from 'motion/react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type Language = 'en' | 'hi';
type Mode = 'leaf' | 'plant';
type Tab = 'scan' | 'history';
type AppState = 'splash' | 'dashboard';

const translations = {
  en: {
    title: "Kisan-AI",
    splashText: "Let's make our farms greener",
    getStarted: "Get Started",
    subtitle: "Crop Disease Identifier & Organic Treatment",
    takePhoto: "Take Photo",
    uploadPhoto: "Upload Gallery",
    retake: "Retake Photo",
    analyze: "Analyze",
    analyzing: "Analyzing Plant...",
    disease: "Disease Identified",
    healthy: "Plant is Healthy",
    treatment: "Prakrutik Treatment",
    lowConfidence: "The image is unclear or I am not confident. Please take a clearer photo.",
    error: "An error occurred. Please try again.",
    plantName: "Plant Name",
    canopyHealth: "Canopy Health",
    modeLeaf: "Leaf Analysis",
    modePlant: "Whole Plant Analysis",
    tabScan: "Scan",
    tabHistory: "History",
    noHistory: "No disease history yet.",
    historyTitle: "Disease History",
    saveSuccess: "Saved to history",
  },
  hi: {
    title: "किसान-AI",
    splashText: "आइए अपने खेतों को हरा-भरा बनाएं",
    getStarted: "शुरू करें",
    subtitle: "फसल रोग पहचान और जैविक उपचार",
    takePhoto: "फोटो लें",
    uploadPhoto: "गैलरी से चुनें",
    retake: "फिर से फोटो लें",
    analyze: "विश्लेषण करें",
    analyzing: "पौधे का विश्लेषण हो रहा है...",
    disease: "पहचानी गई बीमारी",
    healthy: "पौधा स्वस्थ है",
    treatment: "प्राकृतिक उपचार",
    lowConfidence: "छवि स्पष्ट नहीं है या मुझे यकीन नहीं है। कृपया एक स्पष्ट तस्वीर लें।",
    error: "एक त्रुटि हुई। कृपया पुनः प्रयास करें।",
    plantName: "पौधे का नाम",
    canopyHealth: "कैनोपी स्वास्थ्य",
    modeLeaf: "पत्ती विश्लेषण",
    modePlant: "संपूर्ण पौधा विश्लेषण",
    tabScan: "स्कैन",
    tabHistory: "इतिहास",
    noHistory: "अभी तक कोई रोग इतिहास नहीं है।",
    historyTitle: "रोग इतिहास",
    saveSuccess: "इतिहास में सहेजा गया",
  }
};

interface AnalysisResult {
  isConfident: boolean;
  isHealthy: boolean;
  plantName?: string;
  diseaseName?: string;
  canopyHealth?: string;
  treatmentSteps?: string[];
}

interface HistoryItem {
  id: string;
  date: string;
  image: string; // base64
  plantName: string;
  diseaseName: string;
  treatmentSteps: string[];
  mode: Mode;
}

export default function App() {
  const [appState, setAppState] = useState<AppState>('splash');
  const [lang, setLang] = useState<Language>('en');
  const [mode, setMode] = useState<Mode>('leaf');
  const [tab, setTab] = useState<Tab>('scan');
  
  const [image, setImage] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const t = translations[lang];

  useEffect(() => {
    const savedHistory = localStorage.getItem('kisan_ai_history');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error("Failed to parse history");
      }
    }
  }, []);

  const saveToHistory = (res: AnalysisResult, imgBase64: string) => {
    if (!res.isHealthy && res.diseaseName && res.plantName) {
      const newItem: HistoryItem = {
        id: Date.now().toString(),
        date: new Date().toLocaleDateString(lang === 'en' ? 'en-IN' : 'hi-IN', {
          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
        }),
        image: imgBase64,
        plantName: res.plantName,
        diseaseName: res.diseaseName,
        treatmentSteps: res.treatmentSteps || [],
        mode: mode
      };
      const updatedHistory = [newItem, ...history];
      setHistory(updatedHistory);
      localStorage.setItem('kisan_ai_history', JSON.stringify(updatedHistory));
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        const matches = base64String.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          setMimeType(matches[1]);
          setImage(matches[2]);
          setResult(null);
          setError(null);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzeImage = async () => {
    if (!image || !mimeType) return;

    setIsAnalyzing(true);
    setError(null);

    try {
      const prompt = `
        Analyze this crop image in '${mode}' mode.
        If you are not confident or the image is unclear, set isConfident to false.
        Otherwise, set isConfident to true.
        Identify the plant name (e.g., 'Nagpur Orange', 'Cotton').
        Determine if the plant is healthy or diseased. Set isHealthy to true or false.
        If diseased, provide the diseaseName.
        If mode is 'plant', analyze the overall canopy health (wilting, yellowing, pest infestation) and provide it in canopyHealth.
        If diseased, provide a step-by-step 'Prakrutik' (Natural) cure using local Indian ingredients (like Neem oil, sour buttermilk, Dashparni ark) in treatmentSteps.
        Respond entirely in the following language: ${lang === 'en' ? 'English' : 'Hindi'}.
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { inlineData: { data: image, mimeType: mimeType } },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isConfident: { type: Type.BOOLEAN, description: "True if confident, false if unclear." },
              isHealthy: { type: Type.BOOLEAN, description: "True if healthy, false if diseased." },
              plantName: { type: Type.STRING, description: "Name of the plant." },
              diseaseName: { type: Type.STRING, description: "Name of the disease if any." },
              canopyHealth: { type: Type.STRING, description: "Overall canopy health (only for plant mode)." },
              treatmentSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Step-by-step organic treatment instructions.",
              },
            },
            required: ["isConfident", "isHealthy"],
          },
        },
      });

      if (response.text) {
        const parsedResult = JSON.parse(response.text) as AnalysisResult;
        setResult(parsedResult);
        if (parsedResult.isConfident && !parsedResult.isHealthy) {
          saveToHistory(parsedResult, image);
        }
      } else {
        throw new Error("No response text");
      }
    } catch (err) {
      console.error("Analysis error:", err);
      setError(t.error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const resetImage = () => {
    setImage(null);
    setMimeType(null);
    setResult(null);
    setError(null);
  };

  const toggleLanguage = () => {
    setLang(prev => prev === 'en' ? 'hi' : 'en');
  };

  if (appState === 'splash') {
    return (
      <AnimatePresence>
        <motion.div
          key="splash"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.95, filter: "blur(10px)" }}
          transition={{ duration: 0.6, ease: "easeInOut" }}
          className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-[#1B3022] to-[#8FBC8F] text-white p-6"
        >
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.8 }}
            className="flex flex-col items-center text-center"
          >
            <div className="bg-white/10 p-6 rounded-full backdrop-blur-md mb-8 shadow-2xl border border-white/20">
              <Sprout className="w-24 h-24 text-white" strokeWidth={1.5} />
            </div>
            <h1 className="text-5xl font-bold tracking-tight mb-4">{t.title}</h1>
            <p className="text-xl text-white/90 font-medium max-w-xs mb-12 leading-relaxed">
              {t.splashText}
            </p>
            
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              animate={{ boxShadow: ["0px 0px 0px rgba(255,255,255,0)", "0px 0px 20px rgba(255,255,255,0.4)", "0px 0px 0px rgba(255,255,255,0)"] }}
              transition={{ boxShadow: { duration: 2, repeat: Infinity } }}
              onClick={() => setAppState('dashboard')}
              className="bg-white text-[#1B3022] font-bold text-lg px-8 py-4 rounded-full flex items-center gap-2 hover:bg-white/90 transition-colors"
            >
              {t.getStarted}
              <ChevronRight className="w-5 h-5" />
            </motion.button>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="min-h-screen bg-stone-50 text-[#1B3022] font-sans selection:bg-[#4CAF50]/30 pb-24"
    >
      {/* Header */}
      <header className="bg-[#1B3022] text-white shadow-lg sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Leaf className="w-6 h-6 text-[#E8F5E9]" />
            <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          </div>
          
          <div className="flex items-center gap-4">
            {/* Language Toggle */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-2 bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-full text-sm font-medium transition-colors border border-white/20"
            >
              <Languages className="w-4 h-4" />
              {lang === 'en' ? 'HI' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="max-w-4xl mx-auto px-4 pt-6">
        <div className="flex bg-white rounded-full p-1.5 shadow-sm border border-stone-200">
          <button
            onClick={() => setTab('scan')}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-full text-sm font-semibold transition-all ${tab === 'scan' ? 'bg-[#1B3022] text-white shadow-md' : 'text-stone-500 hover:text-[#1B3022]'}`}
          >
            <Scan className="w-4 h-4" />
            {t.tabScan}
          </button>
          <button
            onClick={() => setTab('history')}
            className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-full text-sm font-semibold transition-all ${tab === 'history' ? 'bg-[#1B3022] text-white shadow-md' : 'text-stone-500 hover:text-[#1B3022]'}`}
          >
            <History className="w-4 h-4" />
            {t.tabHistory}
          </button>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 py-6">
        <AnimatePresence mode="wait">
          {tab === 'scan' ? (
            <motion.div
              key="scan-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Mode Selector */}
              {!image && (
                <div className="flex justify-center mb-4">
                  <div className="flex bg-white rounded-[32px] p-1.5 shadow-sm border border-stone-200">
                    <button
                      onClick={() => setMode('leaf')}
                      className={`flex items-center gap-2 px-6 py-3 rounded-[28px] font-medium transition-all ${mode === 'leaf' ? 'bg-[#E8F5E9] text-[#1B3022] shadow-sm border border-[#4CAF50]/20' : 'text-stone-500 hover:text-[#1B3022]'}`}
                    >
                      <Leaf className="w-5 h-5" />
                      {t.modeLeaf}
                    </button>
                    <button
                      onClick={() => setMode('plant')}
                      className={`flex items-center gap-2 px-6 py-3 rounded-[28px] font-medium transition-all ${mode === 'plant' ? 'bg-[#E8F5E9] text-[#1B3022] shadow-sm border border-[#4CAF50]/20' : 'text-stone-500 hover:text-[#1B3022]'}`}
                    >
                      <TreeDeciduous className="w-5 h-5" />
                      {t.modePlant}
                    </button>
                  </div>
                </div>
              )}

              {/* Hidden File Inputs */}
              <input type="file" accept="image/*" capture="environment" className="hidden" ref={cameraInputRef} onChange={handleImageUpload} />
              <input type="file" accept="image/*" className="hidden" ref={galleryInputRef} onChange={handleImageUpload} />

              {!image ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
                  <motion.button
                    whileHover={{ y: -4, boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-4 bg-[#E8F5E9] border-2 border-transparent hover:border-[#4CAF50]/30 transition-all rounded-[32px] p-12 shadow-md group"
                  >
                    <div className="bg-white p-5 rounded-full shadow-sm group-hover:scale-110 transition-transform">
                      <Camera className="w-10 h-10 text-[#1B3022]" strokeWidth={1.5} />
                    </div>
                    <span className="font-semibold text-[#1B3022] text-xl">{t.takePhoto}</span>
                  </motion.button>

                  <motion.button
                    whileHover={{ y: -4, boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-4 bg-white border-2 border-stone-100 hover:border-[#4CAF50]/30 transition-all rounded-[32px] p-12 shadow-md group"
                  >
                    <div className="bg-[#E8F5E9] p-5 rounded-full shadow-sm group-hover:scale-110 transition-transform">
                      <ImageIcon className="w-10 h-10 text-[#1B3022]" strokeWidth={1.5} />
                    </div>
                    <span className="font-semibold text-[#1B3022] text-xl">{t.uploadPhoto}</span>
                  </motion.button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Image Preview */}
                  <div className="relative rounded-[32px] overflow-hidden shadow-lg bg-stone-200 aspect-[4/3] sm:aspect-[16/9] max-h-[400px] border border-stone-200">
                    <img src={`data:${mimeType};base64,${image}`} alt="Crop" className="w-full h-full object-contain bg-white" />
                    
                    {!result && !isAnalyzing && (
                      <button
                        onClick={resetImage}
                        className="absolute top-4 right-4 bg-white/90 hover:bg-white text-[#1B3022] p-3 rounded-full shadow-md backdrop-blur-md transition-colors"
                        title={t.retake}
                      >
                        <RefreshCw className="w-5 h-5" />
                      </button>
                    )}
                  </div>

                  {/* Action Button */}
                  {!result && !isAnalyzing && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-center">
                      <motion.button
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={analyzeImage}
                        className="bg-[#1B3022] hover:bg-[#2a4a34] text-white font-bold text-xl px-10 py-5 rounded-[32px] shadow-lg transition-all flex items-center gap-3 w-full sm:w-auto justify-center"
                      >
                        <Scan className="w-6 h-6" />
                        {t.analyze} ({mode === 'leaf' ? t.modeLeaf : t.modePlant})
                      </motion.button>
                    </motion.div>
                  )}

                  {/* Loading Skeleton */}
                  {isAnalyzing && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="col-span-1 md:col-span-2 p-8 rounded-[32px] bg-white shadow-sm border border-stone-100 flex items-center gap-6 relative overflow-hidden">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent z-10" />
                        <div className="w-16 h-16 rounded-full bg-stone-200 animate-pulse" />
                        <div className="space-y-3 flex-1">
                          <div className="h-4 bg-stone-200 rounded-full w-1/4 animate-pulse" />
                          <div className="h-8 bg-stone-200 rounded-full w-1/2 animate-pulse" />
                        </div>
                      </div>
                      <div className="col-span-1 md:col-span-2 p-8 rounded-[32px] bg-white shadow-sm border border-stone-100 relative overflow-hidden">
                        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/60 to-transparent z-10" />
                        <div className="h-6 bg-stone-200 rounded-full w-1/3 animate-pulse mb-6" />
                        <div className="space-y-4">
                          <div className="h-12 bg-stone-200 rounded-2xl w-full animate-pulse" />
                          <div className="h-12 bg-stone-200 rounded-2xl w-full animate-pulse" />
                          <div className="h-12 bg-stone-200 rounded-2xl w-3/4 animate-pulse" />
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* Error State */}
                  {error && (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-red-50 border border-red-100 rounded-[32px] p-8 text-center shadow-sm">
                      <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
                      <p className="text-red-800 font-medium text-lg">{error}</p>
                      <button onClick={resetImage} className="mt-6 bg-white text-red-600 font-medium px-6 py-2 rounded-full shadow-sm border border-red-100 hover:bg-red-50">
                        {t.retake}
                      </button>
                    </motion.div>
                  )}

                  {/* Results Bento Grid */}
                  {result && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-6"
                    >
                      {!result.isConfident ? (
                        <div className="col-span-1 md:col-span-2 p-8 text-center bg-amber-50 border border-amber-100 rounded-[32px] shadow-sm">
                          <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
                          <p className="text-amber-800 font-medium text-xl mb-6">{t.lowConfidence}</p>
                          <motion.button whileTap={{ scale: 0.95 }} onClick={resetImage} className="bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold px-8 py-4 rounded-full transition-colors">
                            {t.retake}
                          </motion.button>
                        </div>
                      ) : (
                        <>
                          {/* Main Status Card */}
                          <div className={`col-span-1 md:col-span-2 p-8 rounded-[32px] shadow-sm border ${result.isHealthy ? 'bg-[#E8F5E9] border-[#4CAF50]/20' : 'bg-red-50 border-red-100'} flex flex-col sm:flex-row items-center sm:items-start gap-6`}>
                            <div className={`p-4 rounded-full ${result.isHealthy ? 'bg-white text-[#4CAF50] shadow-sm' : 'bg-white text-red-500 shadow-sm'}`}>
                              {result.isHealthy ? <CheckCircle2 className="w-10 h-10" /> : <AlertCircle className="w-10 h-10" />}
                            </div>
                            <div className="text-center sm:text-left flex-1">
                              <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-1">
                                {result.isHealthy ? t.healthy : t.disease}
                              </h3>
                              <p className={`text-3xl font-bold ${result.isHealthy ? 'text-[#1B3022]' : 'text-red-700'}`}>
                                {result.isHealthy ? t.healthy : result.diseaseName}
                              </p>
                              {result.plantName && (
                                <div className="mt-4 inline-flex items-center gap-2 bg-white px-4 py-2 rounded-full border border-stone-200 shadow-sm">
                                  <Leaf className="w-4 h-4 text-[#4CAF50]" />
                                  <span className="text-stone-700 font-semibold">{result.plantName}</span>
                                </div>
                              )}
                            </div>
                            <motion.button whileTap={{ scale: 0.9 }} onClick={resetImage} className="bg-white hover:bg-stone-50 text-stone-600 p-4 rounded-full shadow-sm border border-stone-200 self-center sm:self-start">
                              <RefreshCw className="w-5 h-5" />
                            </motion.button>
                          </div>

                          {/* Canopy Health (if plant mode) */}
                          {mode === 'plant' && result.canopyHealth && (
                            <div className="col-span-1 md:col-span-2 p-8 rounded-[32px] bg-white shadow-sm border border-stone-100">
                              <h3 className="text-xl font-bold text-[#1B3022] mb-4 flex items-center gap-2">
                                <Info className="w-6 h-6 text-[#4CAF50]" />
                                {t.canopyHealth}
                              </h3>
                              <p className="text-stone-600 leading-relaxed text-lg">{result.canopyHealth}</p>
                            </div>
                          )}

                          {/* Treatment Steps */}
                          {!result.isHealthy && result.treatmentSteps && result.treatmentSteps.length > 0 && (
                            <div className="col-span-1 md:col-span-2 p-8 rounded-[32px] bg-white shadow-sm border border-stone-100">
                              <h3 className="text-xl font-bold text-[#1B3022] mb-6 flex items-center gap-2">
                                <Leaf className="w-6 h-6 text-[#4CAF50]" />
                                {t.treatment}
                              </h3>
                              <ul className="space-y-4">
                                {result.treatmentSteps.map((step, index) => (
                                  <li key={index} className="flex gap-4 bg-stone-50 p-5 rounded-[24px] border border-stone-100">
                                    <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[#E8F5E9] text-[#1B3022] flex items-center justify-center font-bold text-sm border border-[#4CAF50]/20">
                                      {index + 1}
                                    </span>
                                    <p className="text-stone-700 leading-relaxed pt-1 font-medium">{step}</p>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="history-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <h2 className="text-2xl font-bold text-[#1B3022] mb-6 flex items-center gap-3 px-2">
                <History className="w-7 h-7 text-[#4CAF50]" />
                {t.historyTitle}
              </h2>

              {history.length === 0 ? (
                <div className="text-center py-24 bg-white rounded-[32px] border border-stone-100 shadow-sm">
                  <div className="bg-stone-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
                    <History className="w-10 h-10 text-stone-300" />
                  </div>
                  <p className="text-stone-500 text-lg font-medium">{t.noHistory}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6">
                  {history.map((item) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white rounded-[32px] border border-stone-100 shadow-sm overflow-hidden flex flex-col sm:flex-row"
                    >
                      <div className="sm:w-48 h-48 relative bg-stone-100 shrink-0">
                        <img src={`data:image/jpeg;base64,${item.image}`} alt={item.plantName} className="w-full h-full object-cover" />
                        <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-stone-700 shadow-sm">
                          {item.date}
                        </div>
                      </div>
                      <div className="p-6 flex-1 flex flex-col justify-center">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="bg-[#E8F5E9] text-[#1B3022] px-3 py-1 rounded-full text-xs font-bold border border-[#4CAF50]/20">
                            {item.plantName}
                          </span>
                          <span className="bg-stone-100 text-stone-600 px-3 py-1 rounded-full text-xs font-semibold">
                            {item.mode === 'leaf' ? t.modeLeaf : t.modePlant}
                          </span>
                        </div>
                        <h4 className="text-xl font-bold text-red-600 mb-3">{item.diseaseName}</h4>
                        <div className="bg-stone-50 p-4 rounded-[20px] border border-stone-100">
                          <p className="text-xs text-stone-500 mb-1 font-bold uppercase tracking-wider">{t.treatment}</p>
                          <p className="text-sm text-stone-700 line-clamp-2 font-medium">
                            {item.treatmentSteps[0]}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </motion.div>
  );
}

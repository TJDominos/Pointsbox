import React, { useState, useCallback, useRef } from 'react';
import { X, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { ThreeScene, RewardData } from './components/ThreeScene';
import { audioController } from './utils/audio';

const MARIO_COLORS = ['#25E535', '#25BDE5', '#E52521', '#FBD000'];

const MarioText = ({ text }: { text: string }) => {
  let colorIndex = 0;
  return (
    <>
      {text.split('').map((char, i) => {
        if (char === ' ') return <span key={i}> </span>;
        const color = MARIO_COLORS[colorIndex % MARIO_COLORS.length];
        colorIndex++;
        return <span key={i} style={{ color }}>{char}</span>;
      })}
    </>
  );
};

export default function App() {
  const [showGame, setShowGame] = useState(true);
  const [isOpened, setIsOpened] = useState(false);
  const [resultText, setResultText] = useState<{ text: string, isPrize: boolean } | null>(null);
  const [boxConfig, setBoxConfig] = useState<RewardData[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  // Initialize random game whenever overlay opens
  React.useEffect(() => {
    if (showGame) {
       setResultText(null);
       setIsOpened(false);
       const prizeIndex = Math.floor(Math.random() * 3);
       const newConfig: RewardData[] = [
         { id: 1, type: 'question', name: 'MYSTERY BOX 1', color: 0xffcc00, points: '+5,000', texture: '', pos: [-4, 0, 0], isPrize: prizeIndex === 0 },
         { id: 2, type: 'question', name: 'MYSTERY BOX 2', color: 0xffcc00, points: '+5,000', texture: '', pos: [0, 0, 0], isPrize: prizeIndex === 1 },
         { id: 3, type: 'question', name: 'MYSTERY BOX 3', color: 0xffcc00, points: '+5,000', texture: '', pos: [4, 0, 0], isPrize: prizeIndex === 2 }
       ];
       setBoxConfig(newConfig);
       audioController.playBGM();
    } else {
       audioController.stopBGM();
    }
  }, [showGame]);

  const handleSkip = useCallback(() => {
    setShowGame(false);
    setTimeout(() => {
        setResultText(null);
        setIsOpened(false);
    }, 300);
  }, []);

  const handleRewardReveal = useCallback((data: RewardData) => {
    // Left empty since we auto close now
  }, []);

  const handlePointsPopup = useCallback((x: number, y: number, text: string, isPrize: boolean, pan: number = 0) => {
    setIsOpened(true); // Hide footer
    if (isPrize) {
        audioController.playWinSound(pan);
    } else {
        audioController.playEmptySound(pan);
    }

    setResultText({ text, isPrize });
    
    // Auto remove and close overlay after animation
    setTimeout(() => {
      handleSkip();
    }, 3500);
  }, [handleSkip]);

  return (
    <div className="bg-white text-black min-h-screen font-body-md w-full h-full flex flex-col relative overflow-auto">
      {/* Background Page Content */}
      <div className="p-8 md:p-12 max-w-5xl mx-auto w-full h-full">
        <header className="flex justify-between items-center mb-12">
            <div>
              <h1 className="text-3xl font-bold font-headline-lg text-gray-900">App Homepage</h1>
              <p className="text-gray-500 mt-2">The treasure hunt is rendered as an overlay on top of this white page.</p>
            </div>
            <button 
              onClick={() => setShowGame(true)}
              className="bg-primary text-on-primary px-6 py-2 rounded-full font-label-caps tracking-widest font-bold shadow-md hover:-translate-y-1 transition-all cursor-pointer"
            >
              OPEN OVERLAY
            </button>
        </header>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="bg-gray-100 rounded-2xl h-64 border border-gray-200 animate-pulse flex items-center justify-center text-gray-400 font-label-caps">
                  PAGE CONTENT {i}
                </div>
            ))}
        </div>
      </div>
      
      {/* Overlay Layer */}
      {showGame && (
      <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center animate-in fade-in duration-300">
        <div 
          ref={containerRef}
          className="w-full max-w-[1024px] h-full relative overflow-hidden bg-transparent" 
          id="app-container"
        >
          <ThreeScene onRewardReveal={handleRewardReveal} onPointsPopup={handlePointsPopup} boxesConfig={boxConfig} />
          
          {/* Main UI */}
          <main id="main-ui" className="relative z-10 flex flex-col items-center justify-between h-full pt-xl pb-2 md:pb-xl px-gutter pointer-events-none">
            <div id="text-container" className="text-center mt-lg w-full px-4 flex flex-col items-center -translate-y-[30px]">
              <h1 id="title-text" className="font-mario mario-title-stroke tracking-wider uppercase text-[24px] md:text-5xl max-w-4xl mx-auto leading-[1.15] md:leading-[1.15]">
                  <MarioText text="CONGRATULATIONS, YOU'VE UNLOCKED A POINTS BOX!" />
              </h1>
              <p id="subtitle-text" className="font-mario mario-subtitle-stroke max-w-[600px] mx-auto mt-2 md:mt-4 text-[16px] md:text-3xl leading-[1.15] md:leading-[1.15]">
                  <MarioText text="Pick a box to open, good luck!" />
              </p>
            </div>
            
            {/* Fixed Zone for Results */}
            <div className="absolute top-[35%] md:top-[30%] left-0 w-full h-24 flex items-center justify-center pointer-events-none z-20">
              {resultText && (
                 <div 
                   className={`text-6xl md:text-8xl font-title-1 font-semibold animate-in slide-in-from-bottom-5 zoom-in spin-in-1 duration-500 ${resultText.isPrize ? 'text-yellow-400' : 'text-gray-300'}`}
                 >
                   {resultText.text}
                 </div>
              )}
            </div>

            {/* Swipe Indicators (Mobile only) */}
            <div className="absolute top-1/2 left-0 w-full -translate-y-1/2 flex justify-between items-center px-4 pointer-events-none z-10 md:hidden opacity-60">
                <div onClick={() => window.dispatchEvent(new CustomEvent('customMoveCamera', {detail: {direction: 'left'}}))} className="bg-white/20 p-2 rounded-full cursor-pointer pointer-events-auto active:scale-95 transition-transform">
                    <ChevronLeft size={36} className="text-white drop-shadow-md" />
                </div>
                <div onClick={() => window.dispatchEvent(new CustomEvent('customMoveCamera', {detail: {direction: 'right'}}))} className="bg-white/20 p-2 rounded-full cursor-pointer pointer-events-auto active:scale-95 transition-transform">
                    <ChevronRight size={36} className="text-white drop-shadow-md" />
                </div>
            </div>

            {/* Footer Area */}
            <div 
              id="footer-area"
              className={`mb-2 md:mb-lg flex flex-col items-center gap-sm transition-opacity duration-500 pointer-events-auto translate-y-[30px] md:translate-y-0 ${isOpened ? 'opacity-0' : 'opacity-100'}`}
            >
              <button 
                id="skip-button"
                onClick={handleSkip}
                className="button-bounce bg-white/10 hover:bg-white/20 text-white/60 px-lg py-sm rounded-full transition-colors flex items-center gap-2 border border-white/10 cursor-pointer backdrop-blur-sm"
              >
                  <X size={18} />
                  <span id="skip-button-text" className="font-emphasize">SKIP REWARD</span>
              </button>
              <p className="font-text text-white/40 mt-2 w-full max-w-[600px] text-center">
                  Points can be redeemed into game bonus to win $WLT
              </p>
            </div>
          </main>
        </div>
      </div>
      )}
    </div>
  );
}


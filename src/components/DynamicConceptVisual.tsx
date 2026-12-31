import React, { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, ChevronRight, ChevronLeft, Sparkles } from 'lucide-react';

interface DynamicConceptVisualProps {
  title: string;
  caption: string;
  steps?: Array<{ label: string; desc: string }>;
}

export const DynamicConceptVisual: React.FC<DynamicConceptVisualProps> = ({
  title,
  caption,
  steps = [
    { label: 'Step 1: Input / Given Quantities', desc: 'Identify known variables, data points, or given conditions.' },
    { label: 'Step 2: Core Rule & Method', desc: 'Select the standard method or rule and arrange steps logically.' },
    { label: 'Step 3: Verification & Output', desc: 'Calculate intermediate results and confirm units and boundary values.' },
  ],
}) => {
  const [activeStep, setActiveStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= steps.length - 1) {
          setIsPlaying(false);
          return steps.length - 1;
        }
        return prev + 1;
      });
    }, 1600);
    return () => clearInterval(interval);
  }, [isPlaying, steps.length]);

  return (
    <div className="w-full bg-stone-900 text-stone-100 rounded-xl p-4 sm:p-5 border border-stone-800 space-y-4">
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Interactive Animated Concept Flow</span>
        </div>
        <h3 className="text-sm sm:text-base font-bold text-white">{title}</h3>
        <p className="text-xs text-stone-400">{caption}</p>
      </div>

      {/* Visual Canvas */}
      <div className="w-full bg-stone-950 rounded-lg p-4 border border-stone-800 space-y-4">
        {/* Animated Progress Stages */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {steps.map((st, idx) => {
            const isActive = idx === activeStep;
            const isCompleted = idx < activeStep;
            return (
              <div
                key={idx}
                className={`p-3 rounded-lg border transition-all duration-300 ${
                  isActive
                    ? 'border-emerald-500 bg-emerald-950/40 text-emerald-100 shadow-md scale-[1.02]'
                    : isCompleted
                      ? 'border-emerald-800/60 bg-stone-900 text-stone-200'
                      : 'border-stone-800 bg-stone-950/60 text-stone-500'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span>{st.label}</span>
                  {isActive && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  )}
                </div>
                <p className="text-xs leading-relaxed text-stone-300">{st.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Dynamic moving wave / connector line */}
        <div className="relative w-full h-8 flex items-center">
          <div className="w-full h-1 bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-500 ease-out"
              style={{ width: `${((activeStep + 1) / steps.length) * 100}%` }}
            />
          </div>
          <div
            className="absolute -top-1 w-4 h-4 rounded-full bg-emerald-400 border-2 border-stone-900 shadow-lg transition-all duration-500"
            style={{
              left: `calc(${((activeStep + 1) / steps.length) * 100}% - 8px)`,
            }}
          />
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-800 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause' : 'Play Flow'}</span>
          </button>
          <button
            type="button"
            disabled={activeStep <= 0}
            onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
            className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={activeStep >= steps.length - 1}
            onClick={() => setActiveStep((s) => Math.min(steps.length - 1, s + 1))}
            className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveStep(0);
            }}
            className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
        <div className="text-[11px] text-stone-400">
          Stage {activeStep + 1} of {steps.length}
        </div>
      </div>
    </div>
  );
};

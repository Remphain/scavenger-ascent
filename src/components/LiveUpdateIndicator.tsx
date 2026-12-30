import React, { useEffect, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Loader2, X } from 'lucide-react';

interface LiveUpdateIndicatorProps {
  isIngesting: boolean;
  activityLabel?: string;
  progressPercent?: number | null;
  onDismiss: () => void;
}

export const LiveUpdateIndicator: React.FC<LiveUpdateIndicatorProps> = ({
  isIngesting,
  activityLabel = 'Retrieving sources & verifying documentary evidence...',
  progressPercent = null,
  onDismiss,
}) => {
  const [minimized, setMinimized] = useState(true);
  const [userTyping, setUserTyping] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isIngesting) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    setElapsedSec(0);
    const timer = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isIngesting]);

  // Auto-minimize when typing so soft keyboards/inputs aren't obscured
  useEffect(() => {
    const handleKeyDown = () => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')
      ) {
        setUserTyping(true);
        setMinimized(true);
      }
    };
    const handleKeyUp = () => {
      window.setTimeout(() => {
        const activeEl = document.activeElement;
        if (
          !activeEl ||
          (activeEl.tagName !== 'INPUT' && activeEl.tagName !== 'TEXTAREA' && activeEl.tagName !== 'SELECT')
        ) {
          setUserTyping(false);
        }
      }, 1500);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  if (!isIngesting) return null;

  const hasExactProgress =
    typeof progressPercent === 'number' && Number.isFinite(progressPercent);
  const clampedPct = hasExactProgress
    ? Math.max(0, Math.min(100, Math.round(progressPercent)))
    : null;

  return (
    <div className="fixed top-16 left-2 right-2 sm:left-auto sm:right-4 z-40 sm:max-w-sm flex justify-end pointer-events-none transition-all duration-200">
      {minimized ? (
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="pointer-events-auto flex items-center gap-2 px-3 py-2 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 text-slate-900 dark:text-slate-100 rounded-md text-xs font-medium backdrop-blur border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] transition-colors whitespace-nowrap shadow-sm min-h-[38px]"
          aria-label="Expand live update progress"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2962FF] dark:text-[#60A5FA]" />
          <span className="font-mono-tabular">
            {clampedPct !== null ? `Live Activity · ${clampedPct}%` : `Working · ${elapsedSec}s`}
          </span>
          <ChevronDown className="w-3.5 h-3.5 opacity-75" />
        </button>
      ) : (
        <div className="pointer-events-auto p-3.5 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 backdrop-blur border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg space-y-2.5 w-full sm:w-80 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100 min-w-0">
              <Activity className="w-4 h-4 text-[#2962FF] dark:text-[#60A5FA] shrink-0" />
              <span className="truncate">Live Intelligence Activity</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 rounded min-w-[32px] min-h-[32px] flex items-center justify-center"
                aria-label="Minimize progress"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 rounded min-w-[32px] min-h-[32px] flex items-center justify-center"
                aria-label="Dismiss progress widget"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-zinc-400">
              <span className="break-words min-w-0">{activityLabel}</span>
              <span className="font-mono-tabular shrink-0">
                {clampedPct !== null ? `${clampedPct}%` : `${elapsedSec}s`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-stone-100 dark:bg-zinc-800 rounded-full overflow-hidden">
              {clampedPct !== null ? (
                <div
                  className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-500 rounded-full"
                  style={{ width: `${Math.max(4, clampedPct)}%` }}
                />
              ) : (
                <div className="h-full w-1/3 bg-blue-600 dark:bg-blue-500 rounded-full animate-pulse" />
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-stone-400 dark:text-zinc-500 font-mono pt-0.5">
            <span>Elapsed: {elapsedSec}s</span>
            {userTyping && <span className="text-blue-600 dark:text-blue-400 font-medium">Minimised while typing</span>}
          </div>
        </div>
      )}
    </div>
  );
};

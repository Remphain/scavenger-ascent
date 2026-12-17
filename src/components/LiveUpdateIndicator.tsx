import React, { useEffect, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Loader2, X } from 'lucide-react';

interface LiveUpdateIndicatorProps {
  isIngesting: boolean;
  activityLabel?: string;
  progressPercent?: number;
  etaSeconds?: number;
  onDismiss: () => void;
}

export const LiveUpdateIndicator: React.FC<LiveUpdateIndicatorProps> = ({
  isIngesting,
  activityLabel = 'Scavenging web sources & verifying documentary evidence...',
  progressPercent = 45,
  etaSeconds = 12,
  onDismiss,
}) => {
  const [minimized, setMinimized] = useState(true);
  const [userTyping, setUserTyping] = useState(false);

  // Auto-minimize when typing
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
      setTimeout(() => {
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

  return (
    <div className="fixed top-16 right-4 z-40 max-w-sm w-auto transition-all duration-200">
      {minimized ? (
        <button
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 px-3 py-1.5 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 text-slate-900 dark:text-slate-100 rounded-md text-xs font-medium backdrop-blur border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] transition-colors whitespace-nowrap"
          aria-label="Expand live update progress"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2962FF] dark:text-[#60A5FA]" />
          <span className="font-mono-tabular">Live Activity · {progressPercent}%</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-75" />
        </button>
      ) : (
        <div className="p-3.5 bg-[#FFFFFF]/95 dark:bg-[#1E222D]/95 backdrop-blur border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg space-y-2.5 w-80">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100">
              <Activity className="w-4 h-4 text-[#2962FF] dark:text-[#60A5FA]" />
              <span>Live Intelligence Activity</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMinimized(true)}
                className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 rounded"
                aria-label="Minimize progress"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                onClick={onDismiss}
                className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 rounded"
                aria-label="Dismiss progress widget"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-zinc-400">
              <span className="truncate pr-2">{activityLabel}</span>
              <span className="font-mono-tabular shrink-0">{progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 bg-stone-100 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-500 rounded-full"
                style={{ width: `${Math.max(5, Math.min(100, progressPercent))}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-stone-400 dark:text-zinc-500 font-mono pt-0.5">
            <span>Est. completion: ~{etaSeconds}s</span>
            {userTyping && <span className="text-blue-600 dark:text-blue-400 font-medium">Minimised while typing</span>}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Lightbulb,
  Minimize2,
  Navigation,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  findGuideDestination,
  GUIDE_CATALOG,
  QUICK_GUIDE_IDS,
  type GuideDestination,
  type GuideStep,
} from '../lib/guideCatalog.ts';

const COMPLETED_KEY = 'scav_guide_completed_v1';

interface InteractiveGuideWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGoToDestination: (dest: GuideDestination) => void;
  onProgressChange?: (label: string | null) => void;
}

function loadCompleted(): string[] {
  try {
    const raw = localStorage.getItem(COMPLETED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCompleted(ids: string[]) {
  try {
    localStorage.setItem(COMPLETED_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota issues
  }
}

function stepBadge(kind: GuideStep['kind']) {
  switch (kind) {
    case 'configure':
      return {
        label: 'Configure',
        cls: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300',
        icon: <Settings className="w-3 h-3" />,
      };
    case 'tip':
      return {
        label: 'Tip / Fix',
        cls: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
        icon: <Lightbulb className="w-3 h-3" />,
      };
    case 'navigate':
      return {
        label: 'Directions',
        cls: 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300',
        icon: <Navigation className="w-3 h-3" />,
      };
    default:
      return {
        label: 'How to use',
        cls: 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300',
        icon: <Sparkles className="w-3 h-3" />,
      };
  }
}

export const InteractiveGuideWidget: React.FC<InteractiveGuideWidgetProps> = ({
  open,
  onOpenChange,
  onGoToDestination,
  onProgressChange,
}) => {
  const [query, setQuery] = useState('');
  const [noMatchHint, setNoMatchHint] = useState(false);
  const [suggestions, setSuggestions] = useState<GuideDestination[]>([]);
  const [activeGuide, setActiveGuide] = useState<GuideDestination | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>(() => loadCompleted());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && !activeGuide) {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open, activeGuide]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!onProgressChange) return;
    if (activeGuide) {
      onProgressChange(`${stepIdx + 1}/${activeGuide.steps.length}`);
    } else {
      onProgressChange(null);
    }
  }, [activeGuide, stepIdx, onProgressChange]);

  const startGuide = (dest: GuideDestination) => {
    onGoToDestination(dest);
    setActiveGuide(dest);
    setStepIdx(0);
    onOpenChange(true);
    setNoMatchHint(false);
    setSuggestions([]);
    setQuery('');
  };

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const matches = findGuideDestination(query);
    if (!matches.length) {
      setNoMatchHint(true);
      setSuggestions([]);
      return;
    }
    startGuide(matches[0]);
    if (matches.length > 1) {
      setSuggestions(matches.slice(1));
    }
  };

  const handleEndTutorial = (markDone: boolean) => {
    if (markDone && activeGuide) {
      const next = Array.from(new Set([...completedIds, activeGuide.id]));
      setCompletedIds(next);
      saveCompleted(next);
    }
    setActiveGuide(null);
    setStepIdx(0);
    setSuggestions([]);
    setNoMatchHint(false);
    if (markDone) {
      onOpenChange(false);
    }
  };

  const quickDestinations = QUICK_GUIDE_IDS.map((id) =>
    GUIDE_CATALOG.find((g) => g.id === id)
  ).filter(Boolean) as GuideDestination[];

  if (!open) return null;

  const currentStep = activeGuide ? activeGuide.steps[stepIdx] : null;
  const badge = currentStep ? stepBadge(currentStep.kind) : null;
  const isLastStep = activeGuide ? stepIdx >= activeGuide.steps.length - 1 : false;

  return (
    <div
      className="fixed top-16 right-3 sm:right-5 z-40 w-[min(372px,calc(100vw-1.5rem))] max-h-[calc(100vh-5rem)] bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl shadow-2xl overflow-y-auto flex flex-col"
      role="region"
      aria-label="App Directions and Interactive Tutorial"
    >
      {/* Compact Header */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-[#2962FF] shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {activeGuide ? `Guide: ${activeGuide.label}` : 'Directions & Guide'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            title="Minimize to top header bar"
            aria-label="Minimize guide to header"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#2A2E39] text-slate-500 dark:text-slate-400"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleEndTutorial(false)}
            title="Close guide"
            aria-label="Close guide"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#2A2E39] text-slate-500 dark:text-slate-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mode A: Active Step-by-Step Tutorial */}
      {activeGuide && currentStep && badge ? (
        <div className="p-4 space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono-tabular">
                Step {stepIdx + 1} of {activeGuide.steps.length}
              </span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium ${badge.cls}`}>
                {badge.icon}
                {badge.label}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#2962FF] transition-all duration-300"
                style={{
                  width: `${Math.round(((stepIdx + 1) / activeGuide.steps.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {currentStep.title}
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {currentStep.body}
            </p>
          </div>

          {suggestions.length > 0 && (
            <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39] space-y-1">
              <div className="text-[10px] font-medium text-slate-400">Did you mean:</div>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => startGuide(alt)}
                    className="px-2 py-1 text-[11px] rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]"
                  >
                    {alt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131722] disabled:opacity-40"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>

            {isLastStep ? (
              <button
                type="button"
                onClick={() => handleEndTutorial(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                I got it — End
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(activeGuide.steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white"
              >
                Next
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => handleEndTutorial(false)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Ask another direction
            </button>
            <button
              type="button"
              onClick={() => handleEndTutorial(true)}
              className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
            >
              End tutorial
            </button>
          </div>
        </div>
      ) : (
        /* Mode B: Ask for Directions */
        <div className="p-4 space-y-3.5">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Ask where you want to go—I&apos;ll take you straight there and walk you through how to use it.
          </p>

          <form onSubmit={handleAsk} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setNoMatchHint(false);
                }}
                placeholder="e.g. Trading Desk, globe, Buu updater..."
                className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
              />
            </div>
            <button
              type="submit"
              disabled={!query.trim()}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white disabled:opacity-50 shrink-0"
            >
              Go
            </button>
          </form>

          {noMatchHint && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              I didn&apos;t recognize that spot—try one of the popular areas below or keywords like &ldquo;trading&rdquo;, &ldquo;sources&rdquo;, &ldquo;globe&rdquo;, &ldquo;ADRE&rdquo;, &ldquo;weather&rdquo;, or &ldquo;report&rdquo;.
            </p>
          )}

          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Quick Directions
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickDestinations.map((dest) => {
                const done = completedIds.includes(dest.id);
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => startGuide(dest)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-colors"
                  >
                    {done && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                    {dest.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Footprints,
  Lightbulb,
  MapPin,
  Minimize2,
  Navigation,
  Pause,
  Play,
  Search,
  Settings,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  classifyTutorPrompt,
  GUIDE_CATALOG,
  QUICK_GUIDE_IDS,
  WHERE_TO_DO_WHAT_MAP,
  type GuideDestination,
  type GuideStep,
} from '../lib/guideCatalog.ts';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';

const COMPLETED_KEY = 'scav_guide_completed_v1';
const MODE_KEY = 'scav_tutor_mode_v1';
const FOLLOW_PROMPTS_KEY = 'scav_tutor_follow_prompts_v1';

export type TutorMode = 'step_by_step' | 'automatic';

interface InteractiveGuideWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGoToDestination: (dest: {
    tab: TabKey;
    ascentSection?: GuideDestination['ascentSection'];
    adreSubTab?: GuideDestination['adreSubTab'];
    upgradeSubTab?: GuideDestination['upgradeSubTab'];
  }) => void;
  onProgressChange?: (label: string | null) => void;
  activeTab: TabKey;
  activeCase: InvestigationCase | null;
  isOrchestrating: boolean;
  isIngesting: boolean;
  isGeneratingReport: boolean;
  onStartOrchestration?: (question: string) => Promise<void> | void;
  onRunAutomatedIngestion?: (query: string, adapters: string[]) => Promise<void>;
  onGenerateReport?: () => Promise<void>;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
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
    // ignore storage quota errors
  }
}

function loadSavedMode(): TutorMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'automatic' ? 'automatic' : 'step_by_step';
  } catch {
    return 'step_by_step';
  }
}

function loadFollowPrompts(): boolean {
  try {
    const v = localStorage.getItem(FOLLOW_PROMPTS_KEY);
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 8 && rect.height > 8;
}

function findVisibleTarget(selectors?: string[]): HTMLElement | null {
  if (!selectors || selectors.length === 0) return null;
  for (const sel of selectors) {
    try {
      const candidates = Array.from(document.querySelectorAll<HTMLElement>(sel));
      const match = candidates.find(isElementVisible);
      if (match) return match;
    } catch {
      // ignore invalid selector
    }
  }
  return null;
}

function stepLabelMeta(kind: GuideStep['kind']) {
  switch (kind) {
    case 'configure':
      return { label: 'Configure', Icon: Settings };
    case 'tip':
      return { label: 'Check', Icon: Lightbulb };
    case 'navigate':
      return { label: 'Screen', Icon: Navigation };
    default:
      return { label: 'Do Here', Icon: Sparkles };
  }
}

export const InteractiveGuideWidget: React.FC<InteractiveGuideWidgetProps> = ({
  open,
  onOpenChange,
  onGoToDestination,
  onProgressChange,
  activeTab,
  activeCase,
  isOrchestrating,
  isIngesting,
  isGeneratingReport,
  onStartOrchestration,
  onRunAutomatedIngestion,
  onGenerateReport,
}) => {
  const [query, setQuery] = useState('');
  const [tutorMode, setTutorMode] = useState<TutorMode>(() => loadSavedMode());
  const [followPrompts, setFollowPrompts] = useState<boolean>(() => loadFollowPrompts());
  const [pendingTopicPrompt, setPendingTopicPrompt] = useState<string | null>(null);
  const [activePromptLabel, setActivePromptLabel] = useState<string | null>(null);
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const [autoStatus, setAutoStatus] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<GuideDestination[]>([]);
  const [activeGuide, setActiveGuide] = useState<GuideDestination | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [compactBar, setCompactBar] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>(() => loadCompleted());
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastScrolledStepKeyRef = useRef<string>('');
  const autoTimerRef = useRef<number | null>(null);
  const prevDocsCountRef = useRef<number>(activeCase?.docs.length || 0);
  const prevPromptSigRef = useRef<string>(activeCase?.orchestration?.startedAt || '');

  const currentStep = activeGuide ? activeGuide.steps[stepIdx] || activeGuide.steps[0] : null;
  const isLastStep = activeGuide ? stepIdx >= activeGuide.steps.length - 1 : false;

  const updateMode = (mode: TutorMode) => {
    setTutorMode(mode);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // ignore
    }
    if (mode === 'step_by_step') {
      setAutoRunning(false);
      setAutoStatus(null);
      if (autoTimerRef.current) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    }
  };

  const toggleFollowPrompts = (next: boolean) => {
    setFollowPrompts(next);
    try {
      localStorage.setItem(FOLLOW_PROMPTS_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const navigateForStep = useCallback(
    (dest: GuideDestination, step?: GuideStep) => {
      const targetTab = step?.tab || dest.tab;
      onGoToDestination({
        tab: targetTab,
        ascentSection: step?.ascentSection ?? dest.ascentSection,
        adreSubTab: step?.adreSubTab ?? dest.adreSubTab,
        upgradeSubTab: step?.upgradeSubTab ?? dest.upgradeSubTab,
      });
    },
    [onGoToDestination]
  );

  const startGuide = useCallback(
    (dest: GuideDestination, startAtStep = 0, runAutomatically = false) => {
      const clampedStep = Math.max(0, Math.min(dest.steps.length - 1, startAtStep));
      const firstStep = dest.steps[clampedStep];
      navigateForStep(dest, firstStep);
      setActiveGuide(dest);
      setStepIdx(clampedStep);
      setCompactBar(false);
      setPendingTopicPrompt(null);
      setSuggestions([]);
      setQuery('');
      onOpenChange(true);
      if (runAutomatically) {
        updateMode('automatic');
        setAutoRunning(true);
        setAutoStatus('Automatic tour active — moving through each step live...');
      } else {
        setAutoRunning(false);
        setAutoStatus(null);
      }
    },
    [navigateForStep, onOpenChange]
  );

  // Sync progress label to header Tutor button
  useEffect(() => {
    if (!onProgressChange) return;
    if (activeGuide) {
      onProgressChange(`${stepIdx + 1}/${activeGuide.steps.length}`);
    } else {
      onProgressChange(null);
    }
  }, [activeGuide, stepIdx, onProgressChange]);

  // Focus input when opening home mode
  useEffect(() => {
    if (open && !activeGuide && !compactBar) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open, activeGuide, compactBar]);

  // Escape closes / pauses cleanly
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAutoRunning(false);
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  // Listen to global prompt submissions from Overview / CleanSlate / Quick Jump
  useEffect(() => {
    const onPromptSubmitted = (e: Event) => {
      const detail = (e as CustomEvent<{ question?: string }>).detail;
      const q = detail?.question?.trim();
      if (!q) return;
      setActivePromptLabel(q);
      if (!followPrompts && !open) return;

      const promptTour = GUIDE_CATALOG.find((g) => g.id === 'prompt_along') || GUIDE_CATALOG[0];
      const startAutomatic = tutorMode === 'automatic';
      setActiveGuide(promptTour);
      setStepIdx(1); // Step 2: Honest Status / Live response
      setCompactBar(false);
      setPendingTopicPrompt(null);
      onOpenChange(true);
      if (startAutomatic) {
        setAutoRunning(true);
        setAutoStatus(`Following your prompt automatically: "${q.slice(0, 60)}"`);
      }
    };
    const onOpenTutor = () => {
      onOpenChange(true);
      setCompactBar(false);
    };
    window.addEventListener('scav-prompt-submitted', onPromptSubmitted);
    window.addEventListener('scav-open-tutor', onOpenTutor);
    return () => {
      window.removeEventListener('scav-prompt-submitted', onPromptSubmitted);
      window.removeEventListener('scav-open-tutor', onOpenTutor);
    };
  }, [followPrompts, open, tutorMode, onOpenChange]);

  // When a step changes, navigate to its tab if needed
  const goToStep = useCallback(
    (nextIdx: number) => {
      if (!activeGuide) return;
      const clamped = Math.max(0, Math.min(activeGuide.steps.length - 1, nextIdx));
      const targetStep = activeGuide.steps[clamped];
      setStepIdx(clamped);
      if (targetStep) {
        navigateForStep(activeGuide, targetStep);
      }
    },
    [activeGuide, navigateForStep]
  );

  // Measure & track live DOM target element for spotlighting
  useEffect(() => {
    if (!open || !activeGuide || !currentStep) {
      setSpotlightRect(null);
      return;
    }

    const stepKey = `${activeGuide.id}:${stepIdx}:${activeTab}`;
    let rafId = 0;

    const measure = () => {
      const target = findVisibleTarget(currentStep.targetSelectors);
      if (!target) {
        setSpotlightRect(null);
        return;
      }
      if (lastScrolledStepKeyRef.current !== stepKey) {
        lastScrolledStepKeyRef.current = stepKey;
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          target.scrollIntoView();
        }
        if (currentStep.autoAction === 'focus_prompt' && tutorMode === 'step_by_step') {
          window.setTimeout(() => {
            if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
              target.focus({ preventScroll: true });
            }
          }, 260);
        }
      }
      const r = target.getBoundingClientRect();
      const pad = 6;
      setSpotlightRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: r.height + pad * 2,
      });
    };

    const scheduleMeasure = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };

    const t1 = window.setTimeout(scheduleMeasure, 80);
    const t2 = window.setTimeout(scheduleMeasure, 340);
    window.addEventListener('scroll', scheduleMeasure, true);
    window.addEventListener('resize', scheduleMeasure);
    const poll = window.setInterval(scheduleMeasure, 700);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearInterval(poll);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleMeasure, true);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [open, activeGuide, currentStep, stepIdx, activeTab, tutorMode]);

  // Step-by-step action detection: auto-advance when user acts on Step 1 (prompts) or sources arrive
  useEffect(() => {
    if (!open || !activeGuide || activeGuide.id !== 'prompt_along') return;
    const newStart = activeCase?.orchestration?.startedAt || '';
    if (stepIdx === 0 && newStart && newStart !== prevPromptSigRef.current) {
      prevPromptSigRef.current = newStart;
      goToStep(1);
    }
    const curDocs = activeCase?.docs.length || 0;
    if (stepIdx === 1 && curDocs > prevDocsCountRef.current && tutorMode === 'step_by_step') {
      prevDocsCountRef.current = curDocs;
    } else {
      prevDocsCountRef.current = curDocs;
    }
  }, [open, activeGuide, stepIdx, activeCase?.orchestration?.startedAt, activeCase?.docs.length, tutorMode, goToStep]);

  // Automatic Mode progression engine
  useEffect(() => {
    if (autoTimerRef.current) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (!open || !autoRunning || tutorMode !== 'automatic' || !activeGuide) return;

    // On prompt_along: wait briefly if orchestrating, then move through Sources -> Evidence -> Report cleanly
    if (activeGuide.id === 'prompt_along') {
      if (stepIdx === 0) {
        if (activeCase?.question?.trim() && onStartOrchestration && !isOrchestrating) {
          setAutoStatus(`Running prompt automatically: "${activeCase.question.slice(0, 56)}"`);
          void onStartOrchestration(activeCase.question);
          autoTimerRef.current = window.setTimeout(() => goToStep(1), 1600);
        } else {
          setAutoStatus('Waiting for a question — enter one above or tap Run Sample.');
        }
        return;
      }

      if (stepIdx === 1) {
        if (isOrchestrating) {
          setAutoStatus('Gathering public records & checking AI/search keys...');
          autoTimerRef.current = window.setTimeout(() => goToStep(2), 3400);
        } else {
          setAutoStatus(
            activeCase?.orchestration?.missingKeyNotice
              ? 'No AI/search key active — moving to Sources so you can inspect retrieved records.'
              : 'Moving to Sources so you can see where documents came from.'
          );
          autoTimerRef.current = window.setTimeout(() => goToStep(2), 3200);
        }
        return;
      }

      if (stepIdx === 2) {
        if (
          activeCase &&
          activeCase.docs.length === 0 &&
          activeCase.question.trim() &&
          onRunAutomatedIngestion &&
          !isIngesting
        ) {
          setAutoStatus('Auto-fetching public sources for your question...');
          void onRunAutomatedIngestion(activeCase.question, [
            'impartial_news',
            'academic',
            'primary_records',
          ]);
        } else {
          setAutoStatus(
            `Showing ${activeCase?.docs.length || 0} source(s). Next: checking claims & Evidence against...`
          );
        }
        autoTimerRef.current = window.setTimeout(() => goToStep(3), 4200);
        return;
      }

      if (stepIdx === 3) {
        setAutoStatus(
          `Showing ${activeCase?.edges.length || 0} claim(s) with 1–7 grades & Evidence against. Next: Report...`
        );
        autoTimerRef.current = window.setTimeout(() => goToStep(4), 4200);
        return;
      }

      if (stepIdx === 4) {
        if (activeCase && !activeCase.structuredReport && onGenerateReport && !isGeneratingReport) {
          setAutoStatus('Auto-building your balanced Unbiased Report...');
          void onGenerateReport();
        } else {
          setAutoStatus('Automatic tour complete — everything stays saved when you close.');
          setAutoRunning(false);
        }
        return;
      }
    } else {
      // Generic multi-step destination automatic advance
      if (!isLastStep) {
        setAutoStatus(`Auto-advancing to step ${stepIdx + 2} of ${activeGuide.steps.length}...`);
        autoTimerRef.current = window.setTimeout(() => goToStep(stepIdx + 1), 4000);
      } else {
        setAutoStatus('Reached the final step of this walkthrough.');
        setAutoRunning(false);
      }
    }

    return () => {
      if (autoTimerRef.current) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [
    open,
    autoRunning,
    tutorMode,
    activeGuide,
    stepIdx,
    isLastStep,
    activeCase,
    isOrchestrating,
    isIngesting,
    isGeneratingReport,
    goToStep,
    onStartOrchestration,
    onRunAutomatedIngestion,
    onGenerateReport,
  ]);

  const handleAskTutor = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;

    const classified = classifyTutorPrompt(raw);
    if (classified.intent === 'app_help') {
      setPendingTopicPrompt(null);
      const best = classified.matches[0];
      startGuide(best, 0, tutorMode === 'automatic');
      if (classified.matches.length > 1) {
        setSuggestions(classified.matches.slice(1));
      }
      return;
    }

    // Topic prompt: let the user immediately pick Step-by-Step OR Automatic
    setPendingTopicPrompt(raw);
    setSuggestions([]);
  };

  const launchTopicWithMode = async (topic: string, mode: TutorMode) => {
    updateMode(mode);
    setPendingTopicPrompt(null);
    setActivePromptLabel(topic);
    const promptTour = GUIDE_CATALOG.find((g) => g.id === 'prompt_along') || GUIDE_CATALOG[0];

    if (mode === 'automatic') {
      setActiveGuide(promptTour);
      setStepIdx(1);
      setCompactBar(false);
      setAutoRunning(true);
      setAutoStatus(`Running "${topic.slice(0, 56)}" automatically and walking you through...`);
      onGoToDestination({ tab: 'overview' });
      if (onStartOrchestration) {
        await onStartOrchestration(topic);
      }
    } else {
      startGuide(promptTour, 0, false);
      setAutoStatus(
        `Try typing "${topic}" in the highlighted box above and tap Investigate (or tap Run For Me below).`
      );
    }
  };

  const handleEndTutorial = (markDone: boolean) => {
    setAutoRunning(false);
    setAutoStatus(null);
    if (markDone && activeGuide) {
      const next = Array.from(new Set([...completedIds, activeGuide.id]));
      setCompletedIds(next);
      saveCompleted(next);
    }
    setActiveGuide(null);
    setStepIdx(0);
    setSuggestions([]);
    setPendingTopicPrompt(null);
    if (markDone) {
      onOpenChange(false);
    }
  };

  const quickDestinations = useMemo(
    () =>
      QUICK_GUIDE_IDS.map((id) => GUIDE_CATALOG.find((g) => g.id === id)).filter(
        Boolean
      ) as GuideDestination[],
    []
  );

  // Determine smart card vertical placement on desktop so it never hides the spotlighted target
  const placeCardBottom = useMemo(() => {
    if (!spotlightRect) return false;
    const centerY = spotlightRect.top + spotlightRect.height / 2;
    return centerY < window.innerHeight * 0.45;
  }, [spotlightRect]);

  if (!open) return null;

  const badge = currentStep ? stepLabelMeta(currentStep.kind) : null;
  const BadgeIcon = badge?.Icon;

  const spotlightPortal =
    activeGuide && spotlightRect && typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-hidden="true"
            className="fixed inset-0 z-[44] pointer-events-none overflow-hidden"
          >
            <div
              className="fixed rounded-xl transition-all duration-200 border-2 border-[#2962FF] dark:border-cyan-400"
              style={{
                top: spotlightRect.top,
                left: spotlightRect.left,
                width: spotlightRect.width,
                height: spotlightRect.height,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.42), 0 0 0 4px rgba(41, 98, 255, 0.25)',
              }}
            >
              <span
                className="absolute -top-7 left-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2962FF] text-white text-[11px] font-semibold shadow-md whitespace-nowrap"
              >
                <Crosshair className="w-3 h-3" />
                Step {stepIdx + 1} · Here
              </span>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {spotlightPortal}
      <div
        className={`fixed z-50 right-3 sm:right-5 left-3 sm:left-auto sm:w-[392px] bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          compactBar
            ? 'bottom-3 sm:bottom-5 max-h-[64px]'
            : placeCardBottom
            ? 'bottom-3 sm:bottom-5 max-h-[62vh] sm:max-h-[78vh]'
            : 'bottom-3 sm:bottom-auto sm:top-16 max-h-[62vh] sm:max-h-[calc(100vh-5rem)]'
        }`}
        role="dialog"
        aria-label="Interactive App Tutor"
      >
        {/* Top Tutor Header */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#2A2E39] flex items-center justify-between gap-2 bg-slate-50/90 dark:bg-[#131722] shrink-0">
          <button
            type="button"
            onClick={() => compactBar && setCompactBar(false)}
            className="flex items-center gap-2 min-w-0 text-left min-h-[36px]"
          >
            <Compass className="w-4 h-4 text-[#2962FF] dark:text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {activeGuide
                  ? `${activeGuide.label}`
                  : 'App Tutor — What Do I Do Where?'}
              </div>
              {compactBar && currentStep && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Step {stepIdx + 1}/{activeGuide?.steps.length}: {currentStep.title}
                </div>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {activeGuide && (
              <button
                type="button"
                onClick={() => setCompactBar((v) => !v)}
                title={compactBar ? 'Expand Tutor' : 'Shrink while reading page'}
                aria-label={compactBar ? 'Expand Tutor' : 'Shrink Tutor'}
                className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2A2E39] text-slate-500 dark:text-slate-400 min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                {compactBar ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setAutoRunning(false);
                onOpenChange(false);
              }}
              title="Minimize to top bar"
              aria-label="Minimize Tutor"
              className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2A2E39] text-slate-500 dark:text-slate-400 min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleEndTutorial(false)}
              title="Close Tutor"
              aria-label="Close Tutor"
              className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2A2E39] text-slate-500 dark:text-slate-400 min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!compactBar && (
          <div className="overflow-y-auto flex-1">
            {/* Mode Switcher: Two clear choices (Step-by-Step vs Automatic) */}
            <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-[#2A2E39]/70 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Teaching mode:
              </span>
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
                role="group"
                aria-label="Choose Step-by-Step or Automatic tutor mode"
              >
                <button
                  type="button"
                  onClick={() => updateMode('step_by_step')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap min-h-[32px] ${
                    tutorMode === 'step_by_step'
                      ? 'bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Footprints className="w-3 h-3" />
                  Step-by-Step
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateMode('automatic');
                    if (activeGuide) setAutoRunning(true);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap min-h-[32px] ${
                    tutorMode === 'automatic'
                      ? 'bg-[#2962FF] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  Automatic
                </button>
              </div>
            </div>

            {activeGuide && currentStep && badge && BadgeIcon ? (
              /* MODE A: Active Live Spotlight Walkthrough */
              <div className="p-4 space-y-3.5">
                {activePromptLabel && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg px-3 py-2">
                    Following prompt: <strong className="text-slate-900 dark:text-white">&ldquo;{activePromptLabel}&rdquo;</strong>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular font-medium">
                      Step {stepIdx + 1} of {activeGuide.steps.length}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2962FF] dark:text-cyan-400">
                      <BadgeIcon className="w-3.5 h-3.5" />
                      {badge.label}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#2962FF] dark:bg-cyan-400 transition-all duration-300"
                      style={{
                        width: `${Math.round(((stepIdx + 1) / activeGuide.steps.length) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {currentStep.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {currentStep.body}
                  </p>
                  {currentStep.doHereHint && (
                    <div className="text-[11px] text-blue-800 dark:text-cyan-200 bg-blue-50/80 dark:bg-cyan-950/30 border border-blue-200/80 dark:border-cyan-800/60 rounded-lg px-2.5 py-2 flex items-start gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2962FF] dark:text-cyan-400" />
                      <span>{currentStep.doHereHint}</span>
                    </div>
                  )}
                </div>

                {autoStatus && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg px-2.5 py-2">
                    {autoStatus}
                  </div>
                )}

                {tutorMode === 'automatic' && (
                  <div className="flex items-center gap-2">
                    {autoRunning ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAutoRunning(false);
                          setAutoStatus('Paused. Tap Resume or switch to Step-by-Step.');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 min-h-[40px]"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        Pause Automatic
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAutoRunning(true)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] min-h-[40px]"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Resume Automatic
                      </button>
                    )}
                  </div>
                )}

                {activeGuide.id === 'prompt_along' && stepIdx === 0 && !activeCase?.question && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void launchTopicWithMode(
                          'Who has identifiable financial interests?',
                          tutorMode
                        )
                      }
                      className="w-full px-3 py-2 text-xs font-medium text-left rounded-lg border border-slate-200 dark:border-[#2A2E39] hover:border-[#2962FF] text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#131722] min-h-[40px]"
                    >
                      Try sample prompt: &ldquo;Who has identifiable financial interests?&rdquo;
                    </button>
                  </div>
                )}

                {suggestions.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500">Related screens:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => startGuide(alt, 0, tutorMode === 'automatic')}
                          className="px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF]"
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
                    onClick={() => {
                      setAutoRunning(false);
                      goToStep(stepIdx - 1);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131722] disabled:opacity-40 min-h-[40px]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>

                  {isLastStep ? (
                    <button
                      type="button"
                      onClick={() => handleEndTutorial(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white min-h-[40px]"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Done — I know where to go
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoRunning(false);
                        goToStep(stepIdx + 1);
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white min-h-[40px]"
                    >
                      Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoRunning(false);
                      setActiveGuide(null);
                      setStepIdx(0);
                      setAutoStatus(null);
                    }}
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 py-1"
                  >
                    ← Back to App Map
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEndTutorial(true)}
                    className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline py-1"
                  >
                    Finish tour
                  </button>
                </div>
              </div>
            ) : (
              /* MODE B: "What Do I Do Where?" Map & Prompt Entry */
              <div className="p-4 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Ask where something is—or type a question you want to investigate and pick <strong>Step-by-Step</strong> or <strong>Automatic</strong>.
                  </p>
                  <form onSubmit={handleAskTutor} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPendingTopicPrompt(null);
                        }}
                        placeholder="Ask 'where are sources?' or a topic..."
                        className="w-full pl-8 pr-2.5 py-2.5 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!query.trim()}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] hover:bg-[#1E53E5] text-white disabled:opacity-50 shrink-0 min-h-[40px]"
                    >
                      Go
                    </button>
                  </form>
                </div>

                {pendingTopicPrompt && (
                  <div className="p-3 rounded-xl border border-[#2962FF]/40 bg-blue-50/60 dark:bg-blue-950/20 space-y-2.5">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      How should we handle &ldquo;{pendingTopicPrompt}&rdquo;?
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void launchTopicWithMode(pendingTopicPrompt, 'step_by_step')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-100 hover:border-[#2962FF] min-h-[40px]"
                      >
                        <Footprints className="w-3.5 h-3.5 text-[#2962FF]" />
                        Step-by-Step
                      </button>
                      <button
                        type="button"
                        onClick={() => void launchTopicWithMode(pendingTopicPrompt, 'automatic')}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] min-h-[40px]"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Run Automatically
                      </button>
                    </div>
                  </div>
                )}

                {/* Primary Prompt-Along CTA */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const tour = GUIDE_CATALOG.find((g) => g.id === 'prompt_along')!;
                      startGuide(tour, 0, false);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-800 dark:text-slate-100 hover:border-[#2962FF] min-h-[44px]"
                  >
                    <Footprints className="w-3.5 h-3.5 text-[#2962FF]" />
                    Step-by-Step Tour
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tour = GUIDE_CATALOG.find((g) => g.id === 'prompt_along')!;
                      startGuide(tour, activeCase?.question ? 1 : 0, true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] min-h-[44px]"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Auto Tour
                  </button>
                </div>

                {/* Clear 5-place "What do I do where?" answer */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    What do I do where? (Tap any spot to go there)
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-xl overflow-hidden">
                    {WHERE_TO_DO_WHAT_MAP.map((place) => {
                      const isHere = activeTab === place.tab;
                      const matchedGuide =
                        GUIDE_CATALOG.find((g) => g.id === place.guideId) || GUIDE_CATALOG[0];
                      return (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() =>
                            startGuide(
                              matchedGuide,
                              place.id === 'ask' ? 0 : 0,
                              tutorMode === 'automatic'
                            )
                          }
                          className="w-full text-left px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-[#131722] transition-colors flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <MapPin className="w-3 h-3 text-[#2962FF] dark:text-cyan-400 shrink-0" />
                              <span>{place.where}</span>
                              {isHere && (
                                <span className="text-[10px] font-normal text-emerald-700 dark:text-emerald-400">
                                  · You are here
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                              {place.whatToDo}
                            </p>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Jumps to other areas */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    More tools
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {quickDestinations.map((dest) => {
                      const done = completedIds.includes(dest.id);
                      return (
                        <button
                          key={dest.id}
                          type="button"
                          onClick={() => startGuide(dest, 0, tutorMode === 'automatic')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] transition-colors"
                        >
                          {done && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                          {dest.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#2A2E39] text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                  <span>Coach me automatically when I submit a prompt</span>
                  <input
                    type="checkbox"
                    checked={followPrompts}
                    onChange={(e) => toggleFollowPrompts(e.target.checked)}
                    className="rounded border-slate-300 text-[#2962FF] focus:ring-[#2962FF]"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};

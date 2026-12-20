import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { CloneLesson } from '../data/educationAcademy.ts';
import { formatRegionalGradeBand } from '../data/sadcSchoolCurricula.ts';

const CLASS_STATE_KEY = 'scav_interactive_class_state_v1';

interface SavedClassEntry {
  checkedSteps: number[];
  notes: string;
  selectedOption: number | null;
  submittedCheck: boolean;
  elapsedSeconds: number;
}

type SavedClassMap = Record<string, SavedClassEntry>;

function loadClassMap(): SavedClassMap {
  try {
    const raw = localStorage.getItem(CLASS_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveClassMap(map: SavedClassMap): void {
  try {
    localStorage.setItem(CLASS_STATE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function formatTimer(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface InteractiveClassSessionProps {
  lesson: CloneLesson;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  prevLabel?: string;
  nextLabel?: string;
  isCompleted: boolean;
  onToggleComplete: () => void;
}

export const InteractiveClassSession: React.FC<InteractiveClassSessionProps> = ({
  lesson,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  prevLabel,
  nextLabel,
  isCompleted,
  onToggleComplete,
}) => {
  const [entry, setEntry] = useState<SavedClassEntry>(() => {
    const all = loadClassMap();
    return (
      all[lesson.id] || {
        checkedSteps: [],
        notes: '',
        selectedOption: null,
        submittedCheck: false,
        elapsedSeconds: 0,
      }
    );
  });
  const [timerRunning, setTimerRunning] = useState(false);
  const [showWorkedExample, setShowWorkedExample] = useState(false);

  // Sync when switching classes/lessons
  useEffect(() => {
    const all = loadClassMap();
    setEntry(
      all[lesson.id] || {
        checkedSteps: [],
        notes: '',
        selectedOption: null,
        submittedCheck: false,
        elapsedSeconds: 0,
      }
    );
    setTimerRunning(false);
    setShowWorkedExample(false);
  }, [lesson.id]);

  // Persist updates
  const persistEntry = (updater: (prev: SavedClassEntry) => SavedClassEntry) => {
    setEntry((prev) => {
      const next = updater(prev);
      const all = loadClassMap();
      all[lesson.id] = next;
      saveClassMap(all);
      return next;
    });
  };

  // Live class timer
  useEffect(() => {
    if (!timerRunning) return;
    const handle = window.setInterval(() => {
      persistEntry((prev) => ({ ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }));
    }, 1000);
    return () => window.clearInterval(handle);
  }, [timerRunning, lesson.id]);

  const toggleStep = (idx: number) => {
    persistEntry((prev) => {
      const has = prev.checkedSteps.includes(idx);
      return {
        ...prev,
        checkedSteps: has
          ? prev.checkedSteps.filter((i) => i !== idx)
          : [...prev.checkedSteps, idx],
      };
    });
  };

  const steps = lesson.interactiveSteps || [];
  const stepPct = steps.length > 0 ? Math.round((entry.checkedSteps.length / steps.length) * 100) : 0;
  const check = lesson.quickCheck;
  const isCheckCorrect =
    Boolean(check && entry.submittedCheck && entry.selectedOption === check.correctIndex);

  return (
    <div className="space-y-4">
      {/* Country Learning Requirement Banner */}
      {lesson.countryRequirement && (
        <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 text-[11px] text-emerald-950 dark:text-emerald-100 flex items-start gap-2">
          <Globe className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
          <div className="space-y-0.5">
            <div className="font-bold uppercase tracking-wide text-[10px] text-emerald-800 dark:text-emerald-300">
              Country-Specific Learning Requirement
            </div>
            <div>{lesson.countryRequirement}</div>
            {lesson.periodsSummary && (
              <div className="font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
                Class schedule: {lesson.periodsSummary}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Class Session Timer Bar */}
      <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs">
          <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span className="font-bold text-stone-800 dark:text-zinc-100">
            Live Class Timer:
          </span>
          <span className="font-mono font-bold text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60">
            {formatTimer(entry.elapsedSeconds)}
          </span>
          <span className="text-[11px] text-stone-500 dark:text-zinc-400">
            of {Math.round((lesson.durationMinutes / 60) * 10) / 10}h target
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
              timerRunning
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-blue-700 hover:bg-blue-800 text-white'
            }`}
          >
            {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {timerRunning ? 'Pause Class' : entry.elapsedSeconds > 0 ? 'Resume Class' : 'Start Class'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              persistEntry((prev) => ({ ...prev, elapsedSeconds: 0 }));
            }}
            title="Reset class timer"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive 5-Step Classroom Flow */}
      {steps.length > 0 && (
        <div className="p-3.5 rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Interactive Class Steps
            </div>
            <span className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 font-semibold">
              {entry.checkedSteps.length}/{steps.length} ({stepPct}%)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${stepPct}%` }}
            />
          </div>
          <div className="space-y-1.5">
            {steps.map((step, i) => {
              const checked = entry.checkedSteps.includes(i);
              return (
                <label
                  key={i}
                  className={`flex items-start gap-2.5 p-2 rounded-md text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 line-through decoration-emerald-500/60'
                      : 'hover:bg-stone-50 dark:hover:bg-zinc-800/50 text-stone-700 dark:text-zinc-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStep(i)}
                    className="mt-0.5 rounded border-stone-300 accent-emerald-600"
                  />
                  <span>{step}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Worked Example (Reveal on Demand) */}
      {lesson.workedExample && (
        <div className="p-3.5 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
              Guided Worked Example
            </div>
            <button
              type="button"
              onClick={() => setShowWorkedExample((s) => !s)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/60"
            >
              {showWorkedExample ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {showWorkedExample ? 'Hide Solution' : 'Reveal Worked Solution'}
            </button>
          </div>
          {showWorkedExample ? (
            <p className="text-xs text-stone-800 dark:text-zinc-200 leading-relaxed bg-white/80 dark:bg-zinc-900/70 p-2.5 rounded border border-indigo-200/60 dark:border-indigo-800/40">
              {lesson.workedExample}
            </p>
          ) : (
            <p className="text-[11px] italic text-indigo-800/80 dark:text-indigo-300/80">
              Attempt the problem in your notes first, then reveal the model worked solution to verify your steps.
            </p>
          )}
        </div>
      )}

      {/* Class Activity & Interactive Notebook */}
      {(lesson.classActivity || lesson.homeworkTask) && (
        <div className="p-3.5 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-950/50 space-y-2.5">
          {lesson.classActivity && (
            <div className="text-xs text-stone-800 dark:text-zinc-200 leading-relaxed">
              <strong className="text-stone-900 dark:text-zinc-50 flex items-center gap-1.5 mb-1">
                <PenLine className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                In-Class Practice Workspace
              </strong>
              <p>{lesson.classActivity}</p>
            </div>
          )}
          <textarea
            value={entry.notes}
            onChange={(e) => persistEntry((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Write your class work, solution steps, or lesson notes here (saved automatically on this device)..."
            rows={3}
            className="w-full p-2.5 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          {lesson.homeworkTask && (
            <div className="text-[11px] text-stone-600 dark:text-zinc-300 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded p-2">
              <strong className="text-stone-800 dark:text-zinc-100">Homework &amp; Active Recall:</strong>{' '}
              {lesson.homeworkTask}
            </div>
          )}
        </div>
      )}

      {/* Instant In-Class Quick Knowledge Check */}
      {check && (
        <div className="p-3.5 rounded-lg border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" />
              Instant Class Quick Check
            </div>
            {entry.submittedCheck && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  isCheckCorrect
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {isCheckCorrect
                  ? `Pass · ${formatRegionalGradeBand(100, lesson.countryCode || 'ZA')}`
                  : 'Try Again'}
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-stone-900 dark:text-zinc-100 leading-relaxed">
            {check.question}
          </p>
          <div className="space-y-1.5">
            {check.options.map((opt, idx) => {
              const selected = entry.selectedOption === idx;
              const isAnswer = idx === check.correctIndex;
              let cls =
                'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800';
              if (entry.submittedCheck) {
                if (isAnswer) {
                  cls =
                    'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-100 font-semibold';
                } else if (selected && !isAnswer) {
                  cls =
                    'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-100';
                }
              } else if (selected) {
                cls =
                  'bg-blue-100 dark:bg-blue-950/60 border-blue-600 text-blue-900 dark:text-blue-100 font-semibold';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    persistEntry((prev) => ({
                      ...prev,
                      selectedOption: idx,
                      submittedCheck: false,
                    }))
                  }
                  className={`w-full text-left px-3 py-2 rounded-md border text-xs transition-colors ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={entry.selectedOption === null}
              onClick={() => persistEntry((prev) => ({ ...prev, submittedCheck: true }))}
              className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
            >
              Check Answer
            </button>
            {entry.submittedCheck && !isCheckCorrect && (
              <button
                type="button"
                onClick={() =>
                  persistEntry((prev) => ({
                    ...prev,
                    selectedOption: null,
                    submittedCheck: false,
                  }))
                }
                className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800"
              >
                Retry
              </button>
            )}
          </div>
          {entry.submittedCheck && (
            <p className="text-[11px] text-stone-700 dark:text-zinc-300 leading-relaxed pt-1 border-t border-blue-200/70 dark:border-blue-800/50">
              <strong>Feedback:</strong> {check.explanation}
            </p>
          )}
        </div>
      )}

      {/* Prev / Complete / Next Class Navigation */}
      <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={!hasPrev}
          onClick={onPrev}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 text-xs font-semibold disabled:opacity-35 hover:bg-stone-100 dark:hover:bg-zinc-800"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {prevLabel || 'Previous Class'}
        </button>
        <button
          type="button"
          onClick={onToggleComplete}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            isCompleted
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {isCompleted ? 'Class Completed' : 'Complete Class & Save'}
        </button>
        <button
          type="button"
          disabled={!hasNext}
          onClick={onNext}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 text-xs font-semibold disabled:opacity-35 hover:bg-stone-100 dark:hover:bg-zinc-800"
        >
          {nextLabel || 'Next Class'}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

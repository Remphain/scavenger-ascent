import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  PenLine,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { CapsWeeklyLessonPackage } from '../data/saCapsAtpContent.ts';
import { ArithmeticSequenceVisual } from './ArithmeticSequenceVisual.tsx';
import { DynamicConceptVisual } from './DynamicConceptVisual.tsx';
import {
  GlossaryDetailModal,
  GlossaryPillStrip,
  TappableText,
  type GlossaryItem,
} from './TappableText.tsx';

interface NonLanguageLessonViewerProps {
  lessonPackage: CapsWeeklyLessonPackage;
  onReplyToAndre?: (prompt: string) => void;
}

const STEP_TITLES = [
  { id: 0, label: 'Explanation', shortLabel: '1. Explanation' },
  { id: 1, label: 'Moving Visual', shortLabel: '2. Picture' },
  { id: 2, label: 'Key Formula & Rules', shortLabel: '3. Formula / Rule' },
  { id: 3, label: 'Short Exercise', shortLabel: '4. Exercise' },
  { id: 4, label: 'One-Screen Summary', shortLabel: '5. Summary' },
];

export const NonLanguageLessonViewer: React.FC<NonLanguageLessonViewerProps> = ({
  lessonPackage,
  onReplyToAndre,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedGlossaryTerm, setSelectedGlossaryTerm] = useState<GlossaryItem | null>(null);
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});
  const [revealedSelfCheck, setRevealedSelfCheck] = useState(false);

  useEffect(() => {
    setCurrentStep(0);
    setSelectedGlossaryTerm(null);
    setRevealedHints({});
    setRevealedSolutions({});
    setRevealedSelfCheck(false);
  }, [lessonPackage.key]);

  const structured = lessonPackage.structuredLesson;
  if (!structured) {
    return null;
  }

  const glossaryTerms = structured.glossaryTerms || [];

  const handleNext = () => {
    if (currentStep < STEP_TITLES.length - 1) {
      setCurrentStep((s) => s + 1);
    } else if (onReplyToAndre) {
      onReplyToAndre(
        `Hi Andre! I just finished the one-screen summary for "${structured.heading}". Can you quiz me or help me with an exercise?`
      );
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((s) => s - 1);
    }
  };

  const isChecked = lessonPackage.verificationStatus === 'checked';

  return (
    <div className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm space-y-0">
      {/* Top Header: Verification Badge & Stepper Progress */}
      <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-950/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-stone-600 dark:text-zinc-400">
              {lessonPackage.gradeLabel} · {lessonPackage.subjectTitle} (Term {lessonPackage.term}, Week {lessonPackage.weekInTerm})
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                isChecked
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
              }`}
            >
              {isChecked
                ? `Checked${lessonPackage.sourceRef ? ` · ${lessonPackage.sourceRef}` : ''}`
                : 'Not yet checked'}
            </span>
          </div>

          <div className="text-xs font-mono text-stone-500 dark:text-zinc-400">
            Part {currentStep + 1} of 5: {STEP_TITLES[currentStep].label}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-1.5 bg-stone-200 dark:bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-300 ease-out"
            style={{ width: `${((currentStep + 1) / 5) * 100}%` }}
          />
        </div>

        {/* Stepper Tabs (Clickable) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
          {STEP_TITLES.map((st) => {
            const isActive = st.id === currentStep;
            const isPassed = st.id < currentStep;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setCurrentStep(st.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors text-center truncate ${
                  isActive
                    ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-sm'
                    : isPassed
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                      : 'bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-400 border border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800'
                }`}
              >
                {st.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Body (One part shown at a time) */}
      <div className="p-4 sm:p-6 min-h-[380px] flex flex-col justify-between">
        {/* PART 0: HEADING & SHORT EXPLANATION */}
        {currentStep === 0 && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                1. Lesson Heading &amp; Explanation
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-zinc-50 leading-tight">
                {structured.heading}
              </h2>
            </div>

            <div className="p-4 sm:p-5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/70 space-y-3">
              <div className="text-xs sm:text-sm text-stone-800 dark:text-zinc-200 leading-relaxed space-y-2.5 whitespace-pre-line font-normal">
                <TappableText
                  text={structured.shortExplanation}
                  glossaryTerms={glossaryTerms}
                  onSelectTerm={setSelectedGlossaryTerm}
                />
              </div>

              <div className="pt-2 text-[11px] text-stone-500 dark:text-zinc-400 flex items-center gap-1.5 border-t border-stone-200 dark:border-zinc-800">
                <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Tip: Tap any underlined green word above to see its mathematical definition and an example.</span>
              </div>
            </div>

            <GlossaryPillStrip
              terms={glossaryTerms}
              onSelectTerm={setSelectedGlossaryTerm}
            />
          </div>
        )}

        {/* PART 1: PICTURE / MOVING VISUAL */}
        {currentStep === 1 && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                2. Picture / Moving Visual
              </div>
              <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-100">
                {structured.visual.title}
              </h3>
            </div>

            {structured.visual.kind === 'animated_arithmetic_sequence' ? (
              <ArithmeticSequenceVisual
                initialA={structured.visual.initialA ?? 7}
                initialD={structured.visual.initialD ?? 4}
              />
            ) : (
              <DynamicConceptVisual
                title={structured.visual.title}
                caption={structured.visual.caption}
              />
            )}

            <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs text-stone-600 dark:text-zinc-300">
              <span className="font-semibold text-stone-900 dark:text-zinc-100">Visual Takeaway: </span>
              {structured.visual.caption}
            </div>
          </div>
        )}

        {/* PART 2: KEY FORMULA OR RULE WITH SYMBOLS EXPLAINED */}
        {currentStep === 2 && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                3. Key Formula &amp; Rule with Symbols Explained
              </div>
              <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-100">
                {structured.keyFormulaRule?.hasFormula ? 'Core Formula & Variable Breakdown' : 'Core Rule & Principle'}
              </h3>
            </div>

            {/* Formula Block (if subject has formulas) */}
            {structured.keyFormulaRule?.hasFormula && structured.keyFormulaRule.formula && (
              <div className="p-4 sm:p-5 rounded-xl bg-stone-900 text-white border border-stone-800 space-y-2 text-center shadow-inner">
                <div className="text-xs uppercase tracking-wider font-semibold text-stone-400">
                  Official DBE CAPS Formula
                </div>
                <div className="text-xl sm:text-2xl font-mono font-bold text-emerald-400 py-1">
                  {structured.keyFormulaRule.formula}
                </div>
                {structured.keyFormulaRule.secondaryFormula && (
                  <div className="text-sm sm:text-base font-mono font-semibold text-amber-300">
                    {structured.keyFormulaRule.secondaryFormula}
                  </div>
                )}
              </div>
            )}

            {/* Plain-English Rule Statement */}
            <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 space-y-1.5">
              <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                Rule in Plain English:
              </div>
              <p className="text-xs text-stone-800 dark:text-zinc-200 leading-relaxed">
                <TappableText
                  text={structured.keyFormulaRule?.ruleStatement || ''}
                  glossaryTerms={glossaryTerms}
                  onSelectTerm={setSelectedGlossaryTerm}
                />
              </p>
            </div>

            {/* Symbols Explained Breakdown Grid */}
            {structured.keyFormulaRule?.symbolsExplained && structured.keyFormulaRule.symbolsExplained.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                  Every Symbol Explained:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {structured.keyFormulaRule.symbolsExplained.map((sym, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                          {sym.symbol}
                        </span>
                        {sym.unitOrType && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-stone-500 dark:text-zinc-400">
                            {sym.unitOrType}
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-stone-900 dark:text-zinc-100">{sym.name}</div>
                      <p className="text-stone-600 dark:text-zinc-300">{sym.explanation}</p>
                      <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400 pt-0.5">
                        Ex: {sym.example}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Conditions / Constraints */}
            {structured.keyFormulaRule?.conditions && structured.keyFormulaRule.conditions.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <div className="font-bold">Required Conditions &amp; Constraints:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {structured.keyFormulaRule.conditions.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* PART 3: SHORT EXERCISE */}
        {currentStep === 3 && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                4. Short Exercise (Official NSC Style)
              </div>
              <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-100">
                {structured.shortExercise.title}
              </h3>
            </div>

            {/* Problem Prompt */}
            <div className="p-4 rounded-xl bg-stone-100 dark:bg-zinc-800 border-l-4 border-stone-800 dark:border-zinc-200 text-xs sm:text-sm font-semibold text-stone-900 dark:text-zinc-100 font-mono">
              {structured.shortExercise.prompt}
            </div>

            {/* Sub-questions list */}
            <div className="space-y-3">
              {structured.shortExercise.subQuestions.map((q) => {
                const hintOpen = Boolean(revealedHints[q.id]);
                const solOpen = Boolean(revealedSolutions[q.id]);
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3"
                  >
                    <div className="flex items-start gap-2 text-xs">
                      <span className="font-bold text-stone-900 dark:text-zinc-100 font-mono text-sm">
                        {q.label}
                      </span>
                      <p className="text-stone-800 dark:text-zinc-200 font-medium leading-relaxed">
                        {q.question}
                      </p>
                    </div>

                    {/* Hint */}
                    {hintOpen && q.hints && q.hints.length > 0 && (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        <div className="font-semibold">Scaffold Hint:</div>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {q.hints.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Solution & DBE Marking Memo */}
                    {solOpen && (
                      <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2 text-xs">
                        <div className="font-bold text-stone-900 dark:text-zinc-100">
                          Step-by-Step Model Answer:
                        </div>
                        <div className="font-mono text-stone-800 dark:text-zinc-200 whitespace-pre-line bg-white dark:bg-zinc-900 p-2.5 rounded border border-stone-200 dark:border-zinc-800">
                          {q.modelAnswer}
                        </div>
                        <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[11px] text-emerald-900 dark:text-emerald-200">
                          <span className="font-semibold">DBE Marking Memo Criteria: </span>
                          <span className="whitespace-pre-line">{q.markingMemoCriteria}</span>
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 dark:border-zinc-800">
                      <div className="flex items-center gap-1.5">
                        {q.hints && q.hints.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800"
                          >
                            {hintOpen ? 'Hide Hint' : 'Show Hint'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedSolutions((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{solOpen ? 'Hide Memo' : 'Show Memo & Solution'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onReplyToAndre?.(
                            `For question ${q.label}: "${q.question}", my attempt is: `
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Reply to Andre with your answer</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PART 4: ONE-SCREEN SUMMARY */}
        {currentStep === 4 && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                5. One-Screen Summary &amp; Rapid Review
              </div>
              <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-100">
                {structured.oneScreenSummary.title}
              </h3>
            </div>

            {/* Core Takeaways Card */}
            <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/80 dark:bg-zinc-950/80 space-y-2.5">
              <div className="text-xs font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Key Takeaways for this Topic</span>
              </div>
              <ul className="space-y-1.5 text-xs text-stone-800 dark:text-zinc-200">
                {structured.oneScreenSummary.takeaways.map((t, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Formula Quick-Reference Card */}
            {structured.oneScreenSummary.formulaSummary && structured.oneScreenSummary.formulaSummary.length > 0 && (
              <div className="p-3.5 rounded-xl bg-stone-900 text-stone-100 border border-stone-800 space-y-1.5 font-mono text-xs">
                <div className="text-[11px] text-stone-400 font-sans font-semibold uppercase tracking-wider">
                  Formula Memory Strip:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-emerald-300 font-bold">
                  {structured.oneScreenSummary.formulaSummary.map((f, i) => (
                    <div key={i} className="p-2 rounded bg-stone-950 border border-stone-800">
                      {f}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Exam Pitfall / Trap Card */}
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Examiner Note: Common Student Mistake</span>
              </div>
              <p className="leading-relaxed">{structured.oneScreenSummary.examPitfallToAvoid}</p>
            </div>

            {/* Rapid 30-Second Self Check */}
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-stone-900 dark:text-zinc-100">
                  Rapid 30-Second Self Check:
                </span>
                <button
                  type="button"
                  onClick={() => setRevealedSelfCheck((r) => !r)}
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {revealedSelfCheck ? 'Hide Answer' : 'Reveal Answer'}
                </button>
              </div>
              <p className="text-stone-800 dark:text-zinc-200 font-mono">
                {structured.oneScreenSummary.quickSelfCheckQuestion}
              </p>
              {revealedSelfCheck && (
                <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 font-mono text-emerald-900 dark:text-emerald-200 font-bold">
                  {structured.oneScreenSummary.quickSelfCheckAnswer}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bottom Navigation Buttons Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-6 border-t border-stone-200 dark:border-zinc-800 mt-6">
          <button
            type="button"
            disabled={currentStep === 0}
            onClick={handlePrev}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 text-xs font-semibold text-stone-700 dark:text-zinc-300 disabled:opacity-30 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous Part</span>
          </button>

          <div className="flex items-center gap-1.5">
            {STEP_TITLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setCurrentStep(st.id)}
                aria-label={`Jump to ${st.label}`}
                className={`w-2.5 h-2.5 rounded-full transition-all ${
                  st.id === currentStep
                    ? 'w-6 bg-emerald-600'
                    : st.id < currentStep
                      ? 'bg-emerald-400'
                      : 'bg-stone-300 dark:bg-zinc-700'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <span>
              {currentStep < 4 ? `Next: ${STEP_TITLES[currentStep + 1].label}` : 'Discuss with Andre ↓'}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tappable Words Word-Meaning Modal/Drawer */}
      <GlossaryDetailModal
        selectedTerm={selectedGlossaryTerm}
        allTerms={glossaryTerms}
        onClose={() => setSelectedGlossaryTerm(null)}
        onSelectTerm={setSelectedGlossaryTerm}
      />
    </div>
  );
};

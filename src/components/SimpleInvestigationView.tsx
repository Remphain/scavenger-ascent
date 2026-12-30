import React, { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Edge, InvestigationCase, TabKey } from '../types/investigation.ts';
import {
  canMarkClaimSupported,
  computeGrade,
  distinctPublications,
} from '../lib/scav.ts';

interface SimpleInvestigationViewProps {
  activeCase: InvestigationCase;
  isIngesting?: boolean;
  isExtractingBatch?: boolean;
  onShowFullView: () => void;
  onNavigate: (tab: TabKey) => void;
  onRunIngestion?: (query: string, adapters: string[]) => Promise<void>;
  onExtractAllPending?: () => Promise<void>;
  onBackHome?: () => void;
}

const REL_LABELS: Record<string, string> = {
  employed_by: 'worked for',
  director_of: 'directed',
  donated_to: 'donated to',
  funded: 'funded',
  met_with: 'met with',
  board_member: 'sat on the board of',
  contracted: 'had a contract with',
  lobbied: 'lobbied',
  advised: 'advised',
  owned: 'owned',
  member_of: 'was a member of',
  spoke_at: 'spoke at',
};

function entityName(c: InvestigationCase, id: string): string {
  const found = (c.entities || []).find((e) => e.id === id);
  return found?.name || id;
}

function edgeSentence(c: InvestigationCase, edge: Edge): string {
  const verb = REL_LABELS[edge.rel] || edge.rel.replace(/_/g, ' ');
  return `${entityName(c, edge.from)} ${verb} ${entityName(c, edge.to)}`;
}

function suspicionReason(edge: Edge): string {
  if (edge.st === 'contested') return 'Disputed — conflicting evidence recorded';
  const unreviewedContra = (edge.contra || []).filter((x) => x.status === 'unreviewed').length;
  if (unreviewedContra > 0) return `${unreviewedContra} conflicting record(s) still need review`;
  const uniqueOrigins = distinctPublications(edge.src || []).size;
  if (uniqueOrigins === 0) return 'No source attached yet';
  if (uniqueOrigins === 1) return 'Only 1 independent source so far (needs a 2nd)';
  if (!edge.competingStory?.trim()) return 'Needs a competing explanation checked';
  if (edge.st !== 'approved') return 'Waiting for final human approval';
  return 'Needs more verification';
}

export const SimpleInvestigationView: React.FC<SimpleInvestigationViewProps> = ({
  activeCase,
  isIngesting = false,
  isExtractingBatch = false,
  onShowFullView,
  onNavigate,
  onRunIngestion,
  onExtractAllPending,
  onBackHome,
}) => {
  const { provenEdges, suspectedEdges } = useMemo(() => {
    const proven: Edge[] = [];
    const suspected: Edge[] = [];

    for (const edge of activeCase.edges || []) {
      if (edge.st === 'rejected') continue;
      if (edge.st === 'approved' && canMarkClaimSupported(edge).allowed) {
        proven.push(edge);
      } else {
        suspected.push(edge);
      }
    }

    proven.sort((a, b) => computeGrade(b) - computeGrade(a));
    suspected.sort((a, b) => (b.src?.length || 0) - (a.src?.length || 0));
    return { provenEdges: proven, suspectedEdges: suspected };
  }, [activeCase.edges]);

  const nextStep = useMemo(() => {
    const question = (activeCase.question || '').trim();
    const docs = activeCase.docs || [];
    const pendingExtract = docs.filter((d) => !d.extracted && (d.text || '').trim().length > 20);
    const unreviewedContraCount = (activeCase.edges || []).reduce(
      (sum, e) => sum + (e.contra || []).filter((x) => x.status === 'unreviewed').length,
      0
    );

    if (!question) {
      return {
        title: 'Write your question',
        explanation: 'Before collecting sources, write the exact question you want this investigation to answer.',
        buttonLabel: 'Open question editor',
        disabled: false,
        action: () => onShowFullView(),
      };
    }

    if (docs.length === 0) {
      return {
        title: 'Gather your first sources',
        explanation: 'Search public sources or attach documents so claims can be checked against real records.',
        buttonLabel: isIngesting ? 'Searching...' : 'Search sources now',
        disabled: isIngesting,
        action: () => {
          if (onRunIngestion) {
            void onRunIngestion(
              question,
              activeCase.ingestionSchedule?.adapters || [
                'impartial_news',
                'academic',
                'primary_records',
              ]
            );
          } else {
            onNavigate('sources');
          }
        },
      };
    }

    if (pendingExtract.length > 0 && onExtractAllPending) {
      return {
        title: `Read ${pendingExtract.length} unread source(s)`,
        explanation: 'You have saved documents waiting to be checked for quotes and relationships.',
        buttonLabel: isExtractingBatch ? 'Reading...' : 'Read pending sources',
        disabled: isExtractingBatch,
        action: () => void onExtractAllPending(),
      };
    }

    if (unreviewedContraCount > 0) {
      return {
        title: `Check ${unreviewedContraCount} conflicting record(s)`,
        explanation: 'Some evidence pushes back against a suspected claim. Review it before marking anything proven.',
        buttonLabel: 'Review conflicts',
        disabled: false,
        action: () => onNavigate('evidence'),
      };
    }

    if (suspectedEdges.length > 0) {
      return {
        title: 'Check the strongest suspected link',
        explanation: `"${edgeSentence(activeCase, suspectedEdges[0])}" is still unverified. ${suspicionReason(suspectedEdges[0])}.`,
        buttonLabel: 'Review evidence',
        disabled: false,
        action: () => onNavigate('evidence'),
      };
    }

    if (provenEdges.length > 0 && !(activeCase.report || '').trim()) {
      return {
        title: 'Write a plain-language summary',
        explanation: 'You have proven findings ready to turn into a clear written report.',
        buttonLabel: 'Open report',
        disabled: false,
        action: () => onNavigate('report'),
      };
    }

    return {
      title: 'Review your full report',
      explanation: 'Your saved evidence and notes are up to date. Open the report or show the full investigation to explore more.',
      buttonLabel: 'Open report',
      disabled: false,
      action: () => onNavigate('report'),
    };
  }, [
    activeCase,
    isExtractingBatch,
    isIngesting,
    onExtractAllPending,
    onNavigate,
    onRunIngestion,
    onShowFullView,
    provenEdges.length,
    suspectedEdges,
  ]);

  const questionText = (activeCase.question || '').trim() || activeCase.title || 'No question written yet';

  return (
    <div className="max-w-2xl mx-auto py-2 sm:py-5 space-y-4">
      {/* Header row with title & Show Full button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[#2962FF] dark:text-[#60A5FA] uppercase tracking-wider">
            Simple View
          </div>
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white truncate">
            {activeCase.title || 'Investigation'}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[38px]"
            >
              Home
            </button>
          )}
        </div>
      </div>

      {/* 1. The Question */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] space-y-1.5">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          1. The question
        </div>
        <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed break-anywhere">
          {questionText}
        </p>
      </section>

      {/* 2. What's Proven */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-emerald-200 dark:border-emerald-900/70 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>2. What&apos;s proven</span>
          </h2>
          <span className="text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {provenEdges.length}
          </span>
        </div>

        {provenEdges.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Nothing is proven yet. A claim only appears here once at least 2 independent sources agree, alternative explanations are noted, and no conflicts are left unreviewed.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {provenEdges.slice(0, 6).map((edge) => {
              const g = computeGrade(edge);
              const origins = distinctPublications(edge.src || []).size;
              return (
                <li
                  key={edge.id}
                  className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1"
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-white break-anywhere">
                    {edgeSentence(activeCase, edge)}
                  </div>
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    {origins} independent source(s) · Evidence grade {g}/7
                  </div>
                </li>
              );
            })}
            {provenEdges.length > 6 && (
              <li className="text-xs text-slate-500 dark:text-slate-400">
                + {provenEdges.length - 6} more proven item(s) inside the full investigation.
              </li>
            )}
          </ul>
        )}
      </section>

      {/* 3. What's Only Suspected */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1E222D] border border-amber-200 dark:border-amber-900/70 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>3. What&apos;s only suspected</span>
          </h2>
          <span className="text-xs font-mono-tabular text-amber-700 dark:text-amber-400">
            {suspectedEdges.length}
          </span>
        </div>

        {suspectedEdges.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            No suspected claims recorded yet.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {suspectedEdges.slice(0, 6).map((edge) => (
              <li
                key={edge.id}
                className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-1"
              >
                <div className="text-sm font-medium text-slate-900 dark:text-white break-anywhere">
                  {edgeSentence(activeCase, edge)}
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-300">
                  {suspicionReason(edge)}
                </div>
              </li>
            ))}
            {suspectedEdges.length > 6 && (
              <li className="text-xs text-slate-500 dark:text-slate-400">
                + {suspectedEdges.length - 6} more suspected item(s) inside the full investigation.
              </li>
            )}
          </ul>
        )}
      </section>

      {/* 4. One Next Step */}
      <section className="p-4 sm:p-5 rounded-2xl bg-[#2962FF]/5 dark:bg-[#2962FF]/10 border border-[#2962FF]/35 space-y-3">
        <div className="text-xs font-semibold text-[#2962FF] dark:text-[#60A5FA] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>4. One next step</span>
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {nextStep.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed break-anywhere">
            {nextStep.explanation}
          </p>
        </div>
        <button
          type="button"
          disabled={nextStep.disabled}
          onClick={nextStep.action}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-50 min-h-[44px] w-full sm:w-auto"
        >
          {(activeCase.docs || []).length === 0 ? (
            <Search className="w-4 h-4 shrink-0" />
          ) : (
            <ArrowRight className="w-4 h-4 shrink-0" />
          )}
          <span>{nextStep.buttonLabel}</span>
        </button>
      </section>

      {/* Explicit reveal control: everything else stays hidden until user asks */}
      <div className="pt-1 flex justify-center">
        <button
          type="button"
          onClick={onShowFullView}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[42px] w-full sm:w-auto"
        >
          <ChevronDown className="w-4 h-4 text-[#2962FF]" />
          <span>Show full investigation (sources, graph, timeline, notes &amp; tools)</span>
        </button>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  FlaskConical,
  Layers,
  Play,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import {
  INTELLIGENCE_SERVICES,
  loadCognitiveArchState,
  runControlledSelfImprovementCycle,
  runIsolatedReplayComparison,
  verifyExperienceFeedback,
} from '../lib/cognitiveArchitecture.ts';
import { CoordinationFlowchart } from './CoordinationFlowchart.tsx';

interface CognitiveArchPanelProps {
  activeCase: InvestigationCase;
  onRecordAuditNote?: (note: string) => void;
  onNavigate?: (tab: TabKey, opts?: any) => void;
}

export const CognitiveArchPanel: React.FC<CognitiveArchPanelProps> = ({
  activeCase,
  onRecordAuditNote,
  onNavigate,
}) => {
  const [rev, setRev] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [subView, setSubView] = useState<'memory' | 'trajectories' | 'services' | 'replay'>('memory');

  const archState = useMemo(() => {
    void rev;
    return loadCognitiveArchState();
  }, [rev]);

  const handleRunReplay = () => {
    const report = runIsolatedReplayComparison({ cases: [activeCase] });
    setRev((r) => r + 1);
    setStatusMsg(report.summary);
    onRecordAuditNote?.(`[OPENFORGE Replay] ${report.summary}`);
  };

  const handleRunControlled7Step = () => {
    const res = runControlledSelfImprovementCycle({ cases: [activeCase] });
    setRev((r) => r + 1);
    setStatusMsg(res.statusMessage);
    onRecordAuditNote?.(`[7-Step Improvement] ${res.statusMessage}`);
  };

  return (
    <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#2962FF]" />
            Intelligence Architecture · Experience Memory, Trajectories &amp; Services
          </h3>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Integrates MemoGen experience memory (verified vs untested), OPENFORGE trajectory scoring &amp; isolated before/after replay, CAIS modular services, and JAZ bounded execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('scav_3d', { mode3d: 'architecture' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-400/30 hover:bg-cyan-500 hover:text-white transition-colors min-h-[40px]"
              title="Open full interactive 3D CAIS system architecture with OrbitControls"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>3D Isometric Diorama →</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRunReplay}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 dark:border-zinc-700 hover:border-[#2962FF] min-h-[40px]"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#2962FF]" />
            <span>Run Isolated Replay Test</span>
          </button>
          <button
            type="button"
            onClick={handleRunControlled7Step}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] min-h-[40px]"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run 7-Step Self-Check (Human Gate)</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/20 text-xs text-blue-900 dark:text-blue-200">
          {statusMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-zinc-800 pb-2 text-xs">
        {(
          [
            { id: 'memory', label: `Experience Memory (${archState.experiences.length})` },
            { id: 'trajectories', label: `Task Trajectories (${archState.trajectories.length})` },
            { id: 'services', label: `CAIS Services (${Object.keys(INTELLIGENCE_SERVICES).length})` },
            { id: 'replay', label: `Isolated Replay Reports (${archState.replayReports.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubView(tab.id)}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
              subView === tab.id
                ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-stone-900 dark:border-zinc-100'
                : 'border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subView === 'memory' && (
        <div className="space-y-2.5 text-xs">
          {archState.experiences.length === 0 ? (
            <p className="text-stone-500 dark:text-zinc-400">
              No experiences recorded yet. Run a task to populate reusable experience strategies.
            </p>
          ) : (
            archState.experiences.slice(0, 8).map((ex) => (
              <div
                key={ex.id}
                className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-semibold text-stone-900 dark:text-zinc-100">
                    {ex.taskSummary}{' '}
                    <span className="font-mono text-[11px] font-normal text-stone-500 dark:text-zinc-400">
                      · {ex.verified ? 'Verified experience' : 'Untested suggestion'} · {ex.workflowKind} · score {ex.qualityScore}/100
                    </span>
                  </div>
                  <p className="text-stone-600 dark:text-zinc-300">{ex.strategyUsed}</p>
                  {ex.lessonsLearned.length > 0 && (
                    <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                      Lesson: {ex.lessonsLearned[0]}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      verifyExperienceFeedback(ex.id, true);
                      setRev((r) => r + 1);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-zinc-700 hover:border-emerald-500"
                  >
                    <ThumbsUp className="w-3 h-3 text-emerald-600" />
                    <span>Verify</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      verifyExperienceFeedback(ex.id, false);
                      setRev((r) => r + 1);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-zinc-700 hover:border-red-500"
                  >
                    <ThumbsDown className="w-3 h-3 text-red-600" />
                    <span>Demote</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subView === 'trajectories' && (
        <div className="space-y-2.5 text-xs">
          {archState.trajectories.length === 0 ? (
            <p className="text-stone-500 dark:text-zinc-400">
              No execution trajectories logged yet. Run a research or document task to inspect step-by-step scores.
            </p>
          ) : (
            archState.trajectories.slice(0, 8).map((traj) => (
              <div
                key={traj.id}
                className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-stone-900 dark:text-zinc-100">
                    {traj.taskPrompt.slice(0, 90)}
                  </span>
                  <span className="font-mono text-[11px] text-stone-500 dark:text-zinc-400">
                    {traj.status} · Overall {traj.evaluation?.overallScore ?? '—'}/100
                  </span>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-zinc-300">
                  Steps {traj.budgetUsed.steps}/{traj.budgetUsed.maxSteps} · Depth {traj.budgetUsed.maxDepthReached}/{traj.budgetUsed.maxDepthLimit} · Docs {traj.budgetUsed.docsCollected} · Evidence {traj.evaluation?.evidenceDensityScore ?? 0} · Falsification {traj.evaluation?.falsificationCoverageScore ?? 0}
                </div>
                {traj.evaluation?.recurringFailureFlags?.length ? (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                    Flags: {traj.evaluation.recurringFailureFlags.join('; ')}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      )}

      {subView === 'services' && (
        <div className="space-y-4">
          <CoordinationFlowchart
            prompt={activeCase.question || activeCase.title}
            attachedFilesCount={activeCase.docs.length}
            workflow={activeCase.workflowKind}
            hasDocs={activeCase.docs.length > 0}
            hasClaims={activeCase.edges.length > 0}
            hasContradictions={activeCase.edges.some((e) => e.contra.length > 0 || e.st === 'contested')}
            onNavigate={onNavigate}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {Object.values(INTELLIGENCE_SERVICES).map((svc) => (
            <div
              key={svc.id}
              className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#2962FF]" />
                  {svc.displayName}
                </span>
                <span className="font-mono text-[11px] text-stone-500 dark:text-zinc-400">
                  {svc.nervousRole}
                </span>
              </div>
              <p className="text-stone-600 dark:text-zinc-300">{svc.responsibility}</p>
              <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                Max docs {svc.resourceLimits.maxDocsPerPass} · Evaluator: {svc.evaluatorName}
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {subView === 'replay' && (
        <div className="space-y-2.5 text-xs">
          {archState.replayReports.length === 0 ? (
            <p className="text-stone-500 dark:text-zinc-400">
              Click &ldquo;Run Isolated Replay Test&rdquo; above to benchmark baseline vs candidate settings on an in-memory copy without touching live data.
            </p>
          ) : (
            archState.replayReports.slice(0, 5).map((rep) => (
              <div
                key={rep.id}
                className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {rep.summary}
                  </span>
                  <span className="font-mono text-[11px] text-stone-500 dark:text-zinc-400">
                    {new Date(rep.ranAt).toLocaleString()}
                  </span>
                </div>
                <div className="text-[11px] text-stone-600 dark:text-zinc-400 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#2962FF]" />
                  <span>
                    Safety regression count: {rep.securityRegressions} · Live storage untouched: true
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};

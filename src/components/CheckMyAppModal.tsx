import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  HelpCircle,
  Loader2,
  Play,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import {
  applyHealthRepair,
  getHealthCheckDefinitions,
  type HealthCheckResult,
  type RepairActionId,
} from '../lib/appHealthCheck.ts';

interface CheckMyAppModalProps {
  open: boolean;
  onClose: () => void;
  cases: InvestigationCase[];
  activeCase: InvestigationCase | null;
  onNormalizeCaseArrays: () => number;
}

export const CheckMyAppModal: React.FC<CheckMyAppModalProps> = ({
  open,
  onClose,
  cases,
  activeCase,
  onNormalizeCaseArrays,
}) => {
  const definitions = useRef(getHealthCheckDefinitions()).current;
  const [results, setResults] = useState<Record<string, HealthCheckResult>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [pendingRepair, setPendingRepair] = useState<HealthCheckResult | null>(null);
  const [repairNotice, setRepairNotice] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const casesRef = useRef(cases);
  const activeCaseRef = useRef(activeCase);
  useEffect(() => {
    casesRef.current = cases;
    activeCaseRef.current = activeCase;
  }, [cases, activeCase]);

  useEffect(() => {
    if (!open) {
      setPendingRepair(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const runSingleCheck = async (id: string) => {
    const def = definitions.find((d) => d.id === id);
    if (!def) return;
    setRunningId(id);
    const res = await def.run({
      cases: casesRef.current,
      activeCase: activeCaseRef.current,
    });
    setResults((prev) => ({ ...prev, [id]: res }));
    setRunningId(null);
  };

  const runAllChecks = async () => {
    setIsRunningAll(true);
    setHasRun(true);
    setRepairNotice(null);
    setPendingRepair(null);
    setResults({});
    for (const def of definitions) {
      setRunningId(def.id);
      const res = await def.run({
        cases: casesRef.current,
        activeCase: activeCaseRef.current,
      });
      setResults((prev) => ({ ...prev, [def.id]: res }));
    }
    setRunningId(null);
    setIsRunningAll(false);
  };

  const handleConfirmRepair = async (repairId: RepairActionId, checkId: string) => {
    const outcome = applyHealthRepair(repairId, { onNormalizeCaseArrays });
    setPendingRepair(null);
    setRepairNotice(outcome.message);
    // Re-run only after the user explicitly approved the repair so they see the real new result
    await new Promise((r) => setTimeout(r, 80));
    await runSingleCheck(checkId);
  };

  const handleCopyReport = async () => {
    const lines = [
      `SCAVENGER Check My App Report (${new Date().toLocaleString()})`,
      ...definitions.map((d) => {
        const r = results[d.id];
        if (!r) return `- ${d.name}: Not Tested`;
        const tag = r.status === 'pass' ? 'PASS' : r.status === 'fail' ? 'FAIL' : 'NOT TESTED';
        return `- [${tag}] ${d.name}: ${r.summary} — ${r.simpleExplanation}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      setRepairNotice('Could not copy automatically. You can select the text below manually.');
    }
  };

  if (!open) return null;

  const resultList = Object.values(results);
  const passCount = resultList.filter((r) => r.status === 'pass').length;
  const failCount = resultList.filter((r) => r.status === 'fail').length;
  const notTestedCount = hasRun
    ? resultList.filter((r) => r.status === 'not_tested').length +
      Math.max(0, definitions.length - resultList.length)
    : definitions.length;
  const completedCount = resultList.length;
  const progressPct = Math.round((completedCount / definitions.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="check-my-app-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#2A2E39] flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2
              id="check-my-app-title"
              className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <ClipboardCheck className="w-5 h-5 text-[#2962FF] shrink-0" />
              Check My App
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Runs {definitions.length} real tests on your device, saved data, evidence rules, and connection. Nothing is ever repaired without asking you first.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Check My App"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#2A2E39]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action & Summary Bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-[#131722] border-b border-slate-200 dark:border-[#2A2E39] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRunningAll}
                onClick={() => void runAllChecks()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-60 min-h-[40px]"
              >
                {isRunningAll ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{isRunningAll ? 'Running Tests...' : hasRun ? 'Run All Tests Again' : 'Run All Tests'}</span>
              </button>

              {hasRun && !isRunningAll && (
                <button
                  type="button"
                  onClick={() => void handleCopyReport()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[40px]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedMsg ? 'Copied!' : 'Copy Report'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">
                Pass: {passCount}
              </span>
              <span className="text-rose-700 dark:text-rose-400">
                Fail: {failCount}
              </span>
              <span className="text-slate-600 dark:text-slate-400">
                Not Tested: {notTestedCount}
              </span>
            </div>
          </div>

          {isRunningAll && (
            <div className="space-y-1">
              <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2962FF] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Testing {completedCount} of {definitions.length}…
              </div>
            </div>
          )}
        </div>

        {/* Body: Test List + Explicit Repair Approval Dialog */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {repairNotice && (
            <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200">
              {repairNotice}
            </div>
          )}

          {/* Ask-Before-Repairing Confirmation Panel */}
          {pendingRepair && pendingRepair.repair && (
            <div className="p-4 rounded-xl border-2 border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/30 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-amber-950 dark:text-amber-100 text-sm">
                    Ask before repairing: {pendingRepair.repair.buttonLabel}?
                  </div>
                  <p className="text-amber-900 dark:text-amber-200">
                    <strong>What this will do:</strong> {pendingRepair.repair.whatItDoes}
                  </p>
                  <p className="text-amber-800 dark:text-amber-300">
                    <strong>What stays safe:</strong> {pendingRepair.repair.whatIsSafe}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-7">
                <button
                  type="button"
                  onClick={() =>
                    void handleConfirmRepair(pendingRepair.repair!.id, pendingRepair.id)
                  }
                  className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold min-h-[38px]"
                >
                  Yes, Apply Repair &amp; Re-test
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRepair(null)}
                  className="px-3.5 py-2 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 font-medium min-h-[38px]"
                >
                  No, Leave It Alone
                </button>
              </div>
            </div>
          )}

          {!hasRun && (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-[#2A2E39] text-xs text-slate-600 dark:text-slate-300">
              Click <strong>Run All Tests</strong> above to actually execute each check. Right now, every test below is honestly marked <strong>Not Tested</strong>.
            </div>
          )}

          <div className="space-y-2.5">
            {definitions.map((def) => {
              const res = results[def.id];
              const isTestingNow = runningId === def.id;
              const statusLabel = isTestingNow
                ? 'Testing…'
                : !res
                ? 'Not Tested'
                : res.status === 'pass'
                ? 'Pass'
                : res.status === 'fail'
                ? 'Fail'
                : 'Not Tested';

              const badgeClass = isTestingNow
                ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border-blue-300 dark:border-blue-800'
                : !res || res.status === 'not_tested'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                : res.status === 'pass'
                ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                : 'bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800';

              return (
                <div
                  key={def.id}
                  className={`p-3.5 rounded-xl border space-y-2 text-xs ${
                    res?.status === 'fail'
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/10'
                      : 'border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#131722]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {def.category}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {def.name}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {res && (
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {res.durationMs}ms
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${badgeClass}`}
                      >
                        {isTestingNow ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : res?.status === 'pass' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : res?.status === 'fail' ? (
                          <ShieldAlert className="w-3 h-3" />
                        ) : (
                          <HelpCircle className="w-3 h-3" />
                        )}
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  {res ? (
                    <div className="space-y-1.5">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {res.summary}
                      </div>
                      <p
                        className={
                          res.status === 'fail'
                            ? 'text-rose-800 dark:text-rose-200 leading-relaxed'
                            : 'text-slate-600 dark:text-slate-400 leading-relaxed'
                        }
                      >
                        {res.status === 'fail' ? 'In simple words: ' : ''}
                        {res.simpleExplanation}
                      </p>

                      {res.technicalDetails && (
                        <details className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                          <summary className="cursor-pointer hover:text-slate-700 dark:hover:text-slate-200">
                            Technical details
                          </summary>
                          <div className="mt-1 p-2 rounded bg-slate-100 dark:bg-[#1E222D] font-mono break-words">
                            {res.technicalDetails}
                          </div>
                        </details>
                      )}

                      {res.status === 'fail' && res.repair && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setPendingRepair(res)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-100 dark:hover:bg-amber-950/60"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>Review Repair Option: {res.repair.buttonLabel}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-500 dark:text-slate-400">
                      Has not been run yet. Click <strong>Run All Tests</strong> to verify.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:px-5 border-t border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 min-w-0">
            Tests run on safe temporary copies and never alter your real investigations.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 font-medium hover:border-[#2962FF] min-h-[38px] shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

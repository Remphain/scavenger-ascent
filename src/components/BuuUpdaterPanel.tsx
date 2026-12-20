import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buuAbsorbApi,
  buuConsumeApi,
  buuDigestApi,
  buuRollbackApi,
  buuSweetApi,
  buuTamperTestApi,
  fetchBuuUpdaterStatusApi,
  getRuntimeMode,
  subscribeRuntimeMode,
  type BuuUpdaterStatusSnapshot,
} from '../lib/api.ts';

interface BuuUpdaterPanelProps {
  onRecordAuditNote?: (note: string) => void;
}

export const BuuUpdaterPanel: React.FC<BuuUpdaterPanelProps> = ({ onRecordAuditNote }) => {
  const [runtimeMode, setRuntimeMode] = useState<'server' | 'standalone'>(() => getRuntimeMode());
  const [status, setStatus] = useState<BuuUpdaterStatusSnapshot | null>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [capName, setCapName] = useState('Structured Source Cross-Checker');
  const [capDesc, setCapDesc] = useState(
    'Adds a validated cross-checking capability without modifying the locked core.'
  );
  const [showDocs, setShowDocs] = useState(false);

  const load = async () => {
    if (getRuntimeMode() === 'standalone') return;
    try {
      const snap = await fetchBuuUpdaterStatusApi();
      setStatus(snap);
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || 'Could not reach updater subsystem.' });
    }
  };

  useEffect(() => {
    setRuntimeMode(getRuntimeMode());
    const unsub = subscribeRuntimeMode((m) => {
      setRuntimeMode(m);
      if (m === 'server') void load();
    });
    void load();
    return unsub;
  }, []);

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyStep(label);
    setMessage(null);
    try {
      await fn();
    } catch (err: any) {
      setMessage({ kind: 'err', text: err?.message || `${label} failed.` });
    } finally {
      setBusyStep(null);
    }
  };

  const isStandalone = runtimeMode === 'standalone';
  const phase = status?.phase || 'idle';

  const stepReady = {
    absorb: !isStandalone,
    digest: !isStandalone && (phase === 'absorbed' || phase === 'digested' || phase === 'consumed' || phase === 'rolled_back' || phase === 'rejected'),
    sweet: !isStandalone && phase === 'digested',
    consume: !isStandalone && Boolean(status?.pendingSweet),
  };

  return (
    <section className="space-y-5">
      {/* Clean, user-friendly main card */}
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Buu Updater
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 max-w-xl">
              Safe, step-by-step capability upgrades. Changes are checked, signed, tested in a sandbox, and swapped by a separate worker process—your investigations are never touched.
            </p>
          </div>
          {status && (
            <div className="text-right text-xs text-stone-500 dark:text-zinc-400 shrink-0">
              <div className="font-semibold text-stone-900 dark:text-zinc-100">
                v{status.activeVersion} · {status.capabilities.length} capabilities
              </div>
              <div className="capitalize">Phase: {phase.replace('_', ' ')}</div>
            </div>
          )}
        </div>

        {isStandalone && (
          <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Server mode only</div>
              <p className="mt-0.5">
                Safe atomic swaps run in a separate child process managed by the Express server. Run <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 font-mono">npm start</code> to use the updater.
              </p>
            </div>
          </div>
        )}

        {/* Simple optional capability input */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
              Capability to add (for Step 2: Digest)
            </label>
            <input
              type="text"
              value={capName}
              onChange={(e) => setCapName(e.target.value)}
              disabled={isStandalone}
              placeholder="e.g. Citation Verification Helper"
              className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-zinc-400 mb-1">
              Short description
            </label>
            <input
              type="text"
              value={capDesc}
              onChange={(e) => setCapDesc(e.target.value)}
              disabled={isStandalone}
              placeholder="What does this capability do?"
              className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg disabled:opacity-60"
            />
          </div>
        </div>

        {/* Clean 4-Step Pipeline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={!stepReady.absorb || Boolean(busyStep)}
            onClick={() =>
              void runAction('absorb', async () => {
                const snap = await buuAbsorbApi('User-initiated absorption scan');
                setStatus(snap);
                setMessage({ kind: 'ok', text: `Step 1 complete: absorbed v${snap.activeVersion}. Ready to Digest.` });
                onRecordAuditNote?.(`Buu Updater absorbed v${snap.activeVersion}`);
              })
            }
            className="p-3.5 text-left rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:border-blue-500 disabled:opacity-50 transition-colors space-y-1"
          >
            <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center justify-between">
              <span>1. Absorb</span>
              {busyStep === 'absorb' && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Inspect current version, plugins &amp; dependencies.
            </p>
          </button>

          <button
            type="button"
            disabled={!stepReady.digest || Boolean(busyStep)}
            onClick={() =>
              void runAction('digest', async () => {
                const snap = await buuDigestApi({
                  capabilityName: capName.trim(),
                  capabilityDescription: capDesc.trim(),
                });
                setStatus(snap);
                setMessage({
                  kind: snap.phase === 'digested' ? 'ok' : 'err',
                  text:
                    snap.phase === 'digested'
                      ? 'Step 2 complete: safety checks & dependency scan passed. Ready to Sweeten.'
                      : 'Step 2 blocked: candidate failed static safety checks.',
                });
              })
            }
            className="p-3.5 text-left rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:border-blue-500 disabled:opacity-50 transition-colors space-y-1"
          >
            <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center justify-between">
              <span>2. Digest</span>
              {busyStep === 'digest' && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Build migration plan &amp; run safety checks.
            </p>
          </button>

          <button
            type="button"
            disabled={!stepReady.sweet || Boolean(busyStep)}
            onClick={() =>
              void runAction('sweet', async () => {
                const snap = await buuSweetApi();
                setStatus(snap);
                setMessage({
                  kind: 'ok',
                  text: `Step 3 complete: signed artifact "${snap.pendingSweet?.artifactId}" with HMAC-SHA256.`,
                });
              })
            }
            className="p-3.5 text-left rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:border-blue-500 disabled:opacity-50 transition-colors space-y-1"
          >
            <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center justify-between">
              <span>3. Sweet</span>
              {busyStep === 'sweet' && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Compile &amp; sign the update artifact.
            </p>
          </button>

          <button
            type="button"
            disabled={!stepReady.consume || Boolean(busyStep)}
            onClick={() =>
              void runAction('consume', async () => {
                const res = await buuConsumeApi();
                setStatus(res.status);
                setMessage({
                  kind: res.ok ? 'ok' : 'err',
                  text: res.ok
                    ? `Step 4 complete: worker PID ${res.workerResult.pid} verified, sandbox-tested & atomically swapped to v${res.workerResult.toVersion}.`
                    : `Worker refused update: ${res.workerResult.error}`,
                });
                if (res.ok) {
                  onRecordAuditNote?.(`Buu Updater gained capability via worker PID ${res.workerResult.pid}`);
                }
              })
            }
            className="p-3.5 text-left rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-950/50 disabled:opacity-50 transition-colors space-y-1"
          >
            <div className="text-xs font-semibold text-blue-900 dark:text-blue-200 flex items-center justify-between">
              <span>4. Consume &amp; Swap</span>
              {busyStep === 'consume' && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
            </div>
            <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80">
              Run in separate child process &amp; gain capability.
            </p>
          </button>
        </div>

        {/* Secondary safety actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isStandalone || Boolean(busyStep)}
            onClick={() =>
              void runAction('tamper', async () => {
                const res = await buuTamperTestApi();
                setStatus(res.status);
                setMessage({
                  kind: res.rejected ? 'ok' : 'err',
                  text: res.rejected
                    ? `Security check passed: forged artifact rejected by child worker (exit ${res.exitCode}).`
                    : 'Security warning: tampered artifact was unexpectedly accepted!',
                });
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            {busyStep === 'tamper' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
            )}
            Test Tampered Artifact Rejection
          </button>

          <button
            type="button"
            disabled={isStandalone || !status?.checkpoints?.length || Boolean(busyStep)}
            onClick={() =>
              void runAction('rollback', async () => {
                const snap = await buuRollbackApi();
                setStatus(snap);
                setMessage({
                  kind: 'ok',
                  text: `Rolled back to v${snap.activeVersion} (${snap.capabilities.length} capabilities). User data untouched.`,
                });
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 dark:border-zinc-700 hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            {busyStep === 'rollback' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5 text-stone-600 dark:text-zinc-400" />
            )}
            Rollback Latest ({status?.checkpoints?.length || 0})
          </button>
        </div>

        {message && (
          <div
            className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
              message.kind === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            {message.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}
      </div>

      {/* Active Capabilities + Recent Log (clean 2-column grid) */}
      {status && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Active Capabilities ({status.capabilities.length})
            </h3>
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 max-h-60 overflow-y-auto">
              {status.capabilities.map((cap) => (
                <div key={cap.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="font-semibold text-stone-900 dark:text-zinc-100">{cap.name}</div>
                  <div className="text-stone-500 dark:text-zinc-400">{cap.description}</div>
                  <div className="text-[10px] font-mono text-stone-400">{cap.id}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Update History &amp; Audit Log
            </h3>
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 max-h-60 overflow-y-auto">
              {status.ledger.slice(0, 12).map((entry, idx) => (
                <div key={`${entry.at}_${idx}`} className="py-2 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-stone-400">
                    <span className="uppercase font-semibold">{entry.phase.replace('_', ' ')}</span>
                    <span>{new Date(entry.at).toLocaleTimeString()}</span>
                  </div>
                  <div className="text-stone-700 dark:text-zinc-300">{entry.message}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Architecture & Security Documentation (keeps main UI calm) */}
      <div className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDocs((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-stone-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800/50"
        >
          <span>Architecture, State Machine &amp; Security Model</span>
          {showDocs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showDocs && (
          <div className="px-5 pb-5 pt-2 border-t border-stone-200 dark:border-zinc-800 text-xs text-stone-600 dark:text-zinc-300 space-y-3">
            <pre className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 overflow-x-auto text-[11px] font-mono leading-relaxed">
{`[Main Express App / "The Stomach"]
  ├── absorb()  → reads core_manifest.json, capabilities.json, package.json
  ├── digest()  → builds patch plan + static check + dependency scan
  ├── sweet()   → compiles & HMAC-SHA256 signs artifact (server-only key)
  └── consume() → spawns SEPARATE child process ↓

[Child Process: server/buuBootstrapWorker.ts]
  ├── timingSafeEqual HMAC-SHA256 check (rejects unsigned/tampered)
  ├── verifies immutable coreHash matches core_manifest.json
  ├── writes candidate inside data/buu_updater/sandbox/ & verifies
  ├── saves rollback checkpoint in data/buu_updater/backups/
  └── atomic swap: write tmp file + fs.rename() → capabilities.json`}
            </pre>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              <div>
                <div className="font-semibold text-stone-900 dark:text-zinc-100 mb-1">Module Boundaries</div>
                <p>Immutable core rules live in <code>core_manifest.json</code>. Only mutable capability metadata in <code>capabilities.json</code> is swapped. User cases and evidence files are never modified by the updater.</p>
              </div>
              <div>
                <div className="font-semibold text-stone-900 dark:text-zinc-100 mb-1">Failure &amp; Rollback</div>
                <p>If signature verification, core hash, provenance, or sandbox checks fail, the worker exits non-zero and leaves the live manifest untouched. Any saved checkpoint can be atomically restored.</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

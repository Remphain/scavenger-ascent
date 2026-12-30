import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Unlock,
  Zap,
} from 'lucide-react';
import type {
  AiProviderConfig,
  AiProviderKind,
  AiRouterSnapshot,
  AiTaskComplexity,
  AiTier,
} from '../types/investigation.ts';
import {
  fetchAiRouterStatus,
  probeAiProviderApi,
  resetAiRouterCooldownsApi,
  updateAiRouterPolicyApi,
  updateAiRouterProviderApi,
} from '../lib/api.ts';

interface AiRouterPanelProps {
  externalSnapshot?: AiRouterSnapshot | null;
  onSnapshotChange?: (snap: AiRouterSnapshot) => void;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  healthy: {
    label: 'Healthy',
    cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
  cooldown: {
    label: 'Cooldown',
    cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
  quota_exhausted: {
    label: 'Quota Hit',
    cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30',
  },
  misconfigured: {
    label: 'Env Unset',
    cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30',
  },
  disabled: {
    label: 'Disabled',
    cls: 'bg-slate-500/10 text-slate-500 dark:text-slate-500 border-slate-500/20',
  },
  paid_locked: {
    label: 'Paid Locked',
    cls: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/30',
  },
};

export const AiRouterPanel: React.FC<AiRouterPanelProps> = ({
  externalSnapshot,
  onSnapshotChange,
}) => {
  const [snapshot, setSnapshot] = useState<AiRouterSnapshot | null>(externalSnapshot || null);
  const [loading, setLoading] = useState(!externalSnapshot);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paidConfirmChecked, setPaidConfirmChecked] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  // Extensible provider registration draft (Env Var name only — never raw API keys)
  const [newId, setNewId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newKind, setNewKind] = useState<AiProviderKind>('openai_compatible');
  const [newModel, setNewModel] = useState('');
  const [newEndpoint, setNewEndpoint] = useState('');
  const [newEnvVar, setNewEnvVar] = useState('');
  const [newTier, setNewTier] = useState<AiTier>('free');
  const [newComplexity, setNewComplexity] = useState<AiTaskComplexity>('moderate');
  const [newQuota, setNewQuota] = useState(300);

  useEffect(() => {
    if (externalSnapshot) {
      setSnapshot(externalSnapshot);
      setLoading(false);
    }
  }, [externalSnapshot]);

  const applySnap = (snap: AiRouterSnapshot) => {
    setSnapshot(snap);
    onSnapshotChange?.(snap);
  };

  const refresh = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const snap = await fetchAiRouterStatus();
      applySnap(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to read AI router status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!externalSnapshot) {
      refresh();
    }
  }, []);

  const handlePolicyPatch = async (patch: Parameters<typeof updateAiRouterPolicyApi>[0]) => {
    setBusyId('policy');
    setErrorMsg(null);
    try {
      const snap = await updateAiRouterPolicyApi(patch);
      applySnap(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Policy update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleProviderPatch = async (patch: Partial<AiProviderConfig> & { id: string }) => {
    setBusyId(patch.id);
    setErrorMsg(null);
    try {
      const snap = await updateAiRouterProviderApi(patch);
      applySnap(snap);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Provider update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleProbe = async (providerId: string) => {
    setBusyId(providerId);
    setProbeMsg(null);
    setErrorMsg(null);
    try {
      const res = await probeAiProviderApi(providerId);
      applySnap(res.snapshot);
      setProbeMsg(
        `${providerId}: ${res.ok ? 'OK' : `HTTP ${res.statusCode || 'ERR'}`} — ${res.message}`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Probe failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetCooldowns = async (providerId?: string) => {
    setBusyId(providerId || 'reset_all');
    setErrorMsg(null);
    try {
      const snap = await resetAiRouterCooldownsApi(providerId);
      applySnap(snap);
      setProbeMsg(providerId ? `Cleared cooldown for ${providerId}.` : 'Cleared all provider cooldowns.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Reset failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePaidAuthorization = async (providerId: string) => {
    if (!snapshot) return;
    const currentlyAllowed =
      snapshot.policy.allowPaidUsage &&
      snapshot.policy.paidAuthorizedProviderIds.includes(providerId);
    if (!currentlyAllowed && !paidConfirmChecked) {
      setErrorMsg(
        'Confirm paid usage authorization checkbox first before unlocking any paid provider.'
      );
      return;
    }
    const nextIds = currentlyAllowed
      ? snapshot.policy.paidAuthorizedProviderIds.filter((id) => id !== providerId)
      : Array.from(new Set([...snapshot.policy.paidAuthorizedProviderIds, providerId]));

    await handlePolicyPatch({
      allowPaidUsage: nextIds.length > 0,
      paidAuthorizedProviderIds: nextIds,
    });
    if (!currentlyAllowed) {
      await handleProviderPatch({ id: providerId, enabled: true });
    }
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newId.trim() || !newLabel.trim() || !newModel.trim() || !newEnvVar.trim()) {
      setErrorMsg('Provider ID, Label, Model, and Server Env Var name are required.');
      return;
    }
    setBusyId('add');
    setErrorMsg(null);
    try {
      const snap = await updateAiRouterProviderApi({
        id: newId.trim(),
        label: newLabel.trim(),
        kind: newKind,
        model: newModel.trim(),
        endpointUrl: newEndpoint.trim() || undefined,
        envVarName: newEnvVar.trim(),
        tier: newTier,
        maxComplexity: newComplexity,
        dailyQuotaLimit: Number(newQuota) || 200,
        enabled: true,
        supportsJson: true,
      });
      applySnap(snap);
      setShowAddForm(false);
      setNewId('');
      setNewLabel('');
      setNewModel('');
      setNewEndpoint('');
      setNewEnvVar('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not register provider.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
        Loading shared multi-provider AI router telemetry...
      </div>
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#2962FF]" />
        <span>Loading AI Router diagnostics...</span>
      </div>
    );
  }

  const safePolicy = snapshot?.policy || {
    mode: 'auto' as const,
    manualProviderId: null,
    allowPaidUsage: false,
    paidAuthorizedProviderIds: [],
    maxFailoversPerRequest: 4,
    cooldownSeconds503: 15,
    cooldownSeconds429: 120,
  };

  const safeTotals = snapshot?.totals || {
    requestsToday: 0,
    freeRequestsTotal: 0,
    paidRequestsTotal: 0,
    estimatedCostUsd: 0,
    failoversTriggered: 0,
  };

  const safeProviders = (snapshot?.providers || []).map((p) => ({
    ...p,
    health: p.health || {
      id: p.id,
      keyConfigured: false,
      status: 'disabled' as const,
      cooldownUntil: null,
      consecutiveFailures: 0,
      lastError: null,
      lastStatusCode: null,
      lastLatencyMs: null,
      avgLatencyMs: null,
      requestsToday: 0,
      totalRequests: 0,
      totalFailures: 0,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      lastUsedAt: null,
    },
  }));

  const safeEvents = Array.isArray(snapshot?.recentEvents) ? snapshot.recentEvents : [];

  const healthyFree = safeProviders.filter(
    (p) => p.tier === 'free' && p.health?.status === 'healthy'
  ).length;
  const healthyPaid = safeProviders.filter(
    (p) =>
      p.tier === 'paid' &&
      p.health?.status === 'healthy' &&
      safePolicy.allowPaidUsage &&
      (safePolicy.paidAuthorizedProviderIds || []).includes(p.id)
  ).length;
  const aiHelpersReady = healthyFree + healthyPaid > 0;

  return (
    <div className="space-y-4 text-xs">
      {/* Plain-English Readiness Banner */}
      <div
        className={`p-3.5 rounded-lg border flex items-start gap-2.5 ${
          aiHelpersReady
            ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200'
            : 'bg-slate-50 dark:bg-[#131722] border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200'
        }`}
      >
        {aiHelpersReady ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        )}
        <div className="space-y-0.5">
          <div className="font-semibold">
            {aiHelpersReady
              ? 'AI helpers are ready (free-first mode)'
              : 'Running safely in offline manual mode — no AI key active right now'}
          </div>
          <p className="text-[11px] opacity-90 leading-relaxed">
            {aiHelpersReady
              ? `You have ${healthyFree} free${
                  healthyPaid > 0 ? ` and ${healthyPaid} approved paid` : ''
                } AI helper${healthyFree + healthyPaid === 1 ? '' : 's'} connected. Everything else in the app keeps working offline too.`
              : "That's completely fine. Your Library, School & University courses, Business checkup, free article search, Claim Check, and manual reports all work normally without any keys."}
          </p>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Routing Mode</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
            {safePolicy.mode === 'auto' ? 'Auto (Free First)' : 'Manual Pin + Failover'}
          </div>
        </div>
        <div className="p-3 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Free Providers</div>
          <div className="mt-1 text-lg font-semibold font-mono-tabular text-emerald-600 dark:text-emerald-400">
            {healthyFree}
          </div>
        </div>
        <div className="p-3 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Free / Paid Calls</div>
          <div className="mt-1 text-lg font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {safeTotals.freeRequestsTotal || 0} / {safeTotals.paidRequestsTotal || 0}
          </div>
        </div>
        <div className="p-3 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Auto Failovers</div>
          <div className="mt-1 text-lg font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            {safeTotals.failoversTriggered || 0}
          </div>
        </div>
        <div className="p-3 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Estimated Cost</div>
          <div className="mt-1 text-lg font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
            ${(safeTotals.estimatedCostUsd || 0).toFixed(4)}
          </div>
        </div>
      </div>

      {/* Policy & Paid Safety Controls */}
      <div className="p-3.5 rounded-md bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              Selection Policy:
            </label>
            <select
              value={safePolicy.mode}
              disabled={busyId === 'policy'}
              onChange={(e) =>
                handlePolicyPatch({
                  mode: e.target.value === 'manual' ? 'manual' : 'auto',
                })
              }
              className="px-2.5 py-1.5 rounded bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39]"
            >
              <option value="auto">Automatic (Free Priority · Complexity · Latency)</option>
              <option value="manual">Manual Preferred Provider (Auto-Failover Safety)</option>
            </select>

            {safePolicy.mode === 'manual' && (
              <select
                value={safePolicy.manualProviderId || ''}
                onChange={(e) => handlePolicyPatch({ manualProviderId: e.target.value || null })}
                className="px-2.5 py-1.5 rounded bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39]"
              >
                <option value="">Select preferred provider...</option>
                {safeProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.tier})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleResetCooldowns()}
              disabled={busyId !== null}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] hover:bg-slate-100 dark:hover:bg-[#2A2E39]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Cooldowns
            </button>
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] hover:bg-slate-100 dark:hover:bg-[#2A2E39]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#2962FF] text-white font-semibold hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Provider
            </button>
          </div>
        </div>

        {/* Paid Authorization Guardrail */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
          <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={paidConfirmChecked || safePolicy.allowPaidUsage}
              onChange={(e) => {
                setPaidConfirmChecked(e.target.checked);
                if (!e.target.checked && safePolicy.allowPaidUsage) {
                  handlePolicyPatch({ allowPaidUsage: false, paidAuthorizedProviderIds: [] });
                }
              }}
              className="rounded border-slate-300 text-[#2962FF]"
            />
            <span>
              <strong>Explicit Paid Authorization Gate:</strong> Keep unchecked to strictly block paid API billing (recommended). Server credentials are read exclusively from environment variables (<code>.env</code> / Secrets).
            </span>
          </label>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0">
            {safePolicy.allowPaidUsage ? (
              <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                <Unlock className="w-3.5 h-3.5" /> Paid Fallback Authorized
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> Free-Only Enforced
              </span>
            )}
          </span>
        </div>
      </div>

      {probeMsg && (
        <div className="p-2.5 rounded border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 flex items-center gap-2">
          <Activity className="w-4 h-4 shrink-0" />
          <span>{probeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAddProvider}
          className="p-3.5 rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] space-y-2.5"
        >
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Register Extensible AI Provider (Server Env Var Reference Only)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="id (e.g., together-free)"
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            />
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (e.g., Together Free Qwen)"
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            />
            <input
              value={newModel}
              onChange={(e) => setNewModel(e.target.value)}
              placeholder="Model name"
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            />
            <select
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as AiProviderKind)}
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            >
              <option value="openai_compatible">OpenAI-Compatible REST</option>
              <option value="gemini">Google Gemini SDK</option>
              <option value="ollama">Local Ollama</option>
            </select>
            <input
              value={newEndpoint}
              onChange={(e) => setNewEndpoint(e.target.value)}
              placeholder="Endpoint URL (for OpenAI-compatible)"
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            />
            <input
              value={newEnvVar}
              onChange={(e) => setNewEnvVar(e.target.value)}
              placeholder="Server Env Var (e.g., TOGETHER_API_KEY)"
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            />
            <select
              value={newTier}
              onChange={(e) => setNewTier(e.target.value as AiTier)}
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            >
              <option value="free">Free Tier</option>
              <option value="paid">Paid Tier (Locked by Default)</option>
            </select>
            <select
              value={newComplexity}
              onChange={(e) => setNewComplexity(e.target.value as AiTaskComplexity)}
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            >
              <option value="simple">Simple Tasks</option>
              <option value="moderate">Moderate Tasks</option>
              <option value="complex">Complex Synthesis</option>
            </select>
            <input
              type="number"
              value={newQuota}
              onChange={(e) => setNewQuota(Number(e.target.value))}
              placeholder="Daily Quota"
              className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busyId === 'add'}
              className="px-3 py-1.5 rounded bg-[#2962FF] text-white font-semibold"
            >
              Save Provider Config
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded border border-slate-200 dark:border-[#2A2E39]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Providers Health Grid */}
      <div className="space-y-2">
        {safeProviders.map((p) => {
          const health = p.health || {
            status: 'disabled' as const,
            keyConfigured: false,
            requestsToday: 0,
            avgLatencyMs: null,
            promptTokens: 0,
            completionTokens: 0,
            estimatedCostUsd: 0,
            lastError: null,
          };
          const badge = STATUS_BADGE[health.status] || STATUS_BADGE.disabled;
          const paidUnlocked =
            p.tier === 'paid' &&
            safePolicy.allowPaidUsage &&
            (safePolicy.paidAuthorizedProviderIds || []).includes(p.id);
          return (
            <div
              key={p.id}
              className="p-3 rounded-md border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] space-y-2"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {p.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono uppercase rounded ${
                        p.tier === 'free'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'bg-purple-500/10 text-purple-700 dark:text-purple-400'
                      }`}
                    >
                      {p.tier}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      model: <code>{p.model}</code>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    <span>
                      Env <code>{p.envVarName}</code>:{' '}
                      {health.keyConfigured ? (
                        <strong className="text-emerald-600 dark:text-emerald-400">configured</strong>
                      ) : (
                        <span className="text-slate-400">missing</span>
                      )}
                    </span>
                    <span>
                      Quota: {health.requestsToday || 0}/{p.dailyQuotaLimit || 1000}
                    </span>
                    <span>
                      Latency: {health.avgLatencyMs !== null && health.avgLatencyMs !== undefined ? `${health.avgLatencyMs}ms` : '—'}
                    </span>
                    <span>
                      Tokens: {(health.promptTokens || 0) + (health.completionTokens || 0)}
                    </span>
                    <span>Cost: ${(health.estimatedCostUsd || 0).toFixed(4)}</span>
                  </div>
                  {health.lastError && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span className="truncate">{health.lastError}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => handleProviderPatch({ id: p.id, enabled: !p.enabled })}
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                      p.enabled
                        ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-[#2A2E39] text-slate-500'
                    }`}
                  >
                    {p.enabled ? 'Enabled' : 'Disabled'}
                  </button>

                  {p.tier === 'paid' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => handleTogglePaidAuthorization(p.id)}
                      className={`px-2.5 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1 ${
                        paidUnlocked
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {paidUnlocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {paidUnlocked ? 'Revoke Paid Auth' : 'Authorize Paid'}
                    </button>
                  )}

                  {health.status === 'cooldown' && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => handleResetCooldowns(p.id)}
                      className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px]"
                    >
                      Reset Cooldown
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyId !== null || !health.keyConfigured}
                    onClick={() => handleProbe(p.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold disabled:opacity-40"
                  >
                    <Zap className="w-3 h-3" />
                    {busyId === p.id ? 'Testing...' : 'Probe'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Routing & Failover Events */}
      {safeEvents.length > 0 && (
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-700 dark:text-slate-200">
            Recent Routing &amp; Failover Events ({safeEvents.length})
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-md bg-white dark:bg-[#1E222D]">
            {safeEvents.slice(0, 12).map((evt, idx) => (
              <div
                key={`${evt.at}-${idx}`}
                className="p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {evt.status === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  )}
                  <span className="font-mono uppercase text-slate-500 dark:text-slate-400">
                    {evt.taskType} ({evt.complexity})
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {evt.selectedModel || 'No eligible free provider'}
                  </span>
                  {evt.failoverUsed && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                      Failover
                    </span>
                  )}
                </div>
                <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                  {evt.latencyMs}ms · {evt.tier}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Square,
  Trash2,
} from 'lucide-react';
import { loadImprovementFocus } from '../lib/documentGenreAnalyzer.ts';
import {
  createDefaultScoutState,
  fetchSeedResearchPack,
  importSeedResearchPackIntoVault,
  loadScoutState,
  saveScoutState,
  scoutSingleTopic,
  type ScoutConfig,
  type ScoutPriority,
  type ScoutSourceId,
  type ScoutState,
  type ScoutTopic,
} from '../lib/researchScout.ts';
import type { MemoryVaultState, PrivacyGovernanceState } from '../lib/scavMemoryEngine.ts';

interface ResearchScoutPanelProps {
  vault: MemoryVaultState;
  privacy: PrivacyGovernanceState;
  onPersistVault: (next: MemoryVaultState) => void;
  onNotify: (kind: 'ok' | 'warn' | 'error', text: string) => void;
  onLogAudit: (msg: string) => void;
}

const PRIORITY_STYLE: Record<ScoutPriority, string> = {
  high: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300',
  medium: 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300',
  watch_low: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300',
};

const PRIORITY_LABEL: Record<ScoutPriority, string> = {
  high: 'High priority',
  medium: 'Medium',
  watch_low: 'Watch / Low',
};

const DISPOSITION_STYLE: Record<string, string> = {
  ingested: 'text-emerald-700 dark:text-emerald-400',
  duplicate: 'text-stone-500 dark:text-zinc-400',
  filtered_low_fit: 'text-amber-700 dark:text-amber-400',
  blocked: 'text-red-700 dark:text-red-400',
};

export const ResearchScoutPanel: React.FC<ResearchScoutPanelProps> = ({
  vault,
  privacy,
  onPersistVault,
  onNotify,
  onLogAudit,
}) => {
  const [scout, setScout] = useState<ScoutState>(() => loadScoutState());
  const [running, setRunning] = useState(false);
  const [seedBusy, setSeedBusy] = useState(false);
  const [progress, setProgress] = useState<{ cur: number; total: number; label: string } | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customQuery, setCustomQuery] = useState('');
  const [decisionFilter, setDecisionFilter] = useState<'all' | 'ingested' | 'filtered_low_fit' | 'duplicate'>('all');
  const stopRef = useRef(false);

  const persistScout = (next: ScoutState) => {
    const cloned: ScoutState = {
      ...next,
      topics: [...next.topics],
      config: { ...next.config, sources: { ...next.config.sources } },
      stats: { ...next.stats },
      recentCandidates: [...next.recentCandidates].slice(0, 120),
      runLog: [...next.runLog].slice(0, 80),
    };
    saveScoutState(cloned);
    setScout(cloned);
  };

  const pushLog = (state: ScoutState, message: string, level: 'info' | 'ok' | 'warn' | 'error' = 'info') => {
    state.runLog = [{ at: new Date().toISOString(), message, level }, ...state.runLog].slice(0, 80);
  };

  const enabledTopics = useMemo(() => scout.topics.filter((t) => t.enabled), [scout.topics]);
  const totals = useMemo(() => {
    let fetched = 0;
    let kept = 0;
    let filtered = 0;
    let dupes = 0;
    for (const s of Object.values(scout.stats)) {
      fetched += s.fetched;
      kept += s.kept;
      filtered += s.filteredOut;
      dupes += s.duplicates;
    }
    return { fetched, kept, filtered, dupes };
  }, [scout.stats]);

  const filteredCandidates = useMemo(() => {
    if (decisionFilter === 'all') return scout.recentCandidates;
    return scout.recentCandidates.filter((c) => c.disposition === decisionFilter);
  }, [scout.recentCandidates, decisionFilter]);

  const handleToggleTopic = (topicId: string) => {
    const next: ScoutState = {
      ...scout,
      topics: scout.topics.map((t) => (t.id === topicId ? { ...t, enabled: !t.enabled } : t)),
    };
    persistScout(next);
  };

  const handleRemoveCustomTopic = (topicId: string) => {
    const next: ScoutState = {
      ...scout,
      topics: scout.topics.filter((t) => t.id !== topicId),
    };
    delete next.stats[topicId];
    persistScout(next);
  };

  const handleAddCustomTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const title = customTitle.trim();
    const query = (customQuery.trim() || title).trim();
    if (!title) return;
    const id = `custom_${Date.now().toString(36)}`;
    const topic: ScoutTopic = {
      id,
      title,
      query,
      priority: 'medium',
      enabled: true,
      appNeed: 'User-added research topic. Filtered and quarantined before any human review.',
    };
    const next: ScoutState = {
      ...scout,
      topics: [topic, ...scout.topics],
      stats: {
        ...scout.stats,
        [id]: {
          topicId: id,
          status: 'idle',
          fetched: 0,
          kept: 0,
          filteredOut: 0,
          duplicates: 0,
          blocked: 0,
          errors: [],
        },
      },
    };
    pushLog(next, `Added custom topic: ${title}`, 'info');
    persistScout(next);
    setCustomTitle('');
    setCustomQuery('');
  };

  const handleUpdateConfig = (patch: Partial<ScoutConfig>) => {
    persistScout({
      ...scout,
      config: {
        ...scout.config,
        ...patch,
        sources: patch.sources ? { ...scout.config.sources, ...patch.sources } : scout.config.sources,
      },
    });
  };

  const handleLoadSeedPack = async () => {
    if (seedBusy || running) return;
    setSeedBusy(true);
    try {
      const pack = await fetchSeedResearchPack();
      const workingVault: MemoryVaultState = {
        ...vault,
        records: [...vault.records],
        notes: [...vault.notes],
        lessons: [...vault.lessons],
        quarantinedActions: [...vault.quarantinedActions],
      };
      const workingScout: ScoutState = {
        ...scout,
        stats: { ...scout.stats },
        recentCandidates: [...scout.recentCandidates],
        runLog: [...scout.runLog],
      };
      const focus = loadImprovementFocus();
      const res = importSeedResearchPackIntoVault(pack, workingScout, workingVault, privacy, focus);

      for (const c of res.candidates) {
        const cur = workingScout.stats[c.topicId] || {
          topicId: c.topicId,
          status: 'done' as const,
          fetched: 0,
          kept: 0,
          filteredOut: 0,
          duplicates: 0,
          blocked: 0,
          errors: [],
        };
        workingScout.stats[c.topicId] = {
          ...cur,
          status: 'done',
          lastRunAt: new Date().toISOString(),
          fetched: cur.fetched + 1,
          kept: cur.kept + (c.disposition === 'ingested' ? 1 : 0),
          duplicates: cur.duplicates + (c.disposition === 'duplicate' ? 1 : 0),
          filteredOut: cur.filteredOut + (c.disposition === 'filtered_low_fit' ? 1 : 0),
          blocked: cur.blocked + (c.disposition === 'blocked' ? 1 : 0),
        };
      }
      workingScout.recentCandidates = [...res.candidates, ...workingScout.recentCandidates].slice(0, 120);
      workingScout.lastRunAt = new Date().toISOString();
      const msg = `Loaded verified arXiv research pack: ${res.added} quarantined record(s) added, ${res.duplicates} already present, ${res.blocked} blocked. Zero rules auto-activated.`;
      pushLog(workingScout, msg, 'ok');
      onPersistVault(workingVault);
      persistScout(workingScout);
      onNotify('ok', msg);
      onLogAudit(`Research Scout: ${msg}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify('error', `Could not load starter pack: ${msg}`);
    } finally {
      setSeedBusy(false);
    }
  };

  const handleRunAutonomousScout = async () => {
    if (running) return;
    if (enabledTopics.length === 0) {
      onNotify('warn', 'Enable at least one topic before starting.');
      return;
    }
    const anySource = Object.values(scout.config.sources).some(Boolean);
    if (!anySource) {
      onNotify('warn', 'Enable at least one search source (Crossref, Wikipedia, or Europe PMC).');
      return;
    }

    setRunning(true);
    stopRef.current = false;

    const workingVault: MemoryVaultState = {
      ...vault,
      records: [...vault.records],
      notes: [...vault.notes],
      lessons: [...vault.lessons],
      quarantinedActions: [...vault.quarantinedActions],
    };
    const workingScout: ScoutState = {
      ...scout,
      topics: [...scout.topics],
      stats: { ...scout.stats },
      recentCandidates: [...scout.recentCandidates],
      runLog: [...scout.runLog],
    };
    const focus = loadImprovementFocus();

    let runKept = 0;
    let runFiltered = 0;
    let runDupes = 0;
    let runErrors = 0;

    pushLog(
      workingScout,
      `Started autonomous search across ${enabledTopics.length} enabled topic(s) (filter: ${scout.config.minFit}).`,
      'info'
    );
    persistScout(workingScout);

    try {
      for (let i = 0; i < enabledTopics.length; i++) {
        if (stopRef.current) {
          pushLog(workingScout, 'Stopped by operator before remaining topics ran.', 'warn');
          break;
        }
        const topic = enabledTopics[i];
        setProgress({ cur: i + 1, total: enabledTopics.length, label: topic.title });
        workingScout.stats[topic.id] = {
          ...(workingScout.stats[topic.id] || {
            topicId: topic.id,
            fetched: 0,
            kept: 0,
            filteredOut: 0,
            duplicates: 0,
            blocked: 0,
            errors: [],
          }),
          status: 'running',
        };
        persistScout(workingScout);

        const result = await scoutSingleTopic(topic, scout.config, workingVault, privacy, focus);
        const prev = workingScout.stats[topic.id];
        workingScout.stats[topic.id] = {
          ...result.stats,
          fetched: (prev?.fetched || 0) + result.stats.fetched,
          kept: (prev?.kept || 0) + result.stats.kept,
          filteredOut: (prev?.filteredOut || 0) + result.stats.filteredOut,
          duplicates: (prev?.duplicates || 0) + result.stats.duplicates,
          blocked: (prev?.blocked || 0) + result.stats.blocked,
        };
        workingScout.recentCandidates = [...result.candidates, ...workingScout.recentCandidates].slice(0, 120);
        runKept += result.stats.kept;
        runFiltered += result.stats.filteredOut;
        runDupes += result.stats.duplicates;
        runErrors += result.stats.errors.length;

        pushLog(
          workingScout,
          `${topic.title}: fetched ${result.stats.fetched}, kept ${result.stats.kept}, filtered ${result.stats.filteredOut}, dupes ${result.stats.duplicates}${result.stats.errors.length ? ` (errors: ${result.stats.errors.join('; ')})` : ''}.`,
          result.stats.errors.length ? 'warn' : 'ok'
        );

        onPersistVault({
          ...workingVault,
          records: [...workingVault.records],
          notes: [...workingVault.notes],
          lessons: [...workingVault.lessons],
          quarantinedActions: [...workingVault.quarantinedActions],
        });
        persistScout(workingScout);

        if (i < enabledTopics.length - 1 && !stopRef.current) {
          await new Promise((r) => setTimeout(r, scout.config.politeDelayMs));
        }
      }

      workingScout.lastRunAt = new Date().toISOString();
      persistScout(workingScout);
      const summary = `Autonomous scout finished: ${runKept} new quarantined record(s) saved, ${runFiltered} low-signal hit(s) filtered out, ${runDupes} duplicate(s) skipped${runErrors ? `, ${runErrors} source error(s)` : ''}. Zero rules auto-activated.`;
      onNotify(runErrors > 0 ? 'warn' : 'ok', summary);
      onLogAudit(`Research Scout: ${summary}`);
    } finally {
      setRunning(false);
      setProgress(null);
      stopRef.current = false;
    }
  };

  const handleReset = () => {
    const fresh = createDefaultScoutState();
    persistScout(fresh);
    onNotify('ok', 'Research Scout topics and counters reset to recommended defaults.');
  };

  const topicTitleById = useMemo(
    () => new Map(scout.topics.map((t) => [t.id, t.title])),
    [scout.topics]
  );

  return (
    <div className="space-y-5">
      {/* Guardrail + Actions */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Autonomous Research Scout (Quarantined Download &amp; Priority Filter)
            </h3>
            <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
              Automatically searches public academic sources across prioritized topics, scores every hit against what SCAV actually needs, drops duplicates and empty citations, and stores only qualifying papers inside <strong>Store 1 + Quarantine</strong>. Nothing downloaded here can rewrite code or activate rules without passing the 7 Fixed Tests and your approval.
            </p>
          </div>
          <div className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-zinc-400 whitespace-nowrap">
            Fetched: {totals.fetched} · Kept: {totals.kept} · Filtered: {totals.filtered} · Dupes: {totals.dupes}
          </div>
        </div>

        {/* Honest pushback banner */}
        <div className="p-3 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 flex items-start gap-2.5 text-[11px] leading-relaxed">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Why 3 topics are off by default:</strong> Unrestricted <em>self-modifying architecture</em> conflicts with SCAV&apos;s auditability and quarantine gate, while <em>autopoietic computing</em> and <em>bio-inspired self-organisation</em> currently return heavy theory/noise compared to concrete recovery, metacognition, and anomaly-detection work. You can toggle any of them on below anytime.
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running || seedBusy}
            onClick={() => void handleLoadSeedPack()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {seedBusy ? 'Importing arXiv pack...' : 'Load Verified arXiv Pack (18)'}
          </button>

          {!running ? (
            <button
              type="button"
              disabled={seedBusy}
              onClick={() => void handleRunAutonomousScout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Run Autonomous Search &amp; Download ({enabledTopics.length} topics)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                stopRef.current = true;
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-red-700 text-white font-semibold"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Queue
            </button>
          )}

          <button
            type="button"
            disabled={running}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>

          {progress && (
            <span className="text-[11px] font-mono text-stone-600 dark:text-zinc-400">
              [{progress.cur}/{progress.total}] Searching: {progress.label}
            </span>
          )}
        </div>

        {/* Config strip */}
        <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-700 dark:text-zinc-300">Quality / Relevance Gate</span>
            <select
              value={scout.config.minFit}
              onChange={(e) => handleUpdateConfig({ minFit: e.target.value as ScoutConfig['minFit'] })}
              className="w-full px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 dark:text-zinc-100"
            >
              <option value="partial_fit">Focused (recommended — score ≥ 22/100 + abstract)</option>
              <option value="strong_fit">Strict (top fit only — score ≥ 30/100 + abstract)</option>
              <option value="any">Broad (keep all including metadata-only)</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-stone-700 dark:text-zinc-300">Max Kept Per Topic</span>
            <select
              value={scout.config.maxPerTopic}
              onChange={(e) => handleUpdateConfig({ maxPerTopic: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 dark:text-zinc-100"
            >
              <option value={2}>2 papers per topic</option>
              <option value={4}>4 papers per topic</option>
              <option value={6}>6 papers per topic</option>
            </select>
          </label>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-stone-700 dark:text-zinc-300 block">Live Browser Sources (CORS-safe)</span>
            <div className="flex flex-wrap gap-2 pt-0.5">
              {(
                [
                  { id: 'crossref', label: 'Crossref' },
                  { id: 'wikipedia', label: 'Wikipedia' },
                  { id: 'europepmc', label: 'Europe PMC' },
                ] as Array<{ id: ScoutSourceId; label: string }>
              ).map((src) => (
                <label key={src.id} className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scout.config.sources[src.id]}
                    onChange={(e) =>
                      handleUpdateConfig({
                        sources: { ...scout.config.sources, [src.id]: e.target.checked },
                      })
                    }
                  />
                  {src.label}
                </label>
              ))}
            </div>
            <p className="text-[10px] text-stone-500 dark:text-zinc-500">
              arXiv blocks direct browser CORS, so pre-fetched CS arXiv abstracts load via the button above. Europe PMC defaults off (heavy biomedical noise).
            </p>
          </div>
        </div>
      </section>

      {/* Topic Priority List */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Prioritized Research Topics ({enabledTopics.length}/{scout.topics.length} active)
          </h3>
        </div>

        <form onSubmit={handleAddCustomTopic} className="flex flex-wrap gap-2 pb-2 border-b border-stone-200 dark:border-zinc-800">
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Add custom topic (e.g. Formal verification of memory stores)"
            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 dark:text-zinc-100"
          />
          <input
            type="text"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="Optional search keywords"
            className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-stone-900 dark:text-zinc-100"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Topic
          </button>
        </form>

        <div className="divide-y divide-stone-200 dark:divide-zinc-800">
          {scout.topics.map((t) => {
            const st = scout.stats[t.id];
            const isCustom = t.id.startsWith('custom_');
            return (
              <div key={t.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 flex-1 min-w-[260px]">
                  <input
                    type="checkbox"
                    checked={t.enabled}
                    disabled={running}
                    onChange={() => handleToggleTopic(t.id)}
                    className="mt-1"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${t.enabled ? 'text-stone-900 dark:text-zinc-100' : 'text-stone-500 dark:text-zinc-500'}`}>
                        {t.title}
                      </span>
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${PRIORITY_STYLE[t.priority]}`}>
                        {PRIORITY_LABEL[t.priority]}
                      </span>
                      {st?.status === 'running' && (
                        <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400">searching...</span>
                      )}
                      {st?.status === 'error' && (
                        <span className="text-[10px] font-mono text-red-600 dark:text-red-400">error</span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-400">{t.appNeed}</p>
                    {t.pushback && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">{t.pushback}</p>
                    )}
                    <p className="text-[10px] font-mono text-stone-500 dark:text-zinc-500">Query: {t.query}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-[11px] text-stone-600 dark:text-zinc-400">
                  <span>in:{st?.fetched ?? 0}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">kept:{st?.kept ?? 0}</span>
                  <span className="text-amber-700 dark:text-amber-400">drop:{st?.filteredOut ?? 0}</span>
                  <span>dup:{st?.duplicates ?? 0}</span>
                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomTopic(t.id)}
                      className="text-stone-400 hover:text-red-600"
                      title="Remove custom topic"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Screening Decisions */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Recent Screening Decisions ({filteredCandidates.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'ingested', label: 'Kept (Quarantined)' },
                { id: 'filtered_low_fit', label: 'Filtered Out' },
                { id: 'duplicate', label: 'Duplicates' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDecisionFilter(f.id)}
                className={`px-2.5 py-1 rounded text-[11px] border ${
                  decisionFilter === f.id
                    ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-stone-900 dark:border-zinc-100'
                    : 'border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredCandidates.length === 0 ? (
          <p className="text-stone-500 dark:text-zinc-400">
            No candidates screened yet. Click <strong>Load Verified arXiv Pack (18)</strong> or <strong>Run Autonomous Search &amp; Download</strong> to populate this log.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-400">
                  <th className="py-2 pr-3 font-medium">Paper</th>
                  <th className="py-2 pr-3 font-medium">Topic</th>
                  <th className="py-2 pr-3 font-medium">Fit</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 font-medium">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/70">
                {filteredCandidates.slice(0, 40).map((c) => (
                  <tr key={`${c.id}_${c.fetchedAt}`}>
                    <td className="py-2 pr-3 max-w-xs">
                      <div className="font-medium text-stone-900 dark:text-zinc-100 line-clamp-2">
                        {c.url ? (
                          <a href={c.url} target="_blank" rel="noreferrer" className="hover:underline inline-flex items-center gap-1">
                            <span>{c.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          c.title
                        )}
                      </div>
                      <div className="text-[10px] text-stone-500 dark:text-zinc-500">{c.year || 'n/a'} · {c.assessment.primaryGenre.shortLabel}</div>
                    </td>
                    <td className="py-2 pr-3 text-stone-600 dark:text-zinc-400 max-w-[160px]">
                      {topicTitleById.get(c.topicId) || c.topicId}
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums text-stone-800 dark:text-zinc-200 whitespace-nowrap">
                      {c.assessment.fitScore}/100
                    </td>
                    <td className="py-2 pr-3 font-mono text-stone-600 dark:text-zinc-400 whitespace-nowrap">
                      {c.source}
                    </td>
                    <td className="py-2 max-w-[220px]">
                      <div className={`font-semibold inline-flex items-center gap-1 ${DISPOSITION_STYLE[c.disposition] || ''}`}>
                        {c.disposition === 'ingested' && <CheckCircle2 className="w-3 h-3" />}
                        {c.disposition.replace(/_/g, ' ')}
                      </div>
                      {c.reason && <div className="text-[10px] text-stone-500 dark:text-zinc-500">{c.reason}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Run Log */}
      {scout.runLog.length > 0 && (
        <section className="p-4 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
          <h3 className="text-xs font-semibold text-stone-900 dark:text-zinc-100">Scout Activity Log</h3>
          <div className="max-h-40 overflow-y-auto space-y-1 font-mono text-[10px] text-stone-600 dark:text-zinc-400">
            {scout.runLog.map((entry, idx) => (
              <div key={`${entry.at}_${idx}`} className={entry.level === 'warn' ? 'text-amber-700 dark:text-amber-400' : entry.level === 'error' ? 'text-red-700 dark:text-red-400' : ''}>
                <span className="opacity-60">{entry.at.slice(11, 19)}</span> · {entry.message}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

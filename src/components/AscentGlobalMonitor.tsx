import React, { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Network,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import type { AscentEcosystemState, GlobalIntelSector } from '../types/ascent.ts';
import { generateAscentMultiAgentBriefApi, refreshAscentGlobalApi } from '../lib/api.ts';

interface Props {
  state: AscentEcosystemState;
  activeCaseId?: string;
  activeCaseQuestion?: string;
  onStateChange: (next: AscentEcosystemState) => void;
}

const SECTORS: Array<{ id: 'all' | GlobalIntelSector; label: string }> = [
  { id: 'all', label: 'All 6 Sectors' },
  { id: 'politics_governance', label: 'Politics & Governance' },
  { id: 'economics_finance', label: 'Economics & Finance' },
  { id: 'science_technology', label: 'Science & Tech' },
  { id: 'cybersecurity', label: 'Cybersecurity (CISA KEV)' },
  { id: 'public_safety_infrastructure', label: 'Public Safety & Infrastructure' },
  { id: 'environment', label: 'Environment' },
];

function formatBriefText(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val == null) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return val.map(formatBriefText).filter(Boolean).join('; ');
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.question === 'string') {
      const ctx = typeof obj.context === 'string' && obj.context.trim() ? ` — ${obj.context.trim()}` : '';
      return `${obj.question.trim()}${ctx}`;
    }
    const topic = typeof obj.topic === 'string' ? obj.topic.trim() : '';
    const summary =
      typeof obj.summary === 'string'
        ? obj.summary.trim()
        : typeof obj.finding === 'string'
        ? obj.finding.trim()
        : '';
    const specs = Array.isArray(obj.specialists)
      ? obj.specialists.map(formatBriefText).filter(Boolean).join(', ')
      : '';
    if (topic || summary) {
      const head = topic ? (specs ? `${topic} (${specs})` : topic) : specs ? `(${specs})` : '';
      return head && summary ? `${head}: ${summary}` : head || summary;
    }
    return Object.values(obj).map(formatBriefText).filter(Boolean).join(' — ');
  }
  return String(val);
}

export const AscentGlobalMonitor: React.FC<Props> = ({
  state,
  activeCaseId,
  activeCaseQuestion,
  onStateChange,
}) => {
  const [sector, setSector] = useState<'all' | GlobalIntelSector>('all');
  const [query, setQuery] = useState(activeCaseQuestion || '');
  const [briefTopic, setBriefTopic] = useState(
    activeCaseQuestion || 'Global Macro, Geopolitical, Weather & Risk Synthesis'
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleRefreshGlobal = async () => {
    setBusy('global');
    setErr(null);
    setMsg(null);
    try {
      const res = await refreshAscentGlobalApi(query.trim());
      onStateChange(res.state);
      setMsg(`Synced ${res.items.length} global intelligence items across live feeds.`);
    } catch (e: any) {
      setErr(e?.message || 'Global intelligence refresh failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleRunMultiAgent = async () => {
    setBusy('brief');
    setErr(null);
    setMsg(null);
    try {
      const res = await generateAscentMultiAgentBriefApi(briefTopic.trim(), activeCaseId);
      onStateChange(res.state);
      setMsg(`Generated Multi-Agent Specialist Brief (${res.brief.specialists.length} specialist perspectives preserved).`);
    } catch (e: any) {
      setErr(e?.message || 'Multi-agent brief generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const items =
    sector === 'all'
      ? state.globalIntel
      : state.globalIntel.filter((i) => i.sector === sector);

  const latestBrief = state.multiAgentBriefs[0];

  return (
    <div className="space-y-5">
      {msg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline">Dismiss</button>
        </div>
      )}
      {err && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 flex justify-between">
          <span>{err}</span>
          <button type="button" onClick={() => setErr(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Global Monitoring Control & Adapter Status */}
      <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#089981]" />
              Global Intelligence Monitor (6 Sectors)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Separates verified primary bulletins and factual reports from syndication clusters. Guardian full-text activates automatically when GUARDIAN_API_KEY is configured.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Optional query filter (e.g. sanctions, gold, grid)..."
              className="px-3 py-1.5 w-64 text-xs bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
            />
            <button
              type="button"
              disabled={busy === 'global'}
              onClick={() => void handleRefreshGlobal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:opacity-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'global' ? 'animate-spin' : ''}`} />
              {busy === 'global' ? 'Scanning Wires...' : 'Refresh Global Feeds'}
            </button>
          </div>
        </div>

        {/* Adapter / API Credential Health Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {state.globalAdaptersStatus.map((ad) => (
            <div
              key={ad.adapter}
              className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white truncate">{ad.adapter}</span>
                <span
                  className={`font-mono-tabular uppercase text-[10px] font-semibold shrink-0 ${
                    ad.status === 'complete'
                      ? 'text-[#089981]'
                      : ad.status === 'awaiting_api_credentials'
                      ? 'text-[#D97706]'
                      : 'text-[#F23645]'
                  }`}
                >
                  {ad.status.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{ad.detail}</div>
            </div>
          ))}
        </div>

        {/* Sector Filter Buttons */}
        <div className="flex flex-wrap gap-1.5 text-xs">
          {SECTORS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSector(s.id)}
              className={`px-2.5 py-1 rounded border ${
                sector === s.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {items.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No global items loaded for this filter. Click "Refresh Global Feeds" to poll CISA KEV, UN News, BBC, NPR, DW, GDELT, OpenAlex, and The Guardian.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39] max-h-96 overflow-y-auto text-xs">
            {items.slice(0, 40).map((it) => (
              <div key={it.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-3xl">
                  <div className="font-semibold text-slate-900 dark:text-white">{it.title}</div>
                  {it.summary && (
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{it.summary.slice(0, 260)}</p>
                  )}
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {it.sector.replace(/_/g, ' ')} · Publisher: <strong>{it.publisher}</strong> · Authority: {it.issuingAuthority} · Cluster: <code>{it.originClusterKey}</code>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0 font-mono-tabular text-[11px]">
                  <span className={it.verificationStatus === 'official_primary' ? 'text-[#089981] font-semibold' : 'text-slate-500'}>
                    {it.verificationStatus.replace('_', ' ')}
                  </span>
                  <span className="text-slate-400">{it.publishedAt ? new Date(it.publishedAt).toLocaleDateString() : ''}</span>
                  {it.url && (
                    <a
                      href={it.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2962FF] hover:underline font-sans"
                    >
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Multi-Agent Specialist Disagreement & Repetition Engine */}
      <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#2962FF]" />
              Multi-Agent Specialist Engine (12 Roles · Preserved Dissent &amp; Syndication Audit)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Synthesizes findings across Market, Quantitative, Technical, Economic, Weather, Environmental, Global News, Science, Cyber, Risk, Data Quality, and Evidence Verification roles without forcing consensus.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={briefTopic}
              onChange={(e) => setBriefTopic(e.target.value)}
              className="px-3 py-1.5 w-72 text-xs bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
            />
            <button
              type="button"
              disabled={busy === 'brief'}
              onClick={() => void handleRunMultiAgent()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-50"
            >
              <Network className="w-3.5 h-3.5" />
              {busy === 'brief' ? 'Synthesizing...' : 'Generate Multi-Agent Brief'}
            </button>
          </div>
        </div>

        {latestBrief && (
          <div className="space-y-4 text-xs">
            {(latestBrief.sharedSourceRepetitionWarnings || []).length > 0 && (
              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Shared-Source Repetition Warnings
                </div>
                {latestBrief.sharedSourceRepetitionWarnings.map((w, i) => (
                  <div key={i}>• {formatBriefText(w)}</div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1.5">
                <div className="font-semibold text-[#089981]">Agreements ({(latestBrief.agreements || []).length})</div>
                {(latestBrief.agreements || []).map((a, i) => (
                  <div key={i} className="text-slate-700 dark:text-slate-300">• {formatBriefText(a)}</div>
                ))}
              </div>
              <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1.5">
                <div className="font-semibold text-[#F23645]">Preserved Disagreements ({(latestBrief.disagreements || []).length})</div>
                {(latestBrief.disagreements || []).length === 0 ? (
                  <div className="text-slate-500">No inter-agent dissent recorded in this cycle.</div>
                ) : (
                  (latestBrief.disagreements || []).map((d, i) => (
                    <div key={i} className="text-slate-700 dark:text-slate-300">• {formatBriefText(d)}</div>
                  ))
                )}
              </div>
              <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-[#2962FF]" />
                  Unresolved Questions
                </div>
                {(latestBrief.unresolvedQuestions || []).map((q, i) => (
                  <div key={i} className="text-slate-700 dark:text-slate-300">• {formatBriefText(q)}</div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(latestBrief.specialists || []).map((sp, spIdx) => (
                <div
                  key={`${sp.role || 'sp'}_${spIdx}`}
                  className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{formatBriefText(sp.title)}</span>
                    <span
                      className={`font-mono-tabular uppercase text-[10px] font-semibold ${
                        sp.stance === 'supportive'
                          ? 'text-[#089981]'
                          : sp.stance === 'dissenting'
                          ? 'text-[#F23645]'
                          : 'text-[#D97706]'
                      }`}
                    >
                      {String(sp.stance || 'cautious').replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{formatBriefText(sp.finding)}</p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Uncertainty: {formatBriefText(sp.uncertainty)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

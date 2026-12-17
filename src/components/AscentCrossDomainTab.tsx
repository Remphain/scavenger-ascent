import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Copy,
  Download,
  ExternalLink,
  Flame,
  GitMerge,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Upload,
} from 'lucide-react';
import type {
  AscentEcosystemState,
  CrossDomainDomain,
  CrossDomainLink,
  CrossDomainLinkClass,
  CrossDomainLinkVerdict,
} from '../types/ascent.ts';
import {
  addCrossDomainFindingApi,
  fetchCrossDomainFeedApi,
  importCrossDomainArchiveApi,
  recomputeCrossDomainLinksApi,
  reviewCrossDomainLinkApi,
  runCrossDomainBaselineApi,
  runCrossDomainSelfTestApi,
  updateCrossDomainConfigApi,
} from '../lib/api.ts';

interface Props {
  state: AscentEcosystemState;
  onStateChange: (next: AscentEcosystemState) => void;
}

const DOMAINS: Array<{ id: CrossDomainDomain; label: string }> = [
  { id: 'weather', label: 'Weather' },
  { id: 'environmental', label: 'Environmental / Seismic' },
  { id: 'global', label: 'Global Events' },
  { id: 'economic', label: 'Economic' },
  { id: 'trading', label: 'Trading / Market' },
  { id: 'research', label: 'SCAVENGER Research' },
];

export const AscentCrossDomainTab: React.FC<Props> = ({ state, onStateChange }) => {
  const xd = state.crossDomain || {
    windowDays: 7,
    maxDistanceKm: 500,
    findings: [],
    links: [],
    baseline: null,
    lastUpdatedAt: state.updatedAt,
  };

  const [windowDays, setWindowDays] = useState(xd.windowDays);
  const [maxDistanceKm, setMaxDistanceKm] = useState(xd.maxDistanceKm);
  const [busyFeed, setBusyFeed] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual finding entry
  const [fDomain, setFDomain] = useState<CrossDomainDomain>('economic');
  const [fTitle, setFTitle] = useState('');
  const [fDate, setFDate] = useState(new Date().toISOString().slice(0, 10));
  const [fLat, setFLat] = useState('');
  const [fLon, setFLon] = useState('');
  const [fSource, setFSource] = useState('');
  const [fUrl, setFUrl] = useState('');
  const [fSummary, setFSummary] = useState('');

  // Active link review editor
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editCls, setEditCls] = useState<CrossDomainLinkClass>('co_occurrence');
  const [editVerdict, setEditVerdict] = useState<CrossDomainLinkVerdict>('unreviewed');
  const [editReason, setEditReason] = useState('');
  const [editQuote, setEditQuote] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editCounter, setEditCounter] = useState('');

  const [selfTestRes, setSelfTestRes] = useState<{
    passed: number;
    failed: number;
    details: string[];
  } | null>(null);

  const importRef = useRef<HTMLInputElement>(null);

  const metrics = useMemo(() => {
    const links = xd.links || [];
    const total = links.length;
    const reviewed = links.filter((l) => l.verdict !== 'unreviewed').length;
    const useful = links.filter((l) => l.verdict === 'useful').length;
    const coincidence = links.filter((l) => l.verdict === 'coincidence').length;
    const useless = links.filter((l) => l.verdict === 'useless' || l.verdict === 'disproved').length;
    const documented = links.filter((l) => l.cls === 'documented_relationship').length;
    const precisionPct = reviewed > 0 ? Math.round((useful / reviewed) * 100) : null;
    const uselessRatePct = reviewed > 0 ? Math.round(((useless + coincidence) / reviewed) * 100) : null;
    let verdict = 'INSUFFICIENT REVIEW DATA';
    if (reviewed >= 3) {
      if ((uselessRatePct ?? 0) >= 60) verdict = 'HIGH USELESS LINK RATE — RAISE EVIDENCE THRESHOLD';
      else if ((precisionPct ?? 0) >= 60) verdict = 'ACCEPTABLE CO-OCCURRENCE SIGNAL';
      else verdict = 'MIXED PRECISION — HUMAN ADJUDICATION NEEDED';
    }
    return { total, reviewed, useful, coincidence, useless, documented, precisionPct, uselessRatePct, verdict };
  }, [xd.links]);

  const startEditLink = (l: CrossDomainLink) => {
    setEditingLinkId(l.id);
    setEditCls(l.cls);
    setEditVerdict(l.verdict);
    setEditReason(l.reason || '');
    setEditQuote(l.supportingQuote || '');
    setEditUrl(l.supportingUrl || '');
    setEditCounter(l.counterEvidence || '');
    setErrorMsg(null);
  };

  const handleFetchProvider = async (provider: 'usgs' | 'open_meteo' | 'eonet') => {
    setBusyFeed(provider);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetchCrossDomainFeedApi({ provider });
      onStateChange(res.state);
      setStatusMsg(`Fetched ${res.totalFetched} record(s) from ${provider.toUpperCase()} (${res.added} new).`);
    } catch (err: any) {
      setErrorMsg(err?.message || `Failed to query ${provider}.`);
    } finally {
      setBusyFeed(null);
    }
  };

  const handleSaveThresholds = async () => {
    setErrorMsg(null);
    try {
      const res = await updateCrossDomainConfigApi({ windowDays, maxDistanceKm });
      onStateChange(res.state);
      setStatusMsg(`Recomputed overlaps with ±${windowDays}d and ${maxDistanceKm} km window.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update Cross-Domain thresholds.');
    }
  };

  const handleAddFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim()) return;
    setErrorMsg(null);
    try {
      const res = await addCrossDomainFindingApi({
        domain: fDomain,
        title: fTitle.trim(),
        date: fDate,
        lat: fLat.trim() || null,
        lon: fLon.trim() || null,
        sourceName: fSource.trim() || 'Manual entry',
        url: fUrl.trim(),
        summary: fSummary.trim(),
      });
      onStateChange(res.state);
      setFTitle('');
      setFSummary('');
      setFUrl('');
      setStatusMsg('Added cross-domain finding and updated overlap candidates.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add finding.');
    }
  };

  const handleSaveLinkReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLinkId) return;
    setErrorMsg(null);
    try {
      const res = await reviewCrossDomainLinkApi({
        linkId: editingLinkId,
        cls: editCls,
        verdict: editVerdict,
        reason: editReason,
        supportingQuote: editQuote,
        supportingUrl: editUrl,
        counterEvidence: editCounter,
      });
      onStateChange(res.state);
      setEditingLinkId(null);
      setStatusMsg('Saved evidentiary classification & human review verdict.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Classification validation blocked save.');
    }
  };

  const handleRunBaseline = async () => {
    setBusyFeed('baseline');
    setErrorMsg(null);
    try {
      const res = await runCrossDomainBaselineApi(200, 1337);
      onStateChange(res.state);
      setStatusMsg('Completed 200-run seeded random-date Monte Carlo chance check.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Monte Carlo baseline failed.');
    } finally {
      setBusyFeed(null);
    }
  };

  const handleExportArchive = () => {
    const payload = {
      schema: 'scavenger-cross-domain',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      config: { windowDays: xd.windowDays, maxDistanceKm: xd.maxDistanceKm },
      findings: xd.findings,
      links: xd.links,
      baseline: xd.baseline,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `scavenger-cross-domain-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleCopyBriefing = () => {
    const lines = [
      '# ASCENT Cross-Domain Briefing',
      `Window: ±${xd.windowDays}d | Max km: ${xd.maxDistanceKm} | Findings: ${xd.findings.length} | Overlaps: ${xd.links.length}`,
      'Rule: Time and place overlap only. The engine makes no causal claim.',
      `Precision: ${metrics.precisionPct != null ? metrics.precisionPct + '%' : 'N/A'} (${metrics.verdict})`,
      ...(xd.baseline
        ? [`Monte Carlo (n=${xd.baseline.runs}): observed ${xd.baseline.observedLinks}, mean ${xd.baseline.randomMean}, max ${xd.baseline.randomMax} — ${xd.baseline.verdict}`]
        : []),
      ...xd.links.slice(0, 25).map(
        (l) => `- [${l.cls}/${l.verdict}] (${l.aDomain}) ${l.aTitle} ↔ (${l.bDomain}) ${l.bTitle} (${l.daysApart}d${l.distanceKm != null ? `, ${l.distanceKm}km` : ''})`
      ),
    ];
    void navigator.clipboard.writeText(lines.join('\n'));
    setStatusMsg('Copied Cross-Domain Markdown briefing to clipboard.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importCrossDomainArchiveApi(parsed);
      onStateChange(res.state);
      setStatusMsg(`Merged Cross-Domain archive: +${res.addedFindings} findings, +${res.mergedLinks} reviews.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not import Cross-Domain archive.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRunSelfTest = async () => {
    try {
      const res = await runCrossDomainSelfTestApi();
      setSelfTestRes(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Self-test request failed.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Header & Epistemic Rule */}
      <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-[#2962FF]" />
              Cross-Domain Time &amp; Place Overlap Engine
            </h2>
            <p className="text-slate-500 dark:text-slate-400">
              Detects temporal and spatial overlaps across weather, seismic/EONET, global events, markets, and SCAVENGER research.
              <strong> Co-occurrence is never proof of causality</strong> — every promotion requires quoted source evidence or an explicit reasoning note.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyBriefing}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-medium hover:border-[#2962FF]"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Briefing
            </button>
            <button
              type="button"
              onClick={handleExportArchive}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-medium hover:border-[#2962FF]"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-medium hover:border-[#2962FF]"
            >
              <Upload className="w-3.5 h-3.5" />
              Merge JSON
            </button>
            <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={handleImportFile} />
          </div>
        </div>

        {/* Live Telemetry Fetch Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39]">
          <button
            type="button"
            disabled={busyFeed !== null}
            onClick={() => void handleFetchProvider('usgs')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2962FF] text-white font-semibold rounded-md hover:bg-[#1E53E5] disabled:opacity-50"
          >
            <Activity className="w-3.5 h-3.5" />
            {busyFeed === 'usgs' ? 'Loading USGS...' : 'Fetch USGS Earthquakes'}
          </button>
          <button
            type="button"
            disabled={busyFeed !== null}
            onClick={() => void handleFetchProvider('open_meteo')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] font-semibold rounded-md hover:border-[#2962FF] disabled:opacity-50"
          >
            <CloudRain className="w-3.5 h-3.5 text-[#089981]" />
            {busyFeed === 'open_meteo' ? 'Loading Open-Meteo...' : 'Fetch Global Open-Meteo Hubs'}
          </button>
          <button
            type="button"
            disabled={busyFeed !== null}
            onClick={() => void handleFetchProvider('eonet')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] font-semibold rounded-md hover:border-[#2962FF] disabled:opacity-50"
          >
            <Flame className="w-3.5 h-3.5 text-[#D97706]" />
            {busyFeed === 'eonet' ? 'Loading NASA EONET...' : 'Fetch NASA EONET Events'}
          </button>
          <button
            type="button"
            disabled={busyFeed !== null}
            onClick={() => void handleRunBaseline()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] font-semibold rounded-md hover:border-[#2962FF] disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            200-Run Chance Check
          </button>
          <button
            type="button"
            onClick={() => void handleRunSelfTest()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] font-medium rounded-md hover:border-[#2962FF]"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#089981]" />
            Engine Self-Test
          </button>
        </div>

        {/* Window Controls */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39] items-end">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Time Window (± Days)</label>
            <input
              type="number"
              min={0}
              max={90}
              value={windowDays}
              onChange={(e) => setWindowDays(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max Spatial Radius (km)</label>
            <input
              type="number"
              min={10}
              max={20000}
              value={maxDistanceKm}
              onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-mono-tabular"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSaveThresholds()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold rounded-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Apply &amp; Recompute
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await recomputeCrossDomainLinksApi();
              onStateChange(res.state);
            }}
            className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-medium hover:border-[#2962FF]"
          >
            Recalculate Links
          </button>
        </div>
      </section>

      {statusMsg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 flex justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="underline">Dismiss</button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200 flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Metrics & Monte Carlo Chance Baseline */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl">
          <div className="text-[11px] uppercase text-slate-500">Tracked Findings</div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-1">{xd.findings.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Across 6 domains</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl">
          <div className="text-[11px] uppercase text-slate-500">Candidate Overlaps</div>
          <div className="text-2xl font-bold font-mono-tabular text-[#2962FF] mt-1">{metrics.total}</div>
          <div className="text-[11px] text-slate-500 mt-1">{metrics.documented} documented · {metrics.reviewed} reviewed</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl">
          <div className="text-[11px] uppercase text-slate-500">Review Precision</div>
          <div className="text-2xl font-bold font-mono-tabular text-[#089981] mt-1">
            {metrics.precisionPct != null ? `${metrics.precisionPct}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{metrics.verdict}</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl">
          <div className="text-[11px] uppercase text-slate-500">Monte Carlo Baseline</div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-1">
            {xd.baseline ? `${xd.baseline.observedLinks} vs ${xd.baseline.randomMean}` : 'Not run'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
            {xd.baseline ? xd.baseline.verdict : 'Run 200-iteration permutation check above'}
          </div>
        </div>
      </div>

      {selfTestRes && (
        <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2">
          <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#089981]" />
              Cross-Domain Engine Verification ({selfTestRes.passed} passed, {selfTestRes.failed} failed)
            </span>
            <button type="button" onClick={() => setSelfTestRes(null)} className="text-slate-400 underline">Hide</button>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-1 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
            {selfTestRes.details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Split: Links Review vs Manual Finding Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-3">
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Candidate Co-Occurrences &amp; Verified Relationships ({xd.links.length})
            </h3>
            {xd.links.length === 0 ? (
              <div className="py-8 text-center text-slate-500">
                Fetch feeds above or add manual findings across at least 2 domains to test temporal &amp; spatial overlaps.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                {xd.links.slice(0, 60).map((l) => (
                  <div key={l.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          [{l.aDomain}] {l.aTitle} ↔ [{l.bDomain}] {l.bTitle}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-500 mt-0.5">
                          {l.daysApart}d apart
                          {l.distanceKm != null ? ` · ${l.distanceKm} km` : ' · Non-localized comparison'}
                          {' · '}Class: <span className="font-semibold text-slate-700 dark:text-slate-200">{l.cls}</span>
                          {' · '}Verdict: <span className="font-semibold text-slate-700 dark:text-slate-200">{l.verdict}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => (editingLinkId === l.id ? setEditingLinkId(null) : startEditLink(l))}
                        className="px-2.5 py-1 border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-medium hover:border-[#2962FF]"
                      >
                        {editingLinkId === l.id ? 'Close' : 'Review / Classify'}
                      </button>
                    </div>
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {l.caution}
                    </div>
                    {l.supportingQuote && (
                      <div className="p-2 rounded bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] text-[11px]">
                        "{l.supportingQuote}"{' '}
                        {l.supportingUrl && (
                          <a href={l.supportingUrl} target="_blank" rel="noopener noreferrer" className="text-[#2962FF] inline-flex items-center gap-0.5 underline">
                            Source <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}

                    {editingLinkId === l.id && (
                      <form onSubmit={handleSaveLinkReview} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#2962FF]/40 space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">Epistemic Class</label>
                            <select
                              value={editCls}
                              onChange={(e) => setEditCls(e.target.value as CrossDomainLinkClass)}
                              className="w-full px-2 py-1.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                            >
                              <option value="co_occurrence">Co-occurrence only (no causal claim)</option>
                              <option value="inference">Human inference (requires &ge;15 char reason)</option>
                              <option value="documented_relationship">Documented relationship (quote + URL)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">Utility Verdict</label>
                            <select
                              value={editVerdict}
                              onChange={(e) => setEditVerdict(e.target.value as CrossDomainLinkVerdict)}
                              className="w-full px-2 py-1.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                            >
                              <option value="unreviewed">Unreviewed</option>
                              <option value="useful">Useful investigative lead</option>
                              <option value="coincidence">Coincidence only</option>
                              <option value="useless">Useless / Noise</option>
                              <option value="disproved">Disproved</option>
                            </select>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          placeholder="Analytical reasoning (&ge;15 chars required for inference)..."
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                        />
                        <textarea
                          rows={2}
                          value={editQuote}
                          onChange={(e) => setEditQuote(e.target.value)}
                          placeholder="Verbatim source quote (&ge;25 chars required for documented_relationship)..."
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="url"
                            value={editUrl}
                            onChange={(e) => setEditUrl(e.target.value)}
                            placeholder="https://... supporting URL"
                            className="px-2.5 py-1.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                          />
                          <input
                            value={editCounter}
                            onChange={(e) => setEditCounter(e.target.value)}
                            placeholder="Counter-evidence / alternative explanation..."
                            className="px-2.5 py-1.5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button type="submit" className="px-3 py-1.5 bg-[#2962FF] text-white font-semibold rounded">
                            Save Review
                          </button>
                          <button type="button" onClick={() => setEditingLinkId(null)} className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded">
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#2962FF]" />
              Log Manual Cross-Domain Finding
            </h3>
            <form onSubmit={handleAddFinding} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={fDomain}
                  onChange={(e) => setFDomain(e.target.value as CrossDomainDomain)}
                  className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                >
                  {DOMAINS.map((d) => (
                    <option key={d.id} value={d.id}>{d.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular"
                />
              </div>
              <input
                required
                value={fTitle}
                onChange={(e) => setFTitle(e.target.value)}
                placeholder="Event or record title *"
                className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={fLat}
                  onChange={(e) => setFLat(e.target.value)}
                  placeholder="Lat (optional, e.g. 35.68)"
                  className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular"
                />
                <input
                  value={fLon}
                  onChange={(e) => setFLon(e.target.value)}
                  placeholder="Lon (optional, e.g. 139.65)"
                  className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded font-mono-tabular"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={fSource}
                  onChange={(e) => setFSource(e.target.value)}
                  placeholder="Publisher / registry"
                  className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
                <input
                  type="url"
                  value={fUrl}
                  onChange={(e) => setFUrl(e.target.value)}
                  placeholder="Source URL"
                  className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                />
              </div>
              <textarea
                rows={2}
                value={fSummary}
                onChange={(e) => setFSummary(e.target.value)}
                placeholder="Factual observation summary..."
                className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
              />
              <button
                type="submit"
                className="w-full py-2 bg-[#2962FF] text-white font-semibold rounded-md hover:bg-[#1E53E5]"
              >
                Add Finding &amp; Detect Overlaps
              </button>
            </form>
          </section>

          <section className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Cross-Domain Findings ({xd.findings.length})
            </h3>
            <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
              {xd.findings.slice(0, 30).map((f) => (
                <div key={f.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      [{f.domain}] {f.title}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">{f.date}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{f.sourceName}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

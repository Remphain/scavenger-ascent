import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Store,
  Target,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  ALTERNATIVE_EXPLANATIONS,
  DIAGNOSIS_STEPS,
  FOCUS_OPTIONS,
  MEASURES_BY_FOCUS,
  MEASURES_BY_MODEL,
  METHODOLOGY_STEPS,
  MODEL_OPTIONS,
  SCORECARD_DOMAINS,
  SECTOR_OPTIONS,
  compareRetailPeriods,
  computeRetailMetrics,
  createEmptyDraft,
  evaluateActionProgress,
  formatDiagnosisMarkdown,
  loadBusinessState,
  makeId,
  recordsToCsv,
  saveBusinessState,
  type BusinessFocusKey,
  type BusinessRetailState,
  type BusinessSector,
  type BusinessSize,
  type MeasurementPeriod,
  type RetailPeriodInput,
  type RetailPeriodRecord,
} from '../lib/businessRetailEngine.ts';
import { getSelectedLibraryCountryCode, saveTextToLibrary } from '../lib/libraryStore.ts';
import { SaLocalBriefingPanel } from './SaLocalBriefingPanel.tsx';
import { InformalHustleLedger } from './InformalHustleLedger.tsx';

type RetailSubTab = 'overview' | 'hustle' | 'sa_local' | 'records' | 'diagnosis' | 'planner' | 'methodology';

export interface BusinessRetailIntelligenceTabProps {
  onRecordAuditNote?: (note: string) => void;
}

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const fmtCurrency = (v: number | null, cur: string) =>
  v === null ? '—' : `${cur} ${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtPct = (v: number | null, digits = 1) =>
  v === null ? '—' : `${v.toFixed(digits)}%`;

const fmtMult = (v: number | null) =>
  v === null ? '—' : `${v.toFixed(2)}×`;

export const BusinessRetailIntelligenceTab: React.FC<BusinessRetailIntelligenceTabProps> = ({
  onRecordAuditNote,
}) => {
  const [state, setState] = useState<BusinessRetailState>(() => loadBusinessState());
  const [subTab, setSubTab] = useState<RetailSubTab>('overview');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<[string, string]>(['', '']);
  const [copiedDiag, setCopiedDiag] = useState(false);

  useEffect(() => {
    const syncState = () => setState(loadBusinessState());
    window.addEventListener('scav-full-backup-restored', syncState);
    window.addEventListener('scav-business-updated', syncState);
    return () => {
      window.removeEventListener('scav-full-backup-restored', syncState);
      window.removeEventListener('scav-business-updated', syncState);
    };
  }, []);

  // Planner form states
  const [benchMetric, setBenchMetric] = useState('');
  const [benchValue, setBenchValue] = useState('');
  const [benchSource, setBenchSource] = useState('');
  const [benchComp, setBenchComp] = useState('');

  const [actText, setActText] = useState('');
  const [actMeasure, setActMeasure] = useState('');
  const [actBaseline, setActBaseline] = useState('');
  const [actTarget, setActTarget] = useState('');

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const commit = (updater: (prev: BusinessRetailState) => BusinessRetailState, toast?: string) => {
    setState((prev) => {
      const next = updater(prev);
      saveBusinessState(next);
      return next;
    });
    if (toast) {
      setNotice({ kind: 'ok', text: toast });
    }
  };

  const cur = state.profile.currency || 'ZAR';
  const metrics = useMemo(
    () => computeRetailMetrics(state.draft, state.profile.period),
    [state.draft, state.profile.period]
  );

  // Sorted records newest-first by periodLabel
  const sortedRecords = useMemo(
    () => [...state.records].sort((a, b) => b.periodLabel.localeCompare(a.periodLabel)),
    [state.records]
  );

  // Comparison target resolution
  const comparisonPair = useMemo(() => {
    if (sortedRecords.length < 2) return null;
    const current = sortedRecords.find((r) => r.id === compareIds[0]) || sortedRecords[0];
    const previous =
      sortedRecords.find((r) => r.id === compareIds[1] && r.id !== current.id) ||
      sortedRecords.find((r) => r.id !== current.id) ||
      null;
    if (!current || !previous) return null;
    return {
      current,
      previous,
      deltas: compareRetailPeriods(current, previous),
    };
  }, [sortedRecords, compareIds]);

  const activeStepIdx = Math.max(0, Math.min(DIAGNOSIS_STEPS.length - 1, state.diagnosis.step || 0));
  const activeStep = DIAGNOSIS_STEPS[activeStepIdx];
  const answeredStepsCount = DIAGNOSIS_STEPS.filter(
    (s) => (state.diagnosis.answers[s.key] || '').trim().length >= 3
  ).length;

  const recommendedMeasures = useMemo(
    () => [
      ...(MEASURES_BY_FOCUS[state.plan.focus] || []),
      ...(MEASURES_BY_MODEL[state.plan.model] || []),
    ],
    [state.plan.focus, state.plan.model]
  );

  const handleSaveProfile = () => {
    const cleanCur = state.profile.currency.trim().toUpperCase() || 'ZAR';
    commit(
      (prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          name: prev.profile.name.trim(),
          country: prev.profile.country.trim(),
          currency: cleanCur,
        },
      }),
      `Business profile saved (${state.profile.name || 'Unnamed'} · ${cleanCur}).`
    );
    onRecordAuditNote?.(
      `Business & Retail profile updated: ${state.profile.name || 'Unnamed'} (${state.profile.sector}, ${cleanCur}).`
    );
  };

  const handleSaveRecord = () => {
    const label = state.draft.periodLabel.trim();
    if (!label) {
      setNotice({ kind: 'err', text: 'Enter a period label (e.g. 2026-12 or W50) before saving.' });
      return;
    }
    const hasAnyValue =
      state.draft.sales !== null ||
      state.draft.transactions !== null ||
      state.draft.units !== null ||
      state.draft.visits !== null ||
      state.draft.grossProfit !== null ||
      state.draft.cogs !== null ||
      state.draft.stockValue !== null ||
      state.draft.operatingCosts !== null ||
      state.draft.shrinkage !== null;
    if (!hasAnyValue) {
      setNotice({ kind: 'warn', text: 'Enter at least one reliable figure before saving this period record.' });
      return;
    }
    if (editingRecordId) {
      commit(
        (prev) => ({
          ...prev,
          records: prev.records.map((r) =>
            r.id === editingRecordId
              ? {
                  ...prev.draft,
                  id: editingRecordId,
                  savedAt: new Date().toISOString(),
                  periodType: prev.profile.period,
                }
              : r
          ),
        }),
        `Updated saved period record "${label}".`
      );
      setEditingRecordId(null);
    } else {
      const rec: RetailPeriodRecord = {
        ...state.draft,
        periodLabel: label,
        id: makeId('rec'),
        savedAt: new Date().toISOString(),
        periodType: state.profile.period,
      };
      commit(
        (prev) => ({
          ...prev,
          records: [rec, ...prev.records],
        }),
        `Saved period record "${label}" (${cur}).`
      );
    }
    onRecordAuditNote?.(`Retail period record saved for "${label}".`);
  };

  const handleLoadRecordIntoDraft = (rec: RetailPeriodRecord) => {
    setEditingRecordId(rec.id);
    commit((prev) => ({
      ...prev,
      profile: { ...prev.profile, period: rec.periodType },
      draft: {
        periodLabel: rec.periodLabel,
        sales: rec.sales,
        transactions: rec.transactions,
        units: rec.units,
        visits: rec.visits,
        grossProfit: rec.grossProfit,
        cogs: rec.cogs,
        stockValue: rec.stockValue,
        operatingCosts: rec.operatingCosts,
        shrinkage: rec.shrinkage,
        notes: rec.notes,
      },
    }));
    setSubTab('overview');
    setNotice({ kind: 'ok', text: `Loaded "${rec.periodLabel}" into calculator for review or editing.` });
  };

  const handleDeleteRecord = (id: string) => {
    if (editingRecordId === id) setEditingRecordId(null);
    commit(
      (prev) => ({
        ...prev,
        records: prev.records.filter((r) => r.id !== id),
      }),
      'Removed period record.'
    );
  };

  const handleExportCsv = () => {
    if (sortedRecords.length === 0) {
      setNotice({ kind: 'warn', text: 'Save at least one period record before exporting CSV.' });
      return;
    }
    downloadTextFile(
      `scav-retail-records-${(state.profile.name || 'business').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      recordsToCsv(sortedRecords, cur),
      'text/csv;charset=utf-8'
    );
    setNotice({ kind: 'ok', text: `Exported ${sortedRecords.length} record(s) as CSV.` });
  };

  const handleExportJson = () => {
    downloadTextFile(
      `scav-business-retail-backup.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
    setNotice({ kind: 'ok', text: 'Exported full Business & Retail JSON backup.' });
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.records)) {
        setNotice({ kind: 'err', text: 'Invalid backup file. Choose a JSON backup exported from Business & Retail.' });
        return;
      }
      commit(() => ({
        ...loadBusinessState(),
        ...parsed,
        version: 1,
        updatedAt: new Date().toISOString(),
      }), `Imported backup with ${parsed.records.length} record(s).`);
    } catch {
      setNotice({ kind: 'err', text: 'Could not read that JSON file.' });
    }
  };

  const handleCopyDiagnosis = async () => {
    const md = formatDiagnosisMarkdown(state);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedDiag(true);
      window.setTimeout(() => setCopiedDiag(false), 2000);
      setNotice({ kind: 'ok', text: 'Diagnosis summary copied to clipboard.' });
    } catch {
      downloadTextFile('scav-business-diagnosis.md', md, 'text/markdown');
      setNotice({ kind: 'ok', text: 'Downloaded diagnosis summary as Markdown.' });
    }
  };

  const handleAddBenchmark = () => {
    if (!benchMetric.trim() || !benchValue.trim()) {
      setNotice({ kind: 'warn', text: 'Enter both a metric name and benchmark value.' });
      return;
    }
    commit(
      (prev) => ({
        ...prev,
        plan: {
          ...prev.plan,
          benchmarks: [
            {
              id: makeId('bm'),
              metric: benchMetric.trim(),
              value: benchValue.trim(),
              sourceAndDate: benchSource.trim() || 'Source not specified',
              comparability: benchComp.trim() || 'Not stated',
              createdAt: new Date().toISOString(),
            },
            ...prev.plan.benchmarks,
          ],
        },
      }),
      `Benchmark saved for "${benchMetric.trim()}".`
    );
    setBenchMetric('');
    setBenchValue('');
    setBenchSource('');
    setBenchComp('');
  };

  const handleAddAction = () => {
    const b = Number(actBaseline);
    const t = Number(actTarget);
    if (!actText.trim() || !actMeasure.trim() || actBaseline.trim() === '' || actTarget.trim() === '' || !Number.isFinite(b) || !Number.isFinite(t)) {
      setNotice({ kind: 'warn', text: 'Enter an action, the measure it should move, and numeric baseline + target.' });
      return;
    }
    commit(
      (prev) => ({
        ...prev,
        plan: {
          ...prev.plan,
          actions: [
            {
              id: makeId('act'),
              action: actText.trim(),
              measure: actMeasure.trim(),
              baseline: b,
              target: t,
              result: null,
              createdAt: new Date().toISOString(),
            },
            ...prev.plan.actions,
          ],
        },
      }),
      `Improvement action added: "${actText.trim()}".`
    );
    setActText('');
    setActMeasure('');
    setActBaseline('');
    setActTarget('');
  };

  const setDraftNumber = (key: keyof RetailPeriodInput, raw: string) => {
    const val = parseNullableNumber(raw);
    commit((prev) => ({
      ...prev,
      draft: { ...prev.draft, [key]: val },
    }));
  };

  const renderDeltaBadge = (delta: number | null, suffix = '') => {
    if (delta === null) return <span className="text-[11px] text-stone-400">—</span>;
    if (Math.abs(delta) < 0.005) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-stone-500">
          <Minus className="w-3 h-3" /> 0{suffix}
        </span>
      );
    }
    const up = delta > 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold ${
          up ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
        }`}
      >
        {up ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
        {up ? '+' : ''}
        {delta.toFixed(2)}
        {suffix}
      </span>
    );
  };

  const maxBarRevenue = Math.max(1, ...sortedRecords.map((r) => r.sales || 0));

  return (
    <div className="space-y-4 pb-8">
      {/* Header Hero */}
      <div className="p-5 rounded-xl border border-teal-200/80 dark:border-teal-900/60 bg-gradient-to-br from-teal-50 via-white to-white dark:from-teal-950/35 dark:via-[#1E222D] dark:to-[#1E222D] space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-teal-600/15 text-teal-800 dark:text-teal-300 border border-teal-500/25">
              <Store className="w-3.5 h-3.5" />
              SCAV Business &amp; Retail Intelligence
            </span>
            <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-50">
              Understand the business behind the numbers.
            </h1>
            <p className="text-xs text-stone-600 dark:text-zinc-300 max-w-3xl leading-relaxed">
              Measure internal performance, record dated period figures, compare trends, diagnose
              causes step by step, track sourced benchmarks, and evaluate before-and-after
              improvements. Every metric is calculated strictly from figures you enter—missing data
              is flagged, never invented.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={async () => {
                const md = formatDiagnosisMarkdown(state);
                const cc = getSelectedLibraryCountryCode();
                const stamp = new Date().toISOString().slice(0, 10);
                const bizName = (state.profile.name || 'Business Checkup')
                  .replace(/[^a-z0-9 _-]+/gi, '')
                  .trim();
                const ok = await saveTextToLibrary(`Business — ${bizName} (${stamp}).md`, md, cc);
                setNotice({
                  kind: 'ok',
                  text: ok
                    ? 'Business checkup saved to your Library (Other folder).'
                    : 'Today’s business checkup is already saved in your Library.',
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Save to Library
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5" />
              Backup JSON
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportJson(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Status Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Store / Business</div>
            <div className="font-bold text-stone-900 dark:text-zinc-100 truncate">
              {state.profile.name || 'Not named yet'}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Saved Periods</div>
            <div className="font-bold text-teal-700 dark:text-teal-400">{state.records.length}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Diagnosis Progress</div>
            <div className="font-bold text-blue-700 dark:text-blue-400">
              {answeredStepsCount}/{DIAGNOSIS_STEPS.length} steps
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Planner Tracked</div>
            <div className="font-bold text-indigo-700 dark:text-indigo-400">
              {state.plan.adoptedMeasures.length} measures · {state.plan.actions.length} actions
            </div>
          </div>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            notice.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : notice.kind === 'warn'
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-zinc-800 pb-2">
        {(
          [
            { key: 'overview', label: 'KPI Calculator & Profile', icon: Store },
            { key: 'hustle', label: `Informal / Side Hustles${(state.cashEntries?.length || state.debtors?.length) ? ` (${(state.cashEntries?.length || 0) + (state.debtors?.length || 0)})` : ''}`, icon: Wallet },
            { key: 'sa_local', label: 'SA Cities, Townships & Growth', icon: MapPin },
            { key: 'records', label: `Saved Records & Compare (${state.records.length})`, icon: BarChart3 },
            { key: 'diagnosis', label: `Guided Diagnosis (${answeredStepsCount}/${DIAGNOSIS_STEPS.length})`, icon: ClipboardCheck },
            { key: 'planner', label: 'Measurement Planner', icon: Target },
            { key: 'methodology', label: 'Methodology & Scorecard', icon: BookOpen },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1.2 INFORMAL & MULTI-HUSTLE LEDGER */}
      {subTab === 'hustle' && (
        <InformalHustleLedger
          currency={cur}
          hustles={state.hustles || []}
          entries={state.cashEntries || []}
          debtors={state.debtors || []}
          onUpdateHustles={(next, toast) =>
            commit((prev) => ({ ...prev, hustles: next }), toast)
          }
          onUpdateEntries={(next, toast) =>
            commit((prev) => ({ ...prev, cashEntries: next }), toast)
          }
          onUpdateDebtors={(next, toast) =>
            commit((prev) => ({ ...prev, debtors: next }), toast)
          }
          onNotify={(kind, text) => setNotice({ kind, text })}
          onRecordAuditNote={onRecordAuditNote}
        />
      )}

      {/* 1.5 SOUTH AFRICAN CITIES, TOWNSHIPS & GROWTH INTELLIGENCE */}
      {subTab === 'sa_local' && (
        <SaLocalBriefingPanel compact onRecordAuditNote={onRecordAuditNote} />
      )}

      {/* 1. OVERVIEW: PROFILE + LIVE KPI CALCULATOR */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 text-xs">
            <span className="text-teal-950 dark:text-teal-200">
              Running several informal hustles (hair, perfumes, small loans, transport, snacks)? Use the simple cash book &amp; &ldquo;Who Owes Me&rdquo; tracker.
            </span>
            <button
              type="button"
              onClick={() => setSubTab('hustle')}
              className="inline-flex items-center gap-1 font-semibold text-teal-800 dark:text-teal-300 underline shrink-0"
            >
              Open Informal / Side Hustles
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Business Profile */}
          <section className="lg:col-span-5 p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">Business Profile</h2>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Business / Store Name
                </label>
                <input
                  type="text"
                  value={state.profile.name}
                  onChange={(e) =>
                    commit((prev) => ({ ...prev, profile: { ...prev.profile, name: e.target.value } }))
                  }
                  placeholder="e.g. Store 01 — Footwear"
                  className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                    Sector
                  </label>
                  <select
                    value={state.profile.sector}
                    onChange={(e) => {
                      const nextSec = e.target.value as BusinessSector;
                      commit((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, sector: nextSec },
                        plan: {
                          ...prev.plan,
                          model: nextSec === 'public' ? 'other' : nextSec,
                        },
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                  >
                    {SECTOR_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                    Business Size
                  </label>
                  <select
                    value={state.profile.size}
                    onChange={(e) =>
                      commit((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, size: e.target.value as BusinessSize },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                  >
                    <option value="micro">Micro</option>
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                    Country / Region
                  </label>
                  <input
                    type="text"
                    value={state.profile.country}
                    onChange={(e) =>
                      commit((prev) => ({ ...prev, profile: { ...prev.profile, country: e.target.value } }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={state.profile.currency}
                    onChange={(e) =>
                      commit((prev) => ({ ...prev, profile: { ...prev.profile, currency: e.target.value } }))
                    }
                    placeholder="ZAR"
                    className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Measurement Period
                </label>
                <select
                  value={state.profile.period}
                  onChange={(e) =>
                    commit((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, period: e.target.value as MeasurementPeriod },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Profile
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('diagnosis')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 font-semibold"
                >
                  Start Guided Diagnosis
                </button>
              </div>
            </div>
          </section>

          {/* Live Period Figures Calculator */}
          <section className="lg:col-span-7 p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                {editingRecordId ? 'Editing Saved Period Record' : 'Enter Period Figures'}
              </h2>
              <div className="flex items-center gap-2">
                {editingRecordId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecordId(null);
                      commit((prev) => ({ ...prev, draft: createEmptyDraft() }));
                    }}
                    className="text-[11px] font-semibold text-stone-500 hover:text-stone-800 underline"
                  >
                    Cancel edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecordId(null);
                    commit((prev) => ({ ...prev, draft: createEmptyDraft() }), 'Cleared calculator inputs.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="w-3 h-3" /> Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Period Label
                </label>
                <input
                  type="text"
                  value={state.draft.periodLabel}
                  onChange={(e) =>
                    commit((prev) => ({ ...prev, draft: { ...prev.draft, periodLabel: e.target.value } }))
                  }
                  placeholder="2026-12"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                />
              </div>
              {(
                [
                  ['sales', `Revenue / Sales (${cur})`],
                  ['transactions', 'Transactions / Receipts'],
                  ['units', 'Units Sold'],
                  ['visits', 'Store Visits / Footfall'],
                  ['grossProfit', `Gross Profit (${cur}) — optional`],
                  ['cogs', `COGS / Cost of Sales (${cur})`],
                  ['stockValue', `Avg. Inventory (${cur})`],
                  ['operatingCosts', `Operating Costs (${cur})`],
                  ['shrinkage', `Shrinkage / Losses (${cur})`],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1 truncate">
                    {label}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={state.draft[key] ?? ''}
                    onChange={(e) => setDraftNumber(key, e.target.value)}
                    placeholder="—"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                  />
                </div>
              ))}
            </div>

            <div className="text-xs">
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                Context Notes (promotions, VAT basis, returns, holidays, stock-outs)
              </label>
              <input
                type="text"
                value={state.draft.notes}
                onChange={(e) =>
                  commit((prev) => ({ ...prev, draft: { ...prev.draft, notes: e.target.value } }))
                }
                placeholder="e.g. Excludes VAT; 3-day back-to-school promo ran in week 2."
                className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveRecord}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingRecordId ? 'Update Saved Record' : 'Save Period to Ledger'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            {/* Live Computed Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-stone-200 dark:border-zinc-800">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Avg. Basket (ATV)</div>
                <div className="text-sm font-bold text-stone-900 dark:text-zinc-50 mt-0.5">
                  {fmtCurrency(metrics.atv, cur)}
                </div>
                <div className="text-[10px] text-stone-500">Revenue ÷ transactions</div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Gross Margin</div>
                <div className="text-sm font-bold text-teal-700 dark:text-teal-400 mt-0.5">
                  {fmtPct(metrics.grossMarginPct)}
                </div>
                <div className="text-[10px] text-stone-500">
                  {metrics.effectiveGrossProfit !== null
                    ? `GP ${fmtCurrency(metrics.effectiveGrossProfit, cur)}`
                    : 'Gross profit ÷ revenue'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Conversion Rate</div>
                <div className="text-sm font-bold text-blue-700 dark:text-blue-400 mt-0.5">
                  {fmtPct(metrics.conversionPct)}
                </div>
                <div className="text-[10px] text-stone-500">Transactions ÷ visits</div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Inventory Turnover</div>
                <div className="text-sm font-bold text-indigo-700 dark:text-indigo-400 mt-0.5">
                  {fmtMult(metrics.inventoryTurnover)}
                </div>
                <div className="text-[10px] text-stone-500">
                  {metrics.daysOfStock !== null ? `~${metrics.daysOfStock.toFixed(1)} days stock` : 'COGS ÷ avg inventory'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Units / Transaction</div>
                <div className="text-sm font-bold text-stone-900 dark:text-zinc-50 mt-0.5">
                  {metrics.upt !== null ? metrics.upt.toFixed(2) : '—'}
                </div>
                <div className="text-[10px] text-stone-500">Units ÷ transactions</div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">OpEx Ratio</div>
                <div className="text-sm font-bold text-stone-900 dark:text-zinc-50 mt-0.5">
                  {fmtPct(metrics.operatingExpenseRatioPct)}
                </div>
                <div className="text-[10px] text-stone-500">Operating costs ÷ sales</div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Operating Margin</div>
                <div
                  className={`text-sm font-bold mt-0.5 ${
                    metrics.operatingMarginPct === null
                      ? 'text-stone-900 dark:text-zinc-50'
                      : metrics.operatingMarginPct >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {fmtPct(metrics.operatingMarginPct)}
                </div>
                <div className="text-[10px] text-stone-500">
                  {metrics.operatingProfit !== null
                    ? fmtCurrency(metrics.operatingProfit, cur)
                    : '(GP − OpEx) ÷ sales'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase tracking-wide text-stone-500">Shrinkage %</div>
                <div className="text-sm font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                  {fmtPct(metrics.shrinkagePct, 2)}
                </div>
                <div className="text-[10px] text-stone-500">Losses ÷ sales</div>
              </div>
            </div>

            {metrics.missingFields.length > 0 && (
              <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  <strong>Missing inputs (left blank, not estimated):</strong>{' '}
                  {metrics.missingFields.join(', ')}. Calculations are descriptive, not a performance
                  verdict—confirm VAT treatment, returns, and period consistency before comparing stores.
                </span>
              </div>
            )}
          </section>
          </div>
        </div>
      )}

      {/* 2. SAVED RECORDS, VISUAL BAR TREND & PERIOD COMPARISON */}
      {subTab === 'records' && (
        <div className="space-y-4">
          {sortedRecords.length >= 2 && comparisonPair && (
            <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                  Period-over-Period Comparison
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={comparisonPair.current.id}
                    onChange={(e) => setCompareIds([e.target.value, comparisonPair.previous.id])}
                    className="px-2.5 py-1 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950"
                  >
                    {sortedRecords.map((r) => (
                      <option key={r.id} value={r.id}>
                        Current: {r.periodLabel}
                      </option>
                    ))}
                  </select>
                  <span className="text-stone-400">vs</span>
                  <select
                    value={comparisonPair.previous.id}
                    onChange={(e) => setCompareIds([comparisonPair.current.id, e.target.value])}
                    className="px-2.5 py-1 rounded border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950"
                  >
                    {sortedRecords
                      .filter((r) => r.id !== comparisonPair.current.id)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          Baseline: {r.periodLabel}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <div className="text-[10px] text-stone-500">Sales ({cur})</div>
                  <div className="font-bold">{fmtCurrency(comparisonPair.deltas.sales.current, cur)}</div>
                  {renderDeltaBadge(comparisonPair.deltas.sales.pctChange, '%')}
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <div className="text-[10px] text-stone-500">Gross Margin</div>
                  <div className="font-bold">{fmtPct(comparisonPair.deltas.grossMarginPct.current)}</div>
                  {renderDeltaBadge(comparisonPair.deltas.grossMarginPct.delta, ' pp')}
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <div className="text-[10px] text-stone-500">ATV</div>
                  <div className="font-bold">{fmtCurrency(comparisonPair.deltas.atv.current, cur)}</div>
                  {renderDeltaBadge(comparisonPair.deltas.atv.delta)}
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <div className="text-[10px] text-stone-500">Conversion</div>
                  <div className="font-bold">{fmtPct(comparisonPair.deltas.conversionPct.current)}</div>
                  {renderDeltaBadge(comparisonPair.deltas.conversionPct.delta, ' pp')}
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <div className="text-[10px] text-stone-500">Inv. Turnover</div>
                  <div className="font-bold">{fmtMult(comparisonPair.deltas.inventoryTurnover.current)}</div>
                  {renderDeltaBadge(comparisonPair.deltas.inventoryTurnover.delta, '×')}
                </div>
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
                  <div className="text-[10px] text-stone-500">Op. Margin</div>
                  <div className="font-bold">{fmtPct(comparisonPair.deltas.operatingMarginPct.current)}</div>
                  {renderDeltaBadge(comparisonPair.deltas.operatingMarginPct.delta, ' pp')}
                </div>
              </div>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                Before attributing any shift to a single cause, check seasonality, promotions, price
                changes, stock-outs, and whether both periods use the same VAT/returns definition.
              </p>
            </section>
          )}

          <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                Saved Period Ledger ({sortedRecords.length})
              </h2>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            {sortedRecords.length === 0 ? (
              <div className="p-6 text-center rounded-lg border border-dashed border-stone-300 dark:border-zinc-700 text-xs text-stone-500">
                No saved period records yet. Enter your figures in <strong>KPI Calculator &amp; Profile</strong> and click <strong>Save Period to Ledger</strong> to track trends and compare periods.
              </div>
            ) : (
              <>
                {/* Visual Revenue Bar Trend */}
                <div className="space-y-1.5 pb-2 border-b border-stone-200 dark:border-zinc-800">
                  <div className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                    Revenue Trend ({cur})
                  </div>
                  {sortedRecords
                    .slice()
                    .reverse()
                    .map((r) => {
                      const pct = r.sales ? Math.max(3, Math.round((r.sales / maxBarRevenue) * 100)) : 0;
                      return (
                        <div key={`bar-${r.id}`} className="flex items-center gap-2 text-[11px]">
                          <span className="w-20 font-mono text-stone-600 dark:text-zinc-400 shrink-0">
                            {r.periodLabel}
                          </span>
                          <div className="flex-1 h-3 rounded bg-stone-100 dark:bg-zinc-800 overflow-hidden">
                            <div
                              className="h-full bg-teal-600 rounded"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-28 text-right font-mono text-stone-800 dark:text-zinc-200 shrink-0">
                            {fmtCurrency(r.sales, cur)}
                          </span>
                        </div>
                      );
                    })}
                </div>

                {/* Full Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 dark:border-zinc-800 text-[10px] uppercase tracking-wide text-stone-500">
                        <th className="py-2 pr-3">Period</th>
                        <th className="py-2 pr-3 text-right">Sales</th>
                        <th className="py-2 pr-3 text-right">ATV</th>
                        <th className="py-2 pr-3 text-right">Gross %</th>
                        <th className="py-2 pr-3 text-right">Conv %</th>
                        <th className="py-2 pr-3 text-right">Turnover</th>
                        <th className="py-2 pr-3 text-right">Op. %</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/70">
                      {sortedRecords.map((r) => {
                        const m = computeRetailMetrics(r, r.periodType);
                        return (
                          <tr key={r.id} className="hover:bg-stone-50 dark:hover:bg-zinc-900/40">
                            <td className="py-2.5 pr-3">
                              <div className="font-mono font-bold text-stone-900 dark:text-zinc-100">
                                {r.periodLabel}
                              </div>
                              <div className="text-[10px] text-stone-500">
                                {r.periodType}
                                {r.notes ? ` · ${r.notes}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono">{fmtCurrency(r.sales, cur)}</td>
                            <td className="py-2.5 pr-3 text-right font-mono">{fmtCurrency(m.atv, cur)}</td>
                            <td className="py-2.5 pr-3 text-right font-mono text-teal-700 dark:text-teal-400">
                              {fmtPct(m.grossMarginPct)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono">{fmtPct(m.conversionPct)}</td>
                            <td className="py-2.5 pr-3 text-right font-mono">{fmtMult(m.inventoryTurnover)}</td>
                            <td className="py-2.5 pr-3 text-right font-mono">{fmtPct(m.operatingMarginPct)}</td>
                            <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => handleLoadRecordIntoDraft(r)}
                                className="px-2 py-1 rounded border border-stone-300 dark:border-zinc-700 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(r.id)}
                                title="Delete record"
                                className="p-1 rounded border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* 3. GUIDED 8-STEP BUSINESS DIAGNOSIS */}
      {subTab === 'diagnosis' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            {DIAGNOSIS_STEPS.map((st, idx) => {
              const done = (state.diagnosis.answers[st.key] || '').trim().length >= 3;
              const isCur = idx === activeStepIdx;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() =>
                    commit((prev) => ({
                      ...prev,
                      diagnosis: { ...prev.diagnosis, step: idx },
                    }))
                  }
                  className={`w-full p-3 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                    isCur
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-950 dark:text-teal-100 font-bold'
                      : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#1E222D] text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <span>
                    {idx + 1}. {st.title}
                  </span>
                  {done && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>

          <section className="lg:col-span-8 p-5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                  Adaptive Business Diagnosis · Step {activeStepIdx + 1} of {DIAGNOSIS_STEPS.length}
                </span>
                <button
                  type="button"
                  onClick={handleCopyDiagnosis}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-300 dark:border-zinc-700 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800"
                >
                  {copiedDiag ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedDiag ? 'Copied' : 'Copy Full Brief'}
                </button>
              </div>
              <h2 className="text-base font-bold text-stone-900 dark:text-zinc-50">{activeStep.title}</h2>
              <p className="text-xs text-stone-600 dark:text-zinc-300">{activeStep.prompt}</p>
              <div className="w-full h-1.5 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden mt-1">
                <div
                  className="h-full bg-teal-600 transition-all duration-300"
                  style={{ width: `${((activeStepIdx + 1) / DIAGNOSIS_STEPS.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs text-stone-600 dark:text-zinc-300">
              <strong className="text-stone-800 dark:text-zinc-100">Hint:</strong> {activeStep.example}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                Your answer (auto-saved locally)
              </label>
              <textarea
                rows={4}
                value={state.diagnosis.answers[activeStep.key] || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  commit((prev) => ({
                    ...prev,
                    diagnosis: {
                      ...prev.diagnosis,
                      answers: { ...prev.diagnosis.answers, [activeStep.key]: val },
                      updatedAt: new Date().toISOString(),
                    },
                  }));
                }}
                placeholder="Write what you know. If you do not know yet, write “Not known yet” and state what record is missing."
                className="w-full p-3 rounded-lg text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={activeStepIdx === 0}
                onClick={() =>
                  commit((prev) => ({
                    ...prev,
                    diagnosis: { ...prev.diagnosis, step: Math.max(0, activeStepIdx - 1) },
                  }))
                }
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 text-xs font-semibold disabled:opacity-40"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = (state.diagnosis.answers[activeStep.key] || '').trim();
                  if (val.length < 3) {
                    setNotice({
                      kind: 'warn',
                      text: 'Add a short response, or write “Not known yet” and note what evidence is missing.',
                    });
                    return;
                  }
                  const isLast = activeStepIdx >= DIAGNOSIS_STEPS.length - 1;
                  commit(
                    (prev) => ({
                      ...prev,
                      diagnosis: {
                        ...prev.diagnosis,
                        step: isLast ? activeStepIdx : activeStepIdx + 1,
                        completed: isLast ? true : prev.diagnosis.completed,
                        updatedAt: new Date().toISOString(),
                      },
                    }),
                    isLast
                      ? 'Business diagnosis completed. Review all 8 sections below before acting.'
                      : `Saved Step ${activeStepIdx + 1}.`
                  );
                }}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
              >
                {activeStepIdx === DIAGNOSIS_STEPS.length - 1 ? 'Complete Diagnosis' : 'Save & Continue'}
              </button>
            </div>

            <div className="p-3 rounded-lg bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-800/50 text-[11px] text-blue-900 dark:text-blue-200">
              <strong>Learning note:</strong> A diagnosis separates the question, evidence, possible
              causes and test. It does not assume that the first explanation is correct.
            </div>
          </section>
        </div>
      )}

      {/* 4. BUSINESS MEASUREMENT PLANNER */}
      {subTab === 'planner' && (
        <div className="space-y-4">
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              Decide what this business needs to measure
            </h2>
            <p className="text-xs text-stone-600 dark:text-zinc-300">
              Measures are chosen from the question and business model, not applied identically to
              everyone. Benchmarks must come from a source you record; SCAV does not invent them.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Business Model
                </label>
                <select
                  value={state.plan.model}
                  onChange={(e) =>
                    commit((prev) => ({
                      ...prev,
                      plan: { ...prev.plan, model: e.target.value as BusinessRetailState['plan']['model'] },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                >
                  {MODEL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                  Main Diagnostic Question
                </label>
                <select
                  value={state.plan.focus}
                  onChange={(e) =>
                    commit((prev) => ({
                      ...prev,
                      plan: { ...prev.plan, focus: e.target.value as BusinessFocusKey },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
                >
                  {FOCUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Recommended Measures */}
            <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                  Recommended Measures ({recommendedMeasures.length})
                </h2>
                <span className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                  {state.plan.adoptedMeasures.length} adopted
                </span>
              </div>
              <div className="space-y-2">
                {recommendedMeasures.map((m) => {
                  const adopted = state.plan.adoptedMeasures.includes(m.name);
                  return (
                    <label
                      key={m.name}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        adopted
                          ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-300 dark:border-teal-800'
                          : 'border-stone-200 dark:border-zinc-800 hover:bg-stone-50 dark:hover:bg-zinc-900/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={adopted}
                        onChange={() =>
                          commit((prev) => ({
                            ...prev,
                            plan: {
                              ...prev.plan,
                              adoptedMeasures: adopted
                                ? prev.plan.adoptedMeasures.filter((x) => x !== m.name)
                                : [...prev.plan.adoptedMeasures, m.name],
                            },
                          }))
                        }
                        className="mt-0.5 accent-teal-600"
                      />
                      <div>
                        <div className="font-bold text-stone-900 dark:text-zinc-100">{m.name}</div>
                        <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                          Why: {m.why}. Data needed: {m.dataNeeded}.
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>

            {/* Alternative Explanations to Rule Out */}
            <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-2.5">
              <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                Alternative Explanations to Rule Out
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                Check each alternative explanation once verified and note how it was ruled out or confirmed.
              </p>
              <div className="space-y-2">
                {(ALTERNATIVE_EXPLANATIONS[state.plan.focus] || []).map((alt) => {
                  const key = `${state.plan.focus}::${alt}`;
                  const check = state.plan.altChecks[key] || { checked: false, note: '' };
                  return (
                    <div
                      key={key}
                      className="p-2.5 rounded-lg border border-stone-200 dark:border-zinc-800 space-y-1.5 text-xs"
                    >
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={check.checked}
                          onChange={() =>
                            commit((prev) => ({
                              ...prev,
                              plan: {
                                ...prev.plan,
                                altChecks: {
                                  ...prev.plan.altChecks,
                                  [key]: { ...check, checked: !check.checked },
                                },
                              },
                            }))
                          }
                          className="mt-0.5 accent-teal-600"
                        />
                        <span className={check.checked ? 'line-through text-stone-500' : 'text-stone-800 dark:text-zinc-200'}>
                          {alt}
                        </span>
                      </label>
                      <input
                        type="text"
                        value={check.note}
                        onChange={(e) =>
                          commit((prev) => ({
                            ...prev,
                            plan: {
                              ...prev.plan,
                              altChecks: {
                                ...prev.plan.altChecks,
                                [key]: { ...check, note: e.target.value },
                              },
                            },
                          }))
                        }
                        placeholder="How checked / evidence note..."
                        className="w-full px-2.5 py-1 text-[11px] rounded bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800"
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Benchmarks You Have Sourced */}
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              Benchmarks You Have Sourced ({state.plan.benchmarks.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              <input
                type="text"
                value={benchMetric}
                onChange={(e) => setBenchMetric(e.target.value)}
                placeholder="Metric (e.g. Gross margin %)"
                className="px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="text"
                value={benchValue}
                onChange={(e) => setBenchValue(e.target.value)}
                placeholder="Value (e.g. 32%)"
                className="px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="text"
                value={benchSource}
                onChange={(e) => setBenchSource(e.target.value)}
                placeholder="Source & date (who published, year)"
                className="px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="text"
                value={benchComp}
                onChange={(e) => setBenchComp(e.target.value)}
                placeholder="Comparability (size, region)"
                className="px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
            </div>
            <button
              type="button"
              onClick={handleAddBenchmark}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Benchmark
            </button>
            {state.plan.benchmarks.length > 0 && (
              <div className="divide-y divide-stone-100 dark:divide-zinc-800">
                {state.plan.benchmarks.map((b) => (
                  <div key={b.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-stone-900 dark:text-zinc-100">{b.metric}:</span>{' '}
                      <span className="font-mono text-teal-700 dark:text-teal-400">{b.value}</span>
                      <div className="text-[11px] text-stone-500">
                        {b.sourceAndDate} · Comparability: {b.comparability}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        commit((prev) => ({
                          ...prev,
                          plan: {
                            ...prev.plan,
                            benchmarks: prev.plan.benchmarks.filter((x) => x.id !== b.id),
                          },
                        }))
                      }
                      className="text-xs text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Improvement Actions & Evaluation */}
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              Improvement Actions &amp; Before/After Evaluation ({state.plan.actions.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
              <input
                type="text"
                value={actText}
                onChange={(e) => setActText(e.target.value)}
                placeholder="Action (e.g. Reduce markdowns on core range)"
                className="sm:col-span-4 px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="text"
                value={actMeasure}
                onChange={(e) => setActMeasure(e.target.value)}
                placeholder="Measure to move (e.g. Gross margin %)"
                className="sm:col-span-4 px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="number"
                step="any"
                value={actBaseline}
                onChange={(e) => setActBaseline(e.target.value)}
                placeholder="Baseline"
                className="sm:col-span-2 px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
              <input
                type="number"
                step="any"
                value={actTarget}
                onChange={(e) => setActTarget(e.target.value)}
                placeholder="Target"
                className="sm:col-span-2 px-2.5 py-2 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700"
              />
            </div>
            <button
              type="button"
              onClick={handleAddAction}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Action
            </button>

            {state.plan.actions.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {state.plan.actions.map((a) => {
                  const evalRes = evaluateActionProgress(a);
                  return (
                    <div
                      key={a.id}
                      className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-950/40 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-stone-900 dark:text-zinc-100">{a.action}</div>
                          <div className="text-[11px] text-stone-500">
                            {a.measure}: baseline <span className="font-mono">{a.baseline}</span> → target{' '}
                            <span className="font-mono">{a.target}</span> ({cur} where monetary)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            commit((prev) => ({
                              ...prev,
                              plan: {
                                ...prev.plan,
                                actions: prev.plan.actions.filter((x) => x.id !== a.id),
                              },
                            }))
                          }
                          className="text-xs text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[11px] font-semibold text-stone-600 dark:text-zinc-400">
                          Result after review period:
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={a.result ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const num = raw.trim() === '' ? null : Number(raw);
                            commit((prev) => ({
                              ...prev,
                              plan: {
                                ...prev.plan,
                                actions: prev.plan.actions.map((x) =>
                                  x.id === a.id
                                    ? {
                                        ...x,
                                        result: num !== null && Number.isFinite(num) ? num : null,
                                        updatedAt: new Date().toISOString(),
                                      }
                                    : x
                                ),
                              },
                            }));
                          }}
                          placeholder="Enter measured result"
                          className="w-40 px-2.5 py-1 rounded bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700"
                        />
                      </div>
                      {evalRes && (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-950 dark:text-amber-200">
                          <strong>
                            Change from baseline: {evalRes.change >= 0 ? '+' : ''}
                            {evalRes.change.toFixed(2)}
                            {evalRes.pctFromBaseline !== null
                              ? ` (${evalRes.pctFromBaseline >= 0 ? '+' : ''}${evalRes.pctFromBaseline.toFixed(1)}%)`
                              : ''}
                            {evalRes.pctToTarget !== null
                              ? ` · ${evalRes.pctToTarget.toFixed(0)}% of the way to target.`
                              : ''}
                          </strong>{' '}
                          This is a before-and-after comparison. Without a control group or matched
                          period, it does not prove the action caused the change—check seasonality,
                          promotions, and price changes.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 5. METHODOLOGY & SCORECARD */}
      {subTab === 'methodology' && (
        <div className="space-y-4">
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                10-Step Measurement Methodology
              </h2>
              <span className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                {state.methodologyChecked.length}/{METHODOLOGY_STEPS.length} checked
              </span>
            </div>
            <div className="space-y-1.5">
              {METHODOLOGY_STEPS.map((step, idx) => {
                const checked = state.methodologyChecked.includes(idx);
                return (
                  <label
                    key={idx}
                    className={`flex items-start gap-2.5 p-2 rounded-lg text-xs cursor-pointer ${
                      checked
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200 line-through decoration-emerald-500/60'
                        : 'hover:bg-stone-50 dark:hover:bg-zinc-900/40 text-stone-700 dark:text-zinc-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        commit((prev) => ({
                          ...prev,
                          methodologyChecked: checked
                            ? prev.methodologyChecked.filter((i) => i !== idx)
                            : [...prev.methodologyChecked, idx],
                        }))
                      }
                      className="mt-0.5 accent-emerald-600"
                    />
                    <span>
                      <strong>{idx + 1}.</strong> {step}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="p-4 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              What Else Should Be Measured? (Balanced Retail Scorecard)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {SCORECARD_DOMAINS.map((d) => (
                <div
                  key={d.domain}
                  className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs space-y-1"
                >
                  <div className="font-bold text-stone-900 dark:text-zinc-100">{d.domain}</div>
                  <p className="text-[11px] text-stone-600 dark:text-zinc-400">{d.measures}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-zinc-400">
              Choose a small, relevant scorecard based on your business model, goals, available data,
              and decision being made—never reward measurement for its own sake.
            </p>
          </section>
        </div>
      )}
    </div>
  );
};

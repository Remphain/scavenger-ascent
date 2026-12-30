import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clipboard,
  Download,
  FileJson,
  Search,
  Settings,
  AlertTriangle,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import { SCAV8_EVIDENCE_SCHEMA, computeGrade } from '../lib/scav.ts';

interface AuditSchemaTabProps {
  activeCase: InvestigationCase;
  onOpenSettings?: () => void;
}

type AuditCategory = 'all' | 'rejected' | 'vault' | 'ingest' | 'review';

function classifyAuditEntry(text: string): Exclude<AuditCategory, 'all'> {
  const s = text.toLowerCase();
  if (s.includes('reject') || s.includes('block') || s.includes('fail') || s.includes('error')) {
    return 'rejected';
  }
  if (s.includes('[memory vault]') || s.includes('re-scan') || s.includes('proposal') || s.includes('lesson')) {
    return 'vault';
  }
  if (s.includes('ingest') || s.includes('extract') || s.includes('search') || s.includes('import') || s.includes('fetch')) {
    return 'ingest';
  }
  return 'review';
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AuditSchemaTab: React.FC<AuditSchemaTabProps> = ({
  activeCase,
  onOpenSettings,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AuditCategory>('all');
  const [showRawSchema, setShowRawSchema] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeCase.audit.filter((entry) => {
      if (category !== 'all' && classifyAuditEntry(entry.s) !== category) return false;
      if (q && !entry.s.toLowerCase().includes(q) && !entry.at.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeCase.audit, search, category]);

  const categoryCounts = useMemo(() => {
    const counts: Record<AuditCategory, number> = {
      all: activeCase.audit.length,
      rejected: 0,
      vault: 0,
      ingest: 0,
      review: 0,
    };
    for (const entry of activeCase.audit) {
      counts[classifyAuditEntry(entry.s)]++;
    }
    return counts;
  }, [activeCase.audit]);

  // Live deterministic case-schema compliance diagnostics
  const compliance = useMemo(() => {
    const edges = activeCase.edges || [];
    const entities = activeCase.entities || [];
    const entityIds = new Set(entities.map((e) => e.id));
    const allowedRels = new Set<string>(SCAV8_EVIDENCE_SCHEMA.allowed_relationship_types);

    let edgesWithQuotes = 0;
    let orphanEndpoints = 0;
    let invalidRels = 0;
    let unreviewedContra = 0;
    const gradeHistogram: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };

    for (const edge of edges) {
      if (edge.src?.some((s) => (s.quote || '').trim().length >= 25)) edgesWithQuotes++;
      if (!entityIds.has(edge.from) || !entityIds.has(edge.to)) orphanEndpoints++;
      if (!allowedRels.has(edge.rel)) invalidRels++;
      for (const c of edge.contra || []) {
        if (!c.status || c.status === 'unreviewed') unreviewedContra++;
      }
      const g = computeGrade(edge);
      gradeHistogram[g] = (gradeHistogram[g] || 0) + 1;
    }

    const totalIssues = orphanEndpoints + invalidRels + unreviewedContra;
    return {
      docsCount: activeCase.docs.length,
      entitiesCount: entities.length,
      edgesCount: edges.length,
      edgesWithQuotes,
      orphanEndpoints,
      invalidRels,
      unreviewedContra,
      gradeHistogram,
      totalIssues,
    };
  }, [activeCase]);

  const schemaJson = useMemo(() => JSON.stringify(SCAV8_EVIDENCE_SCHEMA, null, 2), []);

  const flashNotice = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 3500);
  };

  const handleExportAuditJson = () => {
    const slug = (activeCase.title || 'investigation').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    downloadFile(
      `${slug}-audit-log.json`,
      JSON.stringify(
        {
          caseId: activeCase.id,
          caseTitle: activeCase.title,
          exportedAt: new Date().toISOString(),
          totalEntries: filteredAudit.length,
          filter: { category, search },
          entries: filteredAudit,
        },
        null,
        2
      ),
      'application/json'
    );
    flashNotice(`Exported ${filteredAudit.length} audit entry/entries as JSON.`);
  };

  const handleExportAuditCsv = () => {
    const escCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
      'timestamp,category,entry',
      ...filteredAudit.map(
        (e) => `${escCsv(e.at)},${escCsv(classifyAuditEntry(e.s))},${escCsv(e.s)}`
      ),
    ];
    const slug = (activeCase.title || 'investigation').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    downloadFile(`${slug}-audit-log.csv`, rows.join('\n'), 'text/csv;charset=utf-8');
    flashNotice(`Exported ${filteredAudit.length} audit entry/entries as CSV.`);
  };

  const handleDownloadSchema = () => {
    downloadFile('scav8-evidence-schema.json', schemaJson, 'application/json');
    flashNotice('Downloaded SCAV 8 evidence schema JSON.');
  };

  const handleCopySchema = async () => {
    try {
      await navigator.clipboard.writeText(schemaJson);
      setCopiedSchema(true);
      flashNotice('Copied schema JSON to clipboard.');
      setTimeout(() => setCopiedSchema(false), 2000);
    } catch {
      flashNotice('Clipboard unavailable — use Download Schema JSON instead.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Searchable & Exportable Audit Trail */}
      <section className="lg:col-span-7 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
              Chronological Audit Log
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Every decision, ingestion run, rejected candidate, and edit is logged here where you can search, filter, and export it.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-stone-500 dark:text-zinc-400 shrink-0">
            {filteredAudit.length} / {activeCase.audit.length} entries
          </span>
        </div>

        {/* Search & Export Toolbar */}
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter log entries or dates..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-900 dark:text-zinc-100"
            />
          </div>
          <button
            type="button"
            disabled={filteredAudit.length === 0}
            onClick={handleExportAuditJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            disabled={filteredAudit.length === 0}
            onClick={handleExportAuditCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All'],
              ['ingest', 'Ingest & Search'],
              ['vault', 'Memory & Loop'],
              ['rejected', 'Rejected / Blocked'],
              ['review', 'Review & Edits'],
            ] as Array<[AuditCategory, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                category === id
                  ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800'
              }`}
            >
              {label} ({categoryCounts[id]})
            </button>
          ))}
        </div>

        {exportNotice && (
          <div className="px-3 py-2 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200">
            {exportNotice}
          </div>
        )}

        <div className="max-h-[540px] overflow-y-auto divide-y divide-stone-200 dark:divide-zinc-800 border-t border-stone-200 dark:border-zinc-800">
          {filteredAudit.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400 py-6">
              {activeCase.audit.length === 0
                ? 'No audit entries recorded yet.'
                : 'No audit entries match your current filter.'}
            </p>
          ) : (
            filteredAudit.map((entry, idx) => {
              const cat = classifyAuditEntry(entry.s);
              return (
                <div key={`${entry.at}-${idx}`} className="py-2.5 space-y-1 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-stone-800 dark:text-zinc-200 break-words min-w-0">
                      {entry.s}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase shrink-0 px-1.5 py-0.5 rounded border ${
                        cat === 'rejected'
                          ? 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/20'
                          : cat === 'vault'
                            ? 'border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/20'
                            : 'border-stone-200 dark:border-zinc-700 text-stone-500 dark:text-zinc-400'
                      }`}
                    >
                      {cat}
                    </span>
                  </div>
                  <div className="font-mono-tabular text-[11px] text-stone-400 dark:text-zinc-500">
                    {new Date(entry.at).toLocaleString()}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right: Schema Compliance Check, Rules & Interactive Schema Inspector */}
      <section className="lg:col-span-5 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
        {/* Live Case Schema Check */}
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
              {compliance.totalIssues === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
              Active Case Schema Check
            </h3>
            <span className="font-mono text-[10px] text-stone-500 dark:text-zinc-400">
              v{SCAV8_EVIDENCE_SCHEMA.schema_version}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono-tabular text-[11px]">
            <div className="p-2 rounded border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950">
              <div className="text-stone-500 dark:text-zinc-400">Sources</div>
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                {compliance.docsCount}
              </div>
            </div>
            <div className="p-2 rounded border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950">
              <div className="text-stone-500 dark:text-zinc-400">Entities</div>
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                {compliance.entitiesCount}
              </div>
            </div>
            <div className="p-2 rounded border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950">
              <div className="text-stone-500 dark:text-zinc-400">Edges</div>
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                {compliance.edgesCount}
              </div>
            </div>
          </div>

          <div className="space-y-1 text-[11px] text-stone-600 dark:text-zinc-300 border-t border-stone-200 dark:border-zinc-800 pt-2">
            <div className="flex justify-between">
              <span>Edges with verbatim quote (≥25 chars)</span>
              <span className="font-mono-tabular font-semibold">
                {compliance.edgesWithQuotes}/{compliance.edgesCount}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Unreviewed counter-evidence items</span>
              <span className={`font-mono-tabular font-semibold ${compliance.unreviewedContra > 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>
                {compliance.unreviewedContra}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Orphan entity endpoints</span>
              <span className={`font-mono-tabular font-semibold ${compliance.orphanEndpoints > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>
                {compliance.orphanEndpoints}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Relations outside closed vocabulary</span>
              <span className={`font-mono-tabular font-semibold ${compliance.invalidRels > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>
                {compliance.invalidRels}
              </span>
            </div>
          </div>

          {compliance.edgesCount > 0 && (
            <div className="pt-1">
              <div className="text-[10px] font-mono text-stone-500 dark:text-zinc-400 mb-1">
                Grade distribution (1–7 mechanical scale)
              </div>
              <div className="grid grid-cols-7 gap-1 font-mono-tabular text-[10px] text-center">
                {[1, 2, 3, 4, 5, 6, 7].map((g) => (
                  <div
                    key={g}
                    className="py-1 rounded border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950"
                  >
                    <div className="text-stone-400">G{g}</div>
                    <div className="font-semibold text-stone-800 dark:text-zinc-100">
                      {compliance.gradeHistogram[g] || 0}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Review Rules */}
        <div className="space-y-2 text-xs border-t border-stone-200 dark:border-zinc-800 pt-4">
          <div className="font-semibold text-stone-800 dark:text-zinc-200">
            Review Rules Enforced
          </div>
          <ol className="list-decimal pl-4 space-y-1 text-stone-600 dark:text-zinc-300 leading-relaxed">
            {SCAV8_EVIDENCE_SCHEMA.review_rules.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ol>
        </div>

        {/* Closed Vocabulary & Grade Formula */}
        <div className="space-y-2 border-t border-stone-200 dark:border-zinc-800 pt-4 text-xs">
          <div className="font-semibold text-stone-800 dark:text-zinc-200">
            Allowed Relationship Types ({SCAV8_EVIDENCE_SCHEMA.allowed_relationship_types.length})
          </div>
          <div className="flex flex-wrap gap-1 font-mono text-[10px]">
            {SCAV8_EVIDENCE_SCHEMA.allowed_relationship_types.map((rel) => (
              <span
                key={rel}
                className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300"
              >
                {rel}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-stone-500 dark:text-zinc-400 leading-relaxed pt-1">
            {SCAV8_EVIDENCE_SCHEMA.evidence_grade.warning}
          </p>
        </div>

        {/* Interactive Schema JSON */}
        <div className="space-y-2 border-t border-stone-200 dark:border-zinc-800 pt-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRawSchema((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 font-medium text-stone-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800"
            >
              <FileJson className="w-3.5 h-3.5" />
              {showRawSchema ? 'Hide Schema JSON' : 'Inspect Schema JSON'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopySchema()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 font-medium text-stone-800 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800"
            >
              {copiedSchema ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Clipboard className="w-3.5 h-3.5" />}
              Copy
            </button>
            <button
              type="button"
              onClick={handleDownloadSchema}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
          </div>
          {showRawSchema && (
            <pre className="max-h-72 overflow-auto p-3 rounded-md bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 font-mono text-[10px] text-stone-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
              {schemaJson}
            </pre>
          )}
        </div>

        {/* Settings pointer */}
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 space-y-2 text-xs">
          <p className="font-medium text-stone-900 dark:text-zinc-100">
            Full workspace backups, import &amp; APK download live in Settings &amp; More.
          </p>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-zinc-700 font-medium text-stone-800 dark:text-zinc-200 hover:border-[#2962FF]"
            >
              <Settings className="w-3.5 h-3.5" />
              Open Settings &amp; More
            </button>
          )}
        </div>
      </section>
    </div>
  );
};

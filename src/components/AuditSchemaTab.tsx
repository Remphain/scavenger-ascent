import React, { useRef } from 'react';
import { Download, FileCode2, Upload } from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import { SCAV8_EVIDENCE_SCHEMA } from '../lib/scav.ts';
import { downloadApkLauncherHtml } from '../lib/apkHtmlExport.ts';

interface AuditSchemaTabProps {
  activeCase: InvestigationCase;
  allCases: InvestigationCase[];
  onImportBackup: (jsonData: any) => void;
}

export const AuditSchemaTab: React.FC<AuditSchemaTabProps> = ({
  activeCase,
  allCases,
  onImportBackup,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportWorkspace = () => {
    const payload = {
      schema: 'scav8.unified-investigation',
      schema_version: '1.1.0',
      application: 'SCAV Ledger — Investigative Intelligence Workbench',
      exportedAt: new Date().toISOString(),
      activeCaseId: activeCase.id,
      cases: allCases,
      evidence_schema: SCAV8_EVIDENCE_SCHEMA,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'SCAV8_unified_investigation.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleExportSchema = () => {
    const blob = new Blob([JSON.stringify(SCAV8_EVIDENCE_SCHEMA, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Scav8_evidence_investigation.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      onImportBackup(parsed);
    } catch {
      // Ignore invalid JSON silently or handle in parent
    }
    e.target.value = '';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Audit Trail */}
      <section className="lg:col-span-6 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
              Chronological Audit Log
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Records every ingestion run, rejected extraction candidate, adjudication, and edit.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-stone-500 dark:text-zinc-400">
            {activeCase.audit.length} entries
          </span>
        </div>

        <div className="max-h-[520px] overflow-y-auto divide-y divide-stone-200 dark:divide-zinc-800">
          {activeCase.audit.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400 py-4">
              No audit entries recorded yet.
            </p>
          ) : (
            activeCase.audit.map((entry, idx) => (
              <div key={idx} className="py-2.5 space-y-0.5 text-xs">
                <div className="text-stone-800 dark:text-zinc-200">{entry.s}</div>
                <div className="font-mono-tabular text-stone-400 dark:text-zinc-500">
                  {new Date(entry.at).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Right: Schema & Backup Controls */}
      <section className="lg:col-span-6 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
            SCAV 8 Evidence Schema & Portability
          </h2>
          <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1">
            Compatible with SCAV 8.1 JSON backups. Export all cases or import an existing SCAV JSON dossier.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleExportWorkspace}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full Workspace JSON
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import SCAV JSON
          </button>
          <button
            onClick={handleExportSchema}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            Download Schema Template
          </button>
          <button
            onClick={downloadApkLauncherHtml}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Download Standalone index.html (ASCENT + PANOPTIC APK)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="space-y-2 border-t border-stone-200 dark:border-zinc-800 pt-4 text-xs">
          <div className="font-semibold text-stone-800 dark:text-zinc-200">
            Verification Rules Enforced
          </div>
          <ol className="list-decimal pl-4 space-y-1 text-stone-600 dark:text-zinc-300">
            {SCAV8_EVIDENCE_SCHEMA.review_rules.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ol>
        </div>

        <div className="space-y-2 border-t border-stone-200 dark:border-zinc-800 pt-4">
          <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
            7-Level Evidence Classification
          </div>
          <div className="divide-y divide-stone-100 dark:divide-zinc-800 text-xs">
            {SCAV8_EVIDENCE_SCHEMA.evidence_levels.map((lvl) => (
              <div key={lvl.level} className="py-1.5 flex gap-2">
                <span className="font-mono-tabular font-semibold text-blue-700 dark:text-blue-400 shrink-0">
                  L{lvl.level}
                </span>
                <div>
                  <span className="font-medium text-stone-900 dark:text-zinc-100">
                    {lvl.label}:{' '}
                  </span>
                  <span className="text-stone-600 dark:text-zinc-400">{lvl.description}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

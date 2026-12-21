import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  Lock,
  Pause,
  Play,
  Upload,
  X,
} from 'lucide-react';
import type { SourceDoc } from '../types/investigation.ts';
import { processFolderOrFiles, type FolderImportSummary } from '../lib/folderImporter.ts';

interface FolderImportPanelProps {
  existingDocs: SourceDoc[];
  onImportDocs: (docs: SourceDoc[], summaryNote: string) => void;
}

export const FolderImportPanel: React.FC<FolderImportPanelProps> = ({
  existingDocs,
  onImportDocs,
}) => {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const pauseRef = useRef(false);
  const cancelRef = useRef(false);

  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState<{ cur: number; total: number; label: string } | null>(null);
  const [summary, setSummary] = useState<FolderImportSummary | null>(null);
  const [pending7zFiles, setPending7zFiles] = useState<File[] | null>(null);
  const [ephemeralPassword, setEphemeralPassword] = useState('');

  const runBatch = async (files: File[], password?: string) => {
    if (!files.length) return;
    setBusy(true);
    setPaused(false);
    pauseRef.current = false;
    cancelRef.current = false;
    setSummary(null);
    try {
      const res = await processFolderOrFiles(files, existingDocs, {
        archivePassword: password,
        onProgress: (cur, total, label) => setProgress({ cur, total, label }),
        shouldPause: () => pauseRef.current,
        shouldCancel: () => cancelRef.current,
      });
      setSummary(res);
      if (res.docs.length > 0) {
        onImportDocs(
          res.docs,
          `Folder import: ${res.imported} imported, ${res.duplicates} duplicate(s), ${res.needsReview} need review, ${res.unsupported} unsupported, ${res.failed} failed`
        );
      }
    } finally {
      // Wipe password from React memory immediately — never saved, never logged
      setEphemeralPassword('');
      setBusy(false);
      setPaused(false);
      setProgress(null);
    }
  };

  const handleSelected = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const arr = Array.from(list);
    const has7z = arr.some((f) => f.name.toLowerCase().endsWith('.7z'));
    if (has7z) {
      setPending7zFiles(arr);
      return;
    }
    void runBatch(arr);
  };

  return (
    <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl space-y-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#2962FF]" />
            Whole-Folder &amp; Archive Auto-Importer
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            Select an entire educational folder (subfolders included), PDFs, Office files (DOCX/PPTX/XLSX), text files, or ZIP archives. SCAVENGER scans recursively, keeps relative path provenance, extracts text locally, and auto-designates Stage, Faculty, Language, Level, and USER/SELF route.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              handleSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={filesInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.csv,.html,.htm,.xml,.json,.rtf,.docx,.pptx,.xlsx,.zip,.7z"
            className="hidden"
            onChange={(e) => {
              handleSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2962FF] hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Select Folder
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => filesInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131722] font-medium disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Pick Files / ZIP / 7z
          </button>
        </div>
      </div>

      {/* Ephemeral 7z Password Prompt (never persisted, never transmitted) */}
      {pending7zFiles && (
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
              <Lock className="w-4 h-4 shrink-0" />
              Encrypted .7z archive detected
            </div>
            <button
              type="button"
              onClick={() => {
                setPending7zFiles(null);
                setEphemeralPassword('');
              }}
              className="text-amber-700 dark:text-amber-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            Passwords are used in memory only — never saved, never logged, and never sent online.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={ephemeralPassword}
              onChange={(e) => setEphemeralPassword(e.target.value)}
              placeholder="Archive password (optional)"
              autoComplete="off"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#131722]"
            />
            <button
              type="button"
              onClick={() => {
                const files = pending7zFiles;
                const pw = ephemeralPassword;
                setPending7zFiles(null);
                void runBatch(files, pw);
              }}
              className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold"
            >
              Inspect Archive
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      {busy && progress && (
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold truncate">
              {paused ? 'Paused' : 'Scanning'} ({progress.cur}/{progress.total}): {progress.label}
            </span>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  pauseRef.current = !pauseRef.current;
                  setPaused(pauseRef.current);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-600"
              >
                {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="px-2 py-1 rounded border border-red-300 text-red-600"
              >
                Stop
              </button>
            </div>
          </div>
          <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2962FF] transition-all"
              style={{ width: `${Math.round((progress.cur / Math.max(1, progress.total)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Import Report */}
      {summary && (
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3 font-semibold">
            <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {summary.imported} imported
            </span>
            <span className="text-slate-500">{summary.duplicates} duplicate(s)</span>
            <span className="text-amber-600 dark:text-amber-400">{summary.needsReview} needs_review</span>
            <span className="text-orange-600 dark:text-orange-400">{summary.unsupported} unsupported/decoder</span>
            <span className="text-red-600 dark:text-red-400">{summary.failed} failed</span>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {summary.items.slice(0, 80).map((it, idx) => (
              <div key={idx} className="py-1.5 flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5 font-medium">
                  {it.status === 'imported' ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                  ) : it.status === 'needs_decoder' ? (
                    <FileArchive className="w-3 h-3 text-amber-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 text-orange-500 shrink-0" />
                  )}
                  <span className="truncate">{it.relativePath}</span>
                  {it.extractionStatus && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono shrink-0">
                      {it.extractionStatus}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pl-4">
                  {it.message}
                  {it.designation
                    ? ` · ${it.designation.stage} · ${it.designation.language}${it.designation.languageLevel !== 'n/a' ? ' ' + it.designation.languageLevel : ''} · conf ${it.designation.confidence}`
                    : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

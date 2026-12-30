import React, { useState } from 'react';
import { formatBytes, readFileInChunksAsText } from '../lib/chunkedFileReader.ts';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  QrCode,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  activeCase: InvestigationCase | null;
  onImportCaseJson: (jsonStr: string) => void;
  onNavigate: (tab: any) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  onClose,
  activeCase,
  onImportCaseJson,
  onNavigate,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [importText, setImportText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleExportActiveCase = () => {
    if (!activeCase) return;
    try {
      const dataStr = JSON.stringify(activeCase, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scavenger-case-${activeCase.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSuccessMsg(`Exported dossier "${activeCase.title}" successfully.`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setImportErr(err?.message || 'Export failed.');
    }
  };

  const handleCopyCaseJson = async () => {
    if (!activeCase) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(activeCase, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2500);
    } catch {}
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportErr(null);
    if (!importText.trim()) return;
    try {
      onImportCaseJson(importText.trim());
      setImportText('');
      setSuccessMsg('Investigation dossier imported successfully into your separate workspace!');
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 2000);
    } catch (err: any) {
      setImportErr(err?.message || 'Invalid JSON format for investigation dossier.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErr(null);
    setSuccessMsg(`Reading "${file.name}"... 0%`);
    try {
      const content = await readFileInChunksAsText(file, {
        onProgress: (p) => {
          setSuccessMsg(
            `Reading "${file.name}": ${p.percent}% (${formatBytes(p.loadedBytes)} / ${formatBytes(p.totalBytes)})`
          );
        },
      });
      if (content) {
        onImportCaseJson(content);
        setSuccessMsg(`Imported file "${file.name}" successfully!`);
        setTimeout(() => {
          setSuccessMsg(null);
          onClose();
        }, 2000);
      }
    } catch (err: any) {
      setSuccessMsg(null);
      setImportErr(err?.message || 'Could not read uploaded case file.');
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl shadow-xl max-w-xl w-full p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
              Share &amp; Collaborate Across App Instances
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-zinc-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {successMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 1. App Share Link */}
        <div className="space-y-2 p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-blue-600" />
              App Instance Link &amp; QR Sharing
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('qr_distribution');
              }}
              className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            >
              <QrCode className="w-3.5 h-3.5" />
              Open QR Share Studio
            </button>
          </div>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Share this web app URL with other users so they can launch their own isolated instance of SCAVENGER &amp; ADRE on any device.
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={currentUrl}
              className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md font-mono select-all"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md transition-colors whitespace-nowrap"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copied Link' : 'Copy Link'}
            </button>
          </div>
        </div>

        {/* 2. Active Investigation Case Export/Import */}
        <div className="space-y-3 p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg">
          <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" />
            Share Active Investigation Dossier
          </div>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            {activeCase
              ? `Export active dossier "${activeCase.title}" as a standalone JSON file or text package to share with another user. They can import it into their separate app instance to review your exact sources, evidence graph, timeline, and reports.`
              : 'No active investigation currently selected. Open or create a case to share its dossier.'}
          </p>

          {activeCase && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleExportActiveCase}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-md shadow-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download Dossier JSON
              </button>
              <button
                type="button"
                onClick={handleCopyCaseJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-300 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
              >
                {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedJson ? 'Copied JSON Payload' : 'Copy JSON Payload'}
              </button>
            </div>
          )}
        </div>

        {/* 3. Import Dossier from Another User */}
        <div className="space-y-3 p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg">
          <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
            <FolderOpen className="w-4 h-4 text-indigo-600" />
            Import Dossier From Another User
          </div>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Upload a case JSON file or paste a dossier payload received from a collaborator to open it in your private workspace.
          </p>

          <div className="space-y-2">
            <input
              type="file"
              accept="application/json"
              onChange={handleFileUpload}
              className="block w-full text-xs text-stone-500 dark:text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 dark:file:bg-blue-950/50 file:text-blue-700 dark:file:text-blue-300 hover:file:bg-blue-100"
            />

            <form onSubmit={handleImportSubmit} className="space-y-2">
              <textarea
                rows={3}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Or paste investigation JSON payload here..."
                className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md font-mono"
              />
              {importErr && <div className="text-xs text-red-600 dark:text-red-400">{importErr}</div>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!importText.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-700 hover:bg-indigo-800 text-white rounded-md disabled:opacity-50 transition-colors"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Import Dossier
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

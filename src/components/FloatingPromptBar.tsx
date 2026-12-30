import React, { useEffect, useState } from 'react';
import { Command, Download, Search, Sparkles, X } from 'lucide-react';
import type { TabKey } from '../types/investigation';
import { downloadStandaloneApkHtml } from '../lib/apkHtmlExport';

interface FloatingPromptBarProps {
  currentTab: TabKey;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (tab: TabKey) => void;
  onAskOrchestrate?: (question: string) => void;
  onOpenCreatorBriefing?: () => void;
}

export const FloatingPromptBar: React.FC<FloatingPromptBarProps> = ({
  currentTab,
  open,
  onOpenChange,
  onNavigate,
  onAskOrchestrate,
  onOpenCreatorBriefing,
}) => {
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const jumpAndClose = (target: TabKey, note: string) => {
    onNavigate(target);
    setFeedback(note);
    setQuery('');
    onOpenChange(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    const q = raw.toLowerCase();
    if (!q) return;

    setFeedback(null);

    const looksLikeQuestion = raw.endsWith('?') || raw.split(/\s+/).length >= 4;

    if (looksLikeQuestion && onAskOrchestrate) {
      onNavigate('overview');
      onAskOrchestrate(raw);
      setFeedback(`Launching SCAVENGER multi-system investigation: "${raw}"`);
      setQuery('');
      onOpenChange(false);
      return;
    }

    if (
      onOpenCreatorBriefing &&
      (q.includes('creator') || q.includes('briefing') || q === 'capabilities')
    ) {
      onOpenCreatorBriefing();
      setFeedback('Opened private Creator Capability Briefing.');
      setQuery('');
      onOpenChange(false);
      return;
    }

    if (q.includes('apk') || q.includes('download') || q.includes('standalone') || q.includes('android')) {
      if (q.includes('download') && (q.includes('apk') || q.includes('file'))) {
        downloadStandaloneApkHtml('index.html')
          .then(() => setFeedback('Downloading index.html (Standalone APK)...'))
          .catch(() => setFeedback('Download triggered.'));
        setQuery('');
        return;
      }
      jumpAndClose('apk', 'Switched to APK Builder.');
    } else if (q.includes('archive') || q.includes('saved') || q.includes('reopen') || q.includes('history')) {
      jumpAndClose('archive', 'Switched to Investigation Archive.');
    } else if (q === 'home' || q.includes('start screen')) {
      jumpAndClose('home', 'Switched to Unified Home.');
    } else if (q.includes('overview') || q.includes('unified')) {
      jumpAndClose('overview', 'Switched to Unified Overview.');
    } else if (q.includes('forager') || q.includes('source') || q.includes('ingest') || q.includes('search')) {
      jumpAndClose('sources', 'Switched to FORAGER · Sources.');
    } else if (q.includes('narrative') || q.includes('omission') || q.includes('cluster')) {
      jumpAndClose('narrative', 'Switched to Narrative & Omission.');
    } else if (q.includes('ascent')) {
      jumpAndClose('ascent_hub', 'Switched to ASCENT Hub.');
    } else if (q.includes('adre') || q.includes('tutor') || q.includes('script')) {
      jumpAndClose('adre', 'Switched to ADRE Studio.');
    } else if (q.includes('studio') || q.includes('develop') || q.includes('layers')) {
      jumpAndClose('photo_studio', 'Switched to Photo Studio.');
    } else if (q.includes('scav') || q.includes('evidence') || q.includes('association') || q.includes('entity') || q.includes('graph')) {
      jumpAndClose('evidence', 'Switched to SCAV 10 · Evidence & Graph.');
    } else if (q.includes('3d') || q.includes('three') || q.includes('spatial') || q.includes('helix') || q.includes('mesh')) {
      jumpAndClose('scav_3d', 'Switched to 3D Visualisation Studio.');
    } else if (q.includes('globe') || q.includes('map') || q.includes('region')) {
      jumpAndClose('globe', 'Switched to Global Interests Globe.');
    } else if (q.includes('panoptic') || q.includes('chronology') || q.includes('squeeze') || q.includes('timeline')) {
      jumpAndClose('chronology', 'Switched to PANOPTIC · Chronology.');
    } else if (q.includes('wit')) {
      jumpAndClose('wit', 'Switched to WIT Engine.');
    } else if (q.includes('picture') || q.includes('photo') || q.includes('image')) {
      jumpAndClose('picture_finder', 'Switched to Picture Finder.');
    } else if (q.includes('audio') || q.includes('voice') || q.includes('speech')) {
      jumpAndClose('audio', 'Switched to Audio Intelligence.');
    } else if (q.includes('report') || q.includes('verdict')) {
      jumpAndClose('report', 'Switched to Unbiased Report.');
    } else if (q.includes('audit') || q.includes('schema') || q.includes('backup')) {
      jumpAndClose('audit', 'Switched to Audit & Schema.');
    } else if (q.includes('qr') || q.includes('scan') || q.includes('distribut') || q.includes('pwa')) {
      jumpAndClose('qr_distribution', 'Switched to Regenerative QR Share.');
    } else if (
      q.includes('upgrade') ||
      q.includes('json') ||
      q.includes('diagnos') ||
      q.includes('handoff') ||
      q.includes('builder') ||
      q.includes('pack') ||
      q.includes('buu')
    ) {
      jumpAndClose('upgrades', 'Switched to Upgrades & Diagnostics.');
    } else if (q.includes('ai') || q.includes('model') || q.includes('router')) {
      jumpAndClose('ai_engine', 'Switched to AI Engine & Router.');
    } else if (onAskOrchestrate) {
      onNavigate('overview');
      onAskOrchestrate(raw);
      setFeedback(`Investigating "${raw}" across all systems...`);
      setQuery('');
      onOpenChange(false);
    } else {
      setFeedback(`Command "${query}" recognized (${currentTab}). Try "forager", "scav", "panoptic", "adre", "studio", or "report".`);
      setQuery('');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-3 bg-black/50 backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump and Command Prompt"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md p-4 bg-[#FFFFFF] dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Command className="w-4 h-4 text-[#2962FF]" />
            <span>Quick Jump &amp; Command</span>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md min-w-[36px] min-h-[36px] flex items-center justify-center"
            aria-label="Close Jump"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to 'adre', 'studio', 'report', or ask..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
              autoFocus
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim()}
            className="px-3.5 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-[#1E53E5] disabled:opacity-50 shrink-0"
          >
            Go
          </button>
        </form>

        {feedback && (
          <p className="text-xs text-[#2962FF] dark:text-[#60A5FA] font-medium flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{feedback}</span>
          </p>
        )}

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39] text-[11px]">
          <button
            type="button"
            onClick={() => jumpAndClose('sources', 'Opened FORAGER Sources.')}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
          >
            Sources
          </button>
          <button
            type="button"
            onClick={() => jumpAndClose('evidence', 'Opened Evidence & Graph.')}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
          >
            Evidence Graph
          </button>
          <button
            type="button"
            onClick={() => jumpAndClose('adre', 'Opened ADRE Studio.')}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
          >
            ADRE
          </button>
          <button
            type="button"
            onClick={() => jumpAndClose('photo_studio', 'Opened Photo Studio.')}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
          >
            Photo Studio
          </button>
          <button
            type="button"
            onClick={() => jumpAndClose('report', 'Opened Report.')}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
          >
            Report
          </button>
          <button
            type="button"
            onClick={() => jumpAndClose('apk', 'Opened APK Builder.')}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors inline-flex items-center gap-1"
          >
            <Download className="w-3 h-3 text-[#2962FF]" />
            APK
          </button>
        </div>
      </div>
    </div>
  );
};

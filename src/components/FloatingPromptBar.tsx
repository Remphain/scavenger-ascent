import React, { useState } from 'react';
import { Command, Download, Search, Sparkles, X } from 'lucide-react';
import type { TabKey } from '../types/investigation';
import { downloadStandaloneApkHtml } from '../lib/apkHtmlExport';

interface FloatingPromptBarProps {
  currentTab: TabKey;
  onNavigate: (tab: TabKey) => void;
  onAskOrchestrate?: (question: string) => void;
  onOpenCreatorBriefing?: () => void;
}

export const FloatingPromptBar: React.FC<FloatingPromptBarProps> = ({
  currentTab,
  onNavigate,
  onAskOrchestrate,
  onOpenCreatorBriefing,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    const q = raw.toLowerCase();
    if (!q) return;

    setFeedback(null);

    const looksLikeQuestion =
      raw.endsWith('?') || raw.split(/\s+/).length >= 4;

    if (looksLikeQuestion && onAskOrchestrate) {
      onNavigate('overview');
      onAskOrchestrate(raw);
      setFeedback(`Launching SCAVENGER multi-system investigation: "${raw}"`);
      setQuery('');
      return;
    }

    if (
      onOpenCreatorBriefing &&
      (q.includes('creator') || q.includes('briefing') || q === 'capabilities')
    ) {
      onOpenCreatorBriefing();
      setFeedback('Opened private Creator Capability Briefing.');
      setQuery('');
      return;
    }

    if (q.includes('apk') || q.includes('download') || q.includes('standalone') || q.includes('android')) {
      if (q.includes('download') && (q.includes('apk') || q.includes('file'))) {
        downloadStandaloneApkHtml('index.html')
          .then(() => setFeedback('Downloading index.html (Standalone APK)...'))
          .catch(() => setFeedback('Download triggered.'));
      } else {
        onNavigate('apk');
        setFeedback('Switched to Download APK tab.');
      }
    } else if (q.includes('archive') || q.includes('saved') || q.includes('reopen') || q.includes('history')) {
      onNavigate('archive');
      setFeedback('Switched to Permanent Investigation Archive.');
    } else if (q.includes('overview') || q.includes('home') || q.includes('unified')) {
      onNavigate('overview');
      setFeedback('Switched to Unified Overview.');
    } else if (q.includes('forager') || q.includes('source') || q.includes('ingest') || q.includes('search')) {
      onNavigate('sources');
      setFeedback('Switched to FORAGER · Sources & Ingestion.');
    } else if (q.includes('narrative') || q.includes('omission') || q.includes('cluster') || q.includes('ascent')) {
      onNavigate('narrative');
      setFeedback('Switched to ASCENT · Narrative & Omission.');
    } else if (q.includes('scav') || q.includes('evidence') || q.includes('association') || q.includes('entity') || q.includes('graph')) {
      onNavigate('evidence');
      setFeedback('Switched to SCAV 10 · Evidence & Relationship Graph.');
    } else if (q.includes('globe') || q.includes('map') || q.includes('region') || q.includes('3d')) {
      onNavigate('globe');
      setFeedback('Switched to Global Interests Globe.');
    } else if (q.includes('panoptic') || q.includes('chronology') || q.includes('squeeze') || q.includes('timeline')) {
      onNavigate('chronology');
      setFeedback('Switched to PANOPTIC · Chronology & Squeeze.');
    } else if (q.includes('wit')) {
      onNavigate('wit');
      setFeedback('Switched to WIT Engine.');
    } else if (q.includes('picture') || q.includes('photo') || q.includes('image')) {
      onNavigate('picture_finder');
      setFeedback('Switched to Picture Finder.');
    } else if (q.includes('audio') || q.includes('voice') || q.includes('speech')) {
      onNavigate('audio');
      setFeedback('Switched to Audio Intelligence.');
    } else if (q.includes('report') || q.includes('verdict')) {
      onNavigate('report');
      setFeedback('Switched to Unbiased Report.');
    } else if (q.includes('audit') || q.includes('schema') || q.includes('backup')) {
      onNavigate('audit');
      setFeedback('Switched to Audit & Schema.');
    } else if (
      q.includes('qr') ||
      q.includes('scan') ||
      q.includes('distribut') ||
      q.includes('pwa')
    ) {
      onNavigate('qr_distribution');
      setFeedback('Switched to Regenerative QR Distribution.');
    } else if (
      q.includes('upgrade') ||
      q.includes('json') ||
      q.includes('diagnos') ||
      q.includes('handoff') ||
      q.includes('builder') ||
      q.includes('pack')
    ) {
      onNavigate('upgrades');
      setFeedback('Switched to JSON Upgrades & AI Builder Handoff.');
    } else if (onAskOrchestrate) {
      onNavigate('overview');
      onAskOrchestrate(raw);
      setFeedback(`Investigating "${raw}" across all systems...`);
    } else {
      setFeedback(`Command "${query}" recognized (${currentTab}). Try "forager", "scav", "panoptic", "qr", or "upgrades".`);
    }

    setQuery('');
  };

  return (
    <div className="fixed bottom-20 right-3 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end pointer-events-none">
      {isOpen && (
        <div className="pointer-events-auto mb-3 w-[calc(100vw-2rem)] max-w-sm p-4 bg-[#FFFFFF] dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 text-[#2962FF]" />
              <span>SCAVENGER Quick Command</span>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md"
              aria-label="Close prompt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Search className="absolute left-3 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to 'forager', 'scav', 'panoptic', 'qr', 'globe'..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2962FF]"
              autoFocus
            />
          </form>

          {feedback && (
            <p className="text-xs text-[#2962FF] dark:text-[#60A5FA] font-medium">
              {feedback}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#2A2E39] text-[11px]">
            <button
              type="button"
              onClick={() => {
                onNavigate('apk');
                setFeedback('Opened Download APK tab.');
              }}
              className="px-2 py-1 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3 text-[#2962FF]" />
              Download APK
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate('sources');
                setFeedback('Opened FORAGER Sources.');
              }}
              className="px-2 py-1 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
            >
              FORAGER
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate('evidence');
                setFeedback('Opened Relationship Graph & Evidence.');
              }}
              className="px-2 py-1 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
            >
              Graph
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate('qr_distribution');
                setFeedback('Opened Regenerative QR.');
              }}
              className="px-2 py-1 bg-[#F8FAFC] dark:bg-[#131722] hover:bg-slate-200 dark:hover:bg-[#2A2E39] text-slate-700 dark:text-slate-300 rounded font-medium transition-colors"
            >
              QR Share
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsOpen((o) => !o)}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2.5 bg-slate-900/95 dark:bg-[#2962FF]/95 backdrop-blur-xs text-white rounded-full shadow-lg hover:opacity-95 transition-all font-medium text-xs group border border-white/10"
        aria-label="Open Command Prompt"
      >
        <Command className="w-4 h-4 transition-transform group-hover:scale-110" />
        <span className="hidden sm:inline">Quick Command</span>
        <span className="sm:hidden">Jump</span>
      </button>
    </div>
  );
};

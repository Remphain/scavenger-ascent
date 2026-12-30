import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clipboard,
  Cpu,
  Download,
  FileCode2,
  Layers,
  Lock,
  Package,
  Scale,
  Share2,
  Smartphone,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import {
  generateCreatorCapabilityBriefing,
  type CreatorCapabilityBriefing,
  type DeclarativePack,
} from '../lib/declarativePacks.ts';

interface CreatorCapabilityBriefingModalProps {
  isOpen: boolean;
  onClose: () => void;
  installedPacks: DeclarativePack[];
  activeCase: InvestigationCase;
  userEmail?: string;
}

export const CreatorCapabilityBriefingModal: React.FC<CreatorCapabilityBriefingModalProps> = ({
  isOpen,
  onClose,
  installedPacks,
  activeCase,
  userEmail = '',
}) => {
  const [copied, setCopied] = useState(false);
  const [activeSection, setActiveSection] = useState<'brief' | 'updates' | 'capabilities' | 'markdown'>('brief');

  if (!isOpen) return null;

  const briefing: CreatorCapabilityBriefing = generateCreatorCapabilityBriefing(
    installedPacks,
    activeCase,
    userEmail
  );

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(briefing.markdownDossier);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([briefing.markdownDossier], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCAVENGER_Creator_Briefing_${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(briefing, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SCAVENGER_Creator_State_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-4xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Top Bar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2 bg-stone-50/80 dark:bg-[#1E222D]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-600/20 shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-stone-900 dark:text-zinc-100">
                  Creator &amp; Lead Engineer Dossier
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-500/30">
                  Private Briefing
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                Live explanation of what SCAVENGER is and what it is capable of right now, tailored to your installed updates.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 hover:bg-stone-200/50 dark:hover:bg-zinc-800 transition-colors shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Navigation Tabs */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2 bg-stone-100/50 dark:bg-[#181C27] text-xs">
          <button
            onClick={() => setActiveSection('brief')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
              activeSection === 'brief'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-200/60 dark:hover:bg-zinc-800'
            }`}
          >
            Executive Summary
          </button>
          <button
            onClick={() => setActiveSection('updates')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'updates'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-200/60 dark:hover:bg-zinc-800'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Installed Updates ({briefing.installedUpdateCount})
          </button>
          <button
            onClick={() => setActiveSection('capabilities')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'capabilities'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-200/60 dark:hover:bg-zinc-800'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Core Capabilities
          </button>
          <button
            onClick={() => setActiveSection('markdown')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'markdown'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-zinc-400 hover:bg-stone-200/60 dark:hover:bg-zinc-800'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Exportable Markdown
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-stone-700 dark:text-zinc-300">
          {activeSection === 'brief' && (
            <div className="space-y-5">
              {/* Lead engineer overview card */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-transparent border border-blue-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900 dark:text-zinc-100 text-sm">
                    Platform Status &amp; Architecture
                  </span>
                  <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 font-semibold">
                    {briefing.releaseVersion}
                  </span>
                </div>
                <p className="leading-relaxed">
                  SCAVENGER is an impartial, autonomous investigative intelligence platform built to eliminate narrative bias, verify documented facts, and reconstruct procedural decisions from origin to adoption.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800">
                    <span className="text-stone-400 block text-[10px]">CASE SOURCES</span>
                    <b className="text-stone-900 dark:text-zinc-100 text-sm">{briefing.activeCaseStats.documentsCount}</b>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800">
                    <span className="text-stone-400 block text-[10px]">VERIFIED EDGES</span>
                    <b className="text-stone-900 dark:text-zinc-100 text-sm">{briefing.activeCaseStats.relationshipsCount}</b>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800">
                    <span className="text-stone-400 block text-[10px]">TIMELINE EVENTS</span>
                    <b className="text-stone-900 dark:text-zinc-100 text-sm">{briefing.activeCaseStats.timelineEventsCount}</b>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800">
                    <span className="text-stone-400 block text-[10px]">INSTALLED UPGRADES</span>
                    <b className="text-emerald-600 dark:text-emerald-400 text-sm">{briefing.installedUpdateCount}</b>
                  </div>
                </div>
              </div>

              {/* 4 Core Operating Engines */}
              <div className="space-y-3">
                <h3 className="font-bold text-stone-900 dark:text-zinc-100 text-xs uppercase tracking-wider">
                  The Four Integrated Operating Engines
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-1.5">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      FORAGER · Multi-Source Scavenging
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                      Autonomous ingestion from academic repositories (OpenAlex, Crossref), Wikipedia, and primary government filings (FEC Schedule A contributions, Senate LDA lobbying disclosures, DOJ FARA foreign principals).
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-1.5">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      SCAV 10 · Evidence Ledger &amp; Graph
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                      Mechanical 1–7 evidence grading, strict 50+ character verbatim quoting requirement with both entity endpoints present, publication deduplication, and adversarial counter-evidence adjudication.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-1.5">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-teal-500" />
                      ASCENT · Narrative &amp; Omission
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                      TF-IDF media term clustering, cross-corpus omission matrix (identifying what baseline facts competing outlets omit), and 3D Three.js interactive geographic interests globe.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-1.5">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      PANOPTIC · Procedural Chronology
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                      Chronological event trace, 5-link Squeeze Through causality test (actor interest &rarr; request &rarr; decision entry &rarr; policy text &rarr; adoption), and explicit falsification kill conditions.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'updates' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-stone-900 dark:text-zinc-100 text-sm">
                    Currently Installed JSON Upgrades
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-zinc-400">
                    Capabilities loaded dynamically without rebuilding the Android APK.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-stone-100 dark:bg-stone-800">
                  {briefing.installedUpdates.length} Active Modules
                </span>
              </div>

              {briefing.installedUpdates.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-stone-300 dark:border-stone-700 rounded-xl space-y-2">
                  <Package className="w-8 h-8 text-stone-400 mx-auto" />
                  <p className="font-medium">No external JSON upgrade packs installed yet.</p>
                  <p className="text-stone-400 text-[11px]">
                    Install upgrade packs from the Upgrade Centre or APK Builder to customize themes, connectors, and tools.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {briefing.installedUpdates.map((pkg, idx) => (
                    <div
                      key={pkg.id + idx}
                      className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-[#1A1E26] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <b className="text-stone-900 dark:text-zinc-100 font-semibold">{pkg.name}</b>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
                            {pkg.type}
                          </span>
                          <span className="text-[11px] text-stone-400">v{pkg.version}</span>
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-zinc-300">
                          <strong>Capability Unlocked:</strong> {pkg.capabilityUnlocked}
                        </p>
                      </div>
                      <div className="text-[10px] font-mono text-stone-400 whitespace-nowrap">
                        {new Date(pkg.installedAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'capabilities' && (
            <div className="space-y-6">
              {Object.entries(briefing.capabilities).map(([catKey, items]) => {
                const titleMap: Record<string, string> = {
                  evidenceEngine: 'SCAV 10 Evidentiary Rigor & Graph',
                  sourcingAndIngestion: 'FORAGER Autonomous Sourcing & Primary Filings',
                  narrativeAndOmission: 'ASCENT Narrative & Omission Clustering',
                  chronologyAndCausality: 'PANOPTIC Procedural Chronology & Squeeze',
                  subsystemsAndAi: 'Intelligent Subsystems & Multi-Provider AI Router',
                  mobileAndApkDistribution: 'Mobile, Standalone APK & QR Distribution',
                };
                return (
                  <div key={catKey} className="space-y-2">
                    <h4 className="font-bold text-stone-900 dark:text-zinc-100 text-xs uppercase tracking-wider flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      {titleMap[catKey] || catKey}
                    </h4>
                    <div className="grid grid-cols-1 gap-1.5 pl-5 border-l-2 border-stone-200 dark:border-stone-800">
                      {items.map((it, i) => (
                        <div key={i} className="text-[11px] leading-relaxed">
                          {it}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeSection === 'markdown' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                  Exportable Lead Engineer Briefing Dossier
                </span>
                <button
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                  {copied ? 'Copied to Clipboard' : 'Copy Full Markdown'}
                </button>
              </div>
              <pre className="p-4 bg-stone-50 dark:bg-[#0E1118] border border-stone-200 dark:border-stone-800 rounded-xl font-mono text-[11px] leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto">
                {briefing.markdownDossier}
              </pre>
            </div>
          )}
        </div>

        {/* Modal Bottom Actions */}
        <div className="px-6 py-3.5 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3 bg-stone-50/80 dark:bg-[#1E222D]">
          <div className="flex items-center gap-2 text-stone-500 dark:text-zinc-400 text-xs">
            <Lock className="w-3.5 h-3.5 text-amber-500" />
            <span>Dedicated Creator Briefing for <strong>{userEmail}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 font-semibold text-xs hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Briefing'}
            </button>
            <button
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold text-xs hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
            <button
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 font-semibold text-xs hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5" />
              Download .json
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

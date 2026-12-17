import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle,
  Download,
  ExternalLink,
  FileCode,
  FileJson,
  Package,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { downloadStandaloneApkHtml } from '../lib/apkHtmlExport';
import {
  PACK_STORAGE_KEY,
  STARTER_PACK_EXAMPLES,
  validateDeclarativePack,
  type DeclarativePack,
} from '../lib/declarativePacks.ts';
import type { TabKey } from '../types/investigation.ts';

interface ApkExportTabProps {
  onNavigate?: (tab: TabKey) => void;
  onApplyUiCustomizer?: (custom: {
    appTitle?: string;
    subtitle?: string;
    coachTip?: string;
    crestBehavior?: 'static' | 'coalesce-disintegrate';
    interfaceCrests?: Record<string, { letter: string; motif: string; accent: string }>;
  }) => void;
  onRecordAuditNote?: (note: string) => void;
}

export const ApkExportTab: React.FC<ApkExportTabProps> = ({
  onNavigate,
  onApplyUiCustomizer,
  onRecordAuditNote,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloading(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      await downloadStandaloneApkHtml('index.html');
      setSuccessMsg(
        'Successfully downloaded index.html (Full SCAVENGER v11.4 · ASCENT · PANOPTIC · ADRE · Photo Studio Standalone Package).'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to download standalone package.');
    } finally {
      setDownloading(false);
    }
  };

  const triggerJsonDownload = (payload: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const handleDownloadPublicFile = async (
    publicPath: string,
    filename: string,
    fallbackPayload: unknown
  ) => {
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch(publicPath, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        triggerJsonDownload(json, filename);
      } else {
        triggerJsonDownload(fallbackPayload, filename);
      }
      setSuccessMsg(`Downloaded ${filename}.`);
    } catch {
      triggerJsonDownload(fallbackPayload, filename);
      setSuccessMsg(`Downloaded ${filename}.`);
    }
  };

  const handleActivateCorvusCrests = async () => {
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      let raw: unknown = STARTER_PACK_EXAMPLES['corvus-crests'];
      try {
        const res = await fetch('/corvus-interface-crests-upgrade.json', { cache: 'no-store' });
        if (res.ok) raw = await res.json();
      } catch {
        // Use embedded fallback if offline
      }
      const valid = validateDeclarativePack(raw);
      const installed: DeclarativePack = {
        ...valid,
        enabled: true,
        installedAt: new Date().toISOString(),
      };
      try {
        const existingRaw = localStorage.getItem(PACK_STORAGE_KEY);
        const existing = existingRaw ? (JSON.parse(existingRaw) as DeclarativePack[]) : [];
        const next = [installed, ...existing.filter((p) => p.id !== installed.id)];
        localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable
      }
      onApplyUiCustomizer?.({
        appTitle: valid.data?.appTitle,
        subtitle: valid.data?.subtitle,
        coachTip: valid.data?.coachTip,
        crestBehavior: valid.data?.crestBehavior,
        interfaceCrests: valid.data?.interfaceCrests,
      });
      window.dispatchEvent(new Event('scavenger-packs-updated'));
      onRecordAuditNote?.(`Installed & activated "${valid.name}" from Download APK`);
      setSuccessMsg(
        'CORVUS branding and disintegrating Feather + Monogram crests are now active across all 14 interfaces.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not activate CORVUS crests.');
    }
  };

  const handleActivateTeachingUpgrade = async () => {
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      let raw: unknown = STARTER_PACK_EXAMPLES['teaching-assembly'];
      try {
        const res = await fetch('/corvus-teaching-assembly-upgrade.json', { cache: 'no-store' });
        if (res.ok) raw = await res.json();
      } catch {
        // Offline fallback
      }
      const valid = validateDeclarativePack(raw);
      const installed: DeclarativePack = {
        ...valid,
        enabled: true,
        installedAt: new Date().toISOString(),
      };
      try {
        const existingRaw = localStorage.getItem(PACK_STORAGE_KEY);
        const existing = existingRaw ? (JSON.parse(existingRaw) as DeclarativePack[]) : [];
        const next = [installed, ...existing.filter((p) => p.id !== installed.id)];
        localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event('scavenger-packs-updated'));
      } catch {
        // Storage unavailable
      }
      onRecordAuditNote?.(`Installed & activated "${valid.name}" from Download APK`);
      setSuccessMsg(
        'Teaching Curriculum upgraded! Expand the Interactive Investigation Coach at the top of the workspace for your 5 step-by-step assembly lessons & drills.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not activate teaching upgrade.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header card — Primary APK Download */}
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400">
            <Smartphone className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
              SCAVENGER / CORVUS Standalone APK & Upgrade Downloads
            </h1>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Self-contained HTML-to-APK package plus all added JSON upgrades, CORVUS disintegrating crests, and complete upgrade bundles ready to download in one place.
            </p>
          </div>
        </div>

        {successMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-md text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Preparing Package...' : 'Download index.html (Standalone APK Package)'}
          </button>

          <a
            href="/SCAVENGER_Standalone_App.html"
            download="SCAVENGER_Standalone_App.html"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download SCAVENGER_Standalone_App.html
          </a>

          <a
            href="/ASCENT_PANOPTIC_Platform.html"
            download="ASCENT_PANOPTIC_Platform.html"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <Download className="w-4 h-4" />
            Classic Lightweight Shell (v10)
          </a>

          <a
            href="/SCAVENGER_Standalone_App.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Open Standalone in New Tab
          </a>

          {onNavigate && (
            <button
              onClick={() => onNavigate('qr_distribution')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:opacity-90 transition-colors"
            >
              <QrCode className="w-4 h-4" />
              Regenerative QR & Checksum
            </button>
          )}
        </div>
      </div>

      {/* Directly under APK Download: Added Upgrades & Packages */}
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" />
              Added Upgrade Files & Packages
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Download any added JSON upgrade file directly here, or import them inside the standalone APK&apos;s Upgrade Centre without rebuilding.
            </p>
          </div>
          {onNavigate && (
            <button
              onClick={() => onNavigate('upgrades')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800"
            >
              <FileJson className="w-3.5 h-3.5 text-blue-600" />
              Open JSON Upgrade Studio
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Featured Added Upgrade 1: CORVUS Crests */}
          <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                CORVUS Disintegrating Feather & Monogram Crests
              </div>
              <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                Applies CORVUS identity and unique Feather + Monogram coalesce-and-disintegrate crests (C, F, S, P, R, N, G, W, I, A, V, U, Q, D) to all 14 interfaces.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  void handleDownloadPublicFile(
                    '/corvus-interface-crests-upgrade.json',
                    'corvus-interface-crests-upgrade.json',
                    STARTER_PACK_EXAMPLES['corvus-crests']
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800"
              >
                <Download className="w-3.5 h-3.5" />
                Download corvus-interface-crests-upgrade.json
              </button>
              <button
                onClick={() => void handleActivateCorvusCrests()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-blue-300 dark:border-blue-700 bg-white dark:bg-zinc-900 text-blue-700 dark:text-blue-300 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/40"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Apply Now
              </button>
            </div>
          </div>

          {/* Featured Added Upgrade 2: Complete Bundle */}
          <div className="p-4 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950 space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <FileJson className="w-4 h-4 text-emerald-600" />
                Complete SCAVENGER Platform Upgrade Bundle
              </div>
              <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                All-in-one bundle combining the TradingView theme, Regenerative QR Distribution config, OpenAlex connector, audit checklist, NLP lexicon, and field templates.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  void handleDownloadPublicFile(
                    '/scavenger-complete-upgrade-bundle.json',
                    'scavenger-complete-upgrade-bundle.json',
                    {
                      format: 'scavenger-pack-bundle',
                      packageVersion: 1,
                      bundleName: 'SCAVENGER Complete Platform Upgrade Package',
                      exportedAt: new Date().toISOString(),
                      packages: Object.values(STARTER_PACK_EXAMPLES),
                    }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:opacity-90"
              >
                <Download className="w-3.5 h-3.5" />
                Download scavenger-complete-upgrade-bundle.json
              </button>
            </div>
          </div>

          {/* Featured Added Upgrade 3: Teaching & Assembly Curriculum */}
          <div className="md:col-span-2 p-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-600" />
                CORVUS Teaching Upgrade — How to Put It All Together
              </div>
              <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                Upgrades the Investigation Coach, Standalone Tutorials, Learning Concepts, and Play Lab with 5 step-by-step lessons and 6 interactive drills on building your APK, installing JSON upgrades, and connecting SCAV 10, ASCENT, PANOPTIC &amp; FORAGER.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  void handleDownloadPublicFile(
                    '/corvus-teaching-assembly-upgrade.json',
                    'corvus-teaching-assembly-upgrade.json',
                    STARTER_PACK_EXAMPLES['teaching-assembly']
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
              >
                <Download className="w-3.5 h-3.5" />
                Download corvus-teaching-assembly-upgrade.json
              </button>
              <button
                onClick={() => void handleActivateTeachingUpgrade()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 text-emerald-800 dark:text-emerald-300 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Activate Teaching Coach Now
              </button>
            </div>
          </div>
        </div>

        {/* Individual Starter / Modular JSON Packs */}
        <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2.5">
          <div className="text-xs font-medium text-stone-700 dark:text-zinc-300">
            Individual Modular JSON Downloads:
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(STARTER_PACK_EXAMPLES).map(([key, pack]) => (
              <button
                key={key}
                onClick={() => {
                  triggerJsonDownload(pack, `scavenger-${key}.json`);
                  setSuccessMsg(`Downloaded scavenger-${key}.json.`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                <Download className="w-3 h-3 text-blue-600" />
                scavenger-{key}.json
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Deployment & Architecture Specs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            APK Packaging Instructions
          </h2>
          <ol className="list-decimal pl-4 space-y-2 text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
            <li>
              Click <strong>Download index.html</strong> above to save the self-contained SCAVENGER platform (zero external scripts, strict CSP compliant).
            </li>
            <li>
              Create an Android project using Capacitor, Cordova, or any Android WebView shell.
            </li>
            <li>
              Place the downloaded <code className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 font-mono">index.html</code> into your assets/www or public web directory.
            </li>
            <li>
              Build your APK. The platform runs entirely offline with local storage persistence and inline SVG cartography, using HTTPS adapters only when performing active web scavenging.
            </li>
          </ol>
        </div>

        <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
            <FileCode className="w-4 h-4 text-emerald-600" />
            Included Investigative Modules
          </h2>
          <ul className="space-y-2 text-xs text-stone-600 dark:text-zinc-300">
            <li className="flex items-start gap-2">
              <span className="font-bold text-stone-900 dark:text-zinc-100">SCAV 10:</span> Framework workflows, editable relationship graph, AI concept extraction with practice reminders, 4 explanation levels, and Red-Team examiner.
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-stone-900 dark:text-zinc-100">ASCENT:</span> Scavenge Intelligence Network with iterative search, 8 evidence integrity levels, SVG network graph, timeline, and gap detection.
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-stone-900 dark:text-zinc-100">PANOPTIC:</span> Decision-to-Outcome investigation covering all 14 methodology areas, causal rigor checks, and disproof conditions.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

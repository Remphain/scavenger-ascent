import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clipboard,
  Download,
  Eye,
  FileCode,
  FileJson,
  Package,
  Play,
  QrCode,
  RotateCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import { downloadStandaloneApkHtml } from '../lib/apkHtmlExport';
import {
  PACK_STORAGE_KEY,
  STARTER_PACK_EXAMPLES,
  DEFAULT_BASELINE_PACKS,
  getInitialOrRepairedPacks,
  runAutonomousInspector,
  validatePackOrBundle,
  type AutonomousInspectionResult,
  type DeclarativePack,
} from '../lib/declarativePacks.ts';
import { CreatorCapabilityBriefingModal } from './CreatorCapabilityBriefingModal.tsx';
import {
  loadUpgradeProposals,
  logDecision,
  saveUpgradeProposals,
  type UpgradeProposalCard,
} from '../lib/spine.ts';

interface HtmlToApkBuilderTabProps {
  onNavigate?: (tab: TabKey) => void;
  activeCase: InvestigationCase;
  installedPacks: DeclarativePack[];
  isHeroMinimized?: boolean;
  onApplyPack?: (pack: DeclarativePack) => void;
  onRecordAuditNote?: (note: string) => void;
}

export const HtmlToApkBuilderTab: React.FC<HtmlToApkBuilderTabProps> = ({
  onNavigate,
  activeCase,
  installedPacks,
  isHeroMinimized,
  onApplyPack,
  onRecordAuditNote,
}) => {
  // APK Settings state
  const [appName, setAppName] = useState('SCAVENGER');
  const [packageName, setPackageName] = useState('com.scavenger.intelligence');
  const [versionCode, setVersionCode] = useState('103');
  const [versionName, setVersionName] = useState('11.5.0');
  const [orientation, setOrientation] = useState<'sensor' | 'portrait' | 'landscape'>('sensor');
  const [permissions, setPermissions] = useState<string[]>([
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
  ]);

  // Autonomous inspection state
  const [inspectionResult, setInspectionResult] = useState<AutonomousInspectionResult | null>(null);
  const [runningInspect, setRunningInspect] = useState(false);
  const [autoAppliedMsg, setAutoAppliedMsg] = useState<string | null>(null);

  // Direct APK compilation and signing state
  const [compilingApk, setCompilingApk] = useState(false);
  const [compiledApkResult, setCompiledApkResult] = useState<any>(null);

  // Copy states
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [downloadingHtml, setDownloadingHtml] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Simulator state
  const [simulatorDevice, setSimulatorDevice] = useState<'pixel' | 'galaxy' | 'iphone'>('pixel');
  const [simulatorOrientation, setSimulatorOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [simKey, setSimKey] = useState(0);

  // Creator modal
  const [creatorModalOpen, setCreatorModalOpen] = useState(false);

  const canonicalWebUrl = typeof window !== 'undefined'
    ? window.location.origin.replace('://ais-dev-', '://ais-pre-')
    : 'https://ais-pre-xgdlsrxozcfkf7vlogl6rt-462961510482.europe-west2.run.app';

  // Read-only inspection on mount: nothing installs or changes without owner approval
  useEffect(() => {
    try {
      const current = installedPacks;
      const res = runAutonomousInspector(activeCase, current, true);
      setInspectionResult(res);
      if (res.checks.some((c) => c.status === 'need_betterment')) {
        setAutoAppliedMsg(
          'Inspection found suggested improvements. Nothing was installed automatically — send them to the Upgrade Centre proposal queue for your approval.'
        );
      } else {
        setAutoAppliedMsg(null);
      }
    } catch {
      const res = runAutonomousInspector(activeCase, installedPacks, true);
      setInspectionResult(res);
    }
  }, [activeCase, installedPacks]);

  // Read-only inspection (never auto-installs or mutates workspace packs)
  const handleRunAutonomousInspection = () => {
    setRunningInspect(true);
    setAutoAppliedMsg(null);
    try {
      const currentPacks = installedPacks;
      const res = runAutonomousInspector(activeCase, currentPacks, true);
      setInspectionResult(res);
      if (res.checks.some((c) => c.status === 'need_betterment')) {
        setAutoAppliedMsg(
          'Suggested improvements found (read-only check). Nothing was installed. Click "Draft Proposal for Owner Approval" to review in Upgrade Centre.'
        );
      }
      setFeedbackMsg(`Read-only inspection completed: ${res.summary}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Inspection failed.');
    } finally {
      setRunningInspect(false);
    }
  };

  // Export real Capacitor + Gradle Android Build Kit (.zip)
  const handleCompileSignedApk = async () => {
    setCompilingApk(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/apk/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName,
          packageName,
          versionCode: Number(versionCode) || 103,
          versionName,
          orientation,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Android build kit export failed');
      setCompiledApkResult(j);
      setFeedbackMsg(`Android Build Kit ready: ${j.fileName} (${(j.fileSize / 1024).toFixed(1)} KB). Compile & sign it in GitHub Actions with your private keystore.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to package Android Build Kit.');
    } finally {
      setCompilingApk(false);
    }
  };

  // Queue synthesized suggestion as an owner-approval proposal card (never auto-installs)
  const handleAutoApplySynthesized = () => {
    if (!inspectionResult?.synthesizedPack) return;
    try {
      const payload = inspectionResult.synthesizedBundle || inspectionResult.synthesizedPack;
      const validatedList = validatePackOrBundle(payload);
      const existing = loadUpgradeProposals();
      const created: UpgradeProposalCard[] = validatedList.map((valid) => ({
        id: `prop_apk_${valid.id}_${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
        playbookId: 'apk-read-only-inspector',
        title: valid.name,
        diff: `Suggested ${valid.type} pack "${valid.name}" (id: ${valid.id}) — not installed yet.`,
        citations: [],
        replaySummary: 'not-checked (awaiting owner review before replay or install)',
        whatImproved: `Adds suggested ${valid.type} capability "${valid.name}" flagged by the read-only APK Builder inspection.`,
        whatMightBreak: 'May alter workspace pack settings; review diff before approving.',
        couldNotTest: 'Android APK WebView install and offline runtime — not tested on a phone.',
        budgetCost: '0 tokens (local proposal only)',
        status: 'pending_approval',
        packPayload: [valid as unknown as Record<string, unknown>],
      }));
      saveUpgradeProposals([...created, ...existing]);
      logDecision(
        'user',
        'settings_more',
        `Queued ${created.length} APK Builder proposal(s) for owner approval. Nothing installed.`
      );
      for (const item of validatedList) {
        onRecordAuditNote?.(`Queued proposal "${item.name}" for owner approval (not installed)`);
      }
      setAutoAppliedMsg(
        `Queued ${created.length} proposal(s) for your approval in Settings & More → Self-Improvement & Playbooks. Nothing was installed.`
      );
      setFeedbackMsg('Proposal saved for owner approval.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to queue proposal.');
    }
  };

  const copyToClipboard = async (text: string, fieldKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldKey);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Fallback
    }
  };

  const handleDownloadIndexHtml = async () => {
    setDownloadingHtml(true);
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      await downloadStandaloneApkHtml('index.html');
      setFeedbackMsg('Successfully downloaded index.html (100% standalone independent APK package).');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to download index.html.');
    } finally {
      setDownloadingHtml(false);
    }
  };

  const manifestXml = useMemo(() => {
    return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${packageName}"
    android:versionCode="${versionCode}"
    android:versionName="${versionName}">

    <!-- Hardware & Network Capabilities -->
${permissions.map((p) => `    <uses-permission android:name="${p}" />`).join('\n')}

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="${appName}"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.NoTitleBar.Fullscreen"
        android:usesCleartextTraffic="true">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:screenOrientation="${orientation}">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;
  }, [packageName, versionCode, versionName, permissions, appName, orientation]);

  const handleDownloadManifestXml = () => {
    const blob = new Blob([manifestXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AndroidManifest.xml';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const triggerJsonDownload = (payload: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-32 sm:pb-16">
      {/* Header Banner */}
      <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-600/20">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
                  HTML to APK Builder Studio
                </h1>
                <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 font-semibold">
                  · 100% Independent Offline Android APK
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1">
                Export your self-contained single-file index.html so the mobile APK operates independently with zero web connection required.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCreatorModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 transition-colors"
            >
              <UserCheck className="w-4 h-4" />
              Creator Briefing Dossier
            </button>
          </div>
        </div>

        {/* Simple 3-Step Novice Transfer Guide */}
        <div className="p-4 rounded-lg bg-stone-50 dark:bg-[#1E222D] border border-stone-200 dark:border-[#2A2E39] space-y-2">
          <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
            Simple 3-step way to move your work to a phone or another device
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-stone-600 dark:text-zinc-300">
            <li className="p-2.5 rounded-md bg-white dark:bg-[#131722] border border-stone-200 dark:border-[#2A2E39]">
              <strong className="text-stone-900 dark:text-white">1. Save a backup</strong>
              <div className="mt-0.5">
                Open Library → Starter Packs &amp; Backups and tap <em>Back up everything</em>.
              </div>
            </li>
            <li className="p-2.5 rounded-md bg-white dark:bg-[#131722] border border-stone-200 dark:border-[#2A2E39]">
              <strong className="text-stone-900 dark:text-white">2. Send the file</strong>
              <div className="mt-0.5">
                Share the downloaded backup file to your phone, USB drive, or cloud folder.
              </div>
            </li>
            <li className="p-2.5 rounded-md bg-white dark:bg-[#131722] border border-stone-200 dark:border-[#2A2E39]">
              <strong className="text-stone-900 dark:text-white">3. Restore it</strong>
              <div className="mt-0.5">
                Open the app on the new device and tap <em>Restore from backup</em> in Library.
              </div>
            </li>
          </ol>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Go to Library backups →
            </button>
          )}
        </div>

        {feedbackMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-lg text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {autoAppliedMsg && (
          <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-300 dark:border-blue-800 rounded-lg text-xs text-blue-800 dark:text-blue-300 flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{autoAppliedMsg}</span>
          </div>
        )}

        {compiledApkResult && (
          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl space-y-2.5 text-xs text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span>Android Build Kit Ready: {compiledApkResult.fileName}</span>
              </div>
              <a
                href={compiledApkResult.downloadPath}
                download={compiledApkResult.fileName}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold hover:bg-emerald-700 shadow-xs"
              >
                <Download className="w-4 h-4" />
                Download Build Kit ({(compiledApkResult.fileSize / 1024).toFixed(1)} KB)
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-[11px] text-stone-600 dark:text-zinc-400">
              <div>Status: <b>{compiledApkResult.signatureInfo.algorithm}</b></div>
              <div>Signing: <b>{compiledApkResult.signatureInfo.issuer}</b></div>
              <div>SHA-256: <code className="text-emerald-700 dark:text-emerald-300">{compiledApkResult.sha256.slice(0, 16)}...</code></div>
            </div>
          </div>
        )}

        {/* Primary 1-Click Action Bar */}
        <div className="flex flex-wrap gap-2.5 pt-2 border-t border-stone-200 dark:border-stone-800">
          <button
            onClick={handleDownloadIndexHtml}
            disabled={downloadingHtml}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            {downloadingHtml ? 'Preparing Package...' : 'Download Standalone index.html'}
          </button>

          <button
            onClick={handleCompileSignedApk}
            disabled={compilingApk}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <ShieldCheck className="w-4 h-4" />
            {compilingApk ? 'Packaging Build Kit...' : 'Export Android Build Kit (.zip)'}
          </button>

          <button
            onClick={handleRunAutonomousInspection}
            disabled={runningInspect}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg hover:opacity-90 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            {runningInspect ? 'Inspecting App...' : 'Run Autonomous Inspection & Upgrade'}
          </button>

          <button
            onClick={handleDownloadManifestXml}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 rounded-lg hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <FileCode className="w-4 h-4 text-emerald-600" />
            Download AndroidManifest.xml
          </button>

          <button
            onClick={() =>
              triggerJsonDownload(
                {
                  appName,
                  packageName,
                  versionCode,
                  versionName,
                  orientation,
                  permissions,
                  generatedAt: new Date().toISOString(),
                },
                'scavenger-apk-spec.json'
              )
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 rounded-lg hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <FileJson className="w-4 h-4 text-blue-600" />
            Export APK Config (.json)
          </button>

          {onNavigate && (
            <button
              onClick={() => onNavigate('qr_distribution')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 rounded-lg hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <QrCode className="w-4 h-4 text-emerald-600" />
              Regenerative QR
            </button>
          )}
        </div>

        {/* Modular JSON Upgrade Packs ready for HTML-to-APK / Standalone Upgrade Centre */}
        <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400 mr-1">
            JSON Upgrade Files:
          </span>
          <a
            href="/html-to-apk-builder-upgrade.json"
            download="html-to-apk-builder-upgrade.json"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-blue-200 dark:border-blue-800/60 bg-blue-50/60 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 rounded-md hover:bg-blue-100/70"
          >
            <Download className="w-3 h-3" />
            html-to-apk-builder-upgrade.json
          </a>
          <a
            href="/scavenger-autonomous-inspector-upgrade.json"
            download="scavenger-autonomous-inspector-upgrade.json"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-zinc-900 rounded-md hover:bg-stone-100 dark:hover:bg-zinc-800"
          >
            <Download className="w-3 h-3" />
            scavenger-autonomous-inspector-upgrade.json
          </a>
          <a
            href="/scavenger-complete-upgrade-bundle.json"
            download="scavenger-complete-upgrade-bundle.json"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-zinc-900 rounded-md hover:bg-stone-100 dark:hover:bg-zinc-800"
          >
            <Download className="w-3 h-3" />
            scavenger-complete-upgrade-bundle.json
          </a>
          <button
            onClick={() =>
              triggerJsonDownload(
                STARTER_PACK_EXAMPLES['html-to-apk-builder'],
                'scavenger-html-to-apk-builder.json'
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-zinc-900 rounded-md hover:bg-stone-100 dark:hover:bg-zinc-800"
          >
            <FileJson className="w-3 h-3 text-blue-600" />
            Generate Custom APK Builder JSON
          </button>
        </div>
      </div>

      {/* SECTION 1: AUTONOMOUS APP INSPECTOR & JSON UPGRADE GENERATOR */}
      <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                Autonomous App Inspector &amp; Upgrade Generator
              </h2>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                · Self-Inspecting Engine
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Autonomously inspects active diagnostics, gaps, and viewports, then synthesizes the exact JSON upgrade pack needed to better the app.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRunAutonomousInspection}
              disabled={runningInspect}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <RotateCw className={`w-3.5 h-3.5 ${runningInspect ? 'animate-spin' : ''}`} />
              Run Inspection Now
            </button>
          </div>
        </div>

        {/* Live Inspection Grid */}
        {inspectionResult ? (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {inspectionResult.checks.map((chk, i) => (
                <div
                  key={i}
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    chk.status === 'pass'
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-900/50'
                      : chk.status === 'need_betterment'
                      ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60'
                      : 'bg-stone-50 dark:bg-[#1A1E26] border-stone-200 dark:border-stone-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                      )}
                      {chk.area}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-semibold uppercase ${
                        chk.status === 'pass'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {chk.status === 'pass' ? 'OPTIMIZED' : 'NEEDS BETTERMENT'}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
                    {chk.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* Synthesized Pack Card */}
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-[#151924] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                    <Package className="w-4 h-4 text-blue-600" />
                    Synthesized Upgrade: {inspectionResult.synthesizedBundle ? inspectionResult.synthesizedBundle.bundleName : inspectionResult.synthesizedPack.name}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-zinc-400">
                    Type: <code className="font-mono text-blue-600 dark:text-blue-400">{inspectionResult.synthesizedBundle ? 'multi-pack bundle' : inspectionResult.synthesizedPack.type}</code> · Format: <code className="font-mono">{inspectionResult.synthesizedBundle ? 'scavenger-pack-bundle' : 'scavenger-pack'}</code>
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {inspectionResult.checks.some((c) => c.status === 'need_betterment') ? (
                    <button
                      onClick={handleAutoApplySynthesized}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-md hover:bg-emerald-700 transition-colors shadow-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Draft Proposal for Owner Approval
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 rounded-md border border-emerald-500/30">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      100% Fully Optimized &amp; Active
                    </span>
                  )}

                  <button
                    onClick={() =>
                      triggerJsonDownload(
                        inspectionResult.synthesizedBundle || inspectionResult.synthesizedPack,
                        `${inspectionResult.synthesizedPack.id}.json`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#1E222D] text-blue-700 dark:text-blue-300 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download JSON
                  </button>
                </div>
              </div>

              {/* JSON preview snippet */}
              <pre className="p-3 bg-white dark:bg-[#0E1118] border border-stone-200 dark:border-stone-800 rounded-lg font-mono text-[11px] max-h-48 overflow-y-auto text-stone-800 dark:text-zinc-200">
                {JSON.stringify(inspectionResult.synthesizedBundle || inspectionResult.synthesizedPack, null, 2)}
              </pre>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-stone-600 dark:text-zinc-400">
              Run an initial inspection to evaluate your HTML-to-APK packaging readiness, mobile viewport status, and active research connectors.
            </p>
            <button
              onClick={handleRunAutonomousInspection}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-600 text-white rounded-md hover:bg-blue-700 w-full sm:w-auto shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Start Autonomous Inspection
            </button>
          </div>
        )}
      </div>

      {/* SECTION 2: "FREE HTML TO APK" (GOOGLE PLAY) STEP-BY-STEP FIELD PRESETS */}
      <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100">
              Google Play &quot;Free HTML to APK&quot; Copy-Paste Setup
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Use Local HTML mode so your APK runs 100% independently on your phone with zero dependency on the live web app.
            </p>
          </div>
        </div>

        {/* Upgrade Recognizer Helper Banner */}
        <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-[#151924] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Direct Android App Upgrade Recognition Locked</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-blue-200/60 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 font-bold">v103</span>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-zinc-400">
              The <strong>Package Name</strong> (<code>com.scavenger.intelligence</code>) and <strong>App Name</strong> (<code>SCAVENGER</code>) are identical to your installed app, with <strong>Version Code</strong> pre-bumped to <strong>103</strong> so Android immediately recognizes and installs this as a direct update.
            </p>
          </div>
          <button
            onClick={() => {
              const allText = `App Name: ${appName}\nPackage Name: ${packageName}\nVersion Code: ${versionCode}\nVersion Name: ${versionName}\nEntry File: index.html`;
              copyToClipboard(allText, 'allFields');
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 shrink-0 text-xs shadow-xs"
          >
            {copiedField === 'allFields' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
            Copy All 4 Fields
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Field 1: App Title */}
          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-stone-700 dark:text-zinc-300 block">
                Field 1: App Name / Title
              </label>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Matches Installed</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#131722] border border-stone-300 dark:border-stone-700 rounded-lg font-medium"
              />
              <button
                onClick={() => copyToClipboard(appName, 'appName')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                {copiedField === 'appName' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                Copy
              </button>
            </div>
            <span className="text-[10px] text-stone-400 block">
              Label displayed on Android launcher and task switcher.
            </span>
          </div>

          {/* Field 2: Package Name */}
          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-stone-700 dark:text-zinc-300 block">
                Field 2: Package Name (Crucial)
              </label>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">100% Match</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#131722] border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-[11px]"
              />
              <button
                onClick={() => copyToClipboard(packageName, 'packageName')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                {copiedField === 'packageName' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                Copy
              </button>
            </div>
            <span className="text-[10px] text-stone-400 block">
              Tells Android this is the exact same app on your phone.
            </span>
          </div>

          {/* Field 3: Version Code */}
          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-stone-700 dark:text-zinc-300 block">
                Field 3: Version Code
              </label>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">Bumped to 103 (Upgrade)</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#131722] border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-[11px]"
              />
              <button
                onClick={() => copyToClipboard(versionCode, 'versionCode')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                {copiedField === 'versionCode' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                Copy
              </button>
            </div>
            <span className="text-[10px] text-stone-400 block">
              Higher number than previous version so Android offers "Update" instead of "Install".
            </span>
          </div>

          {/* Field 4: Version Name */}
          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-stone-700 dark:text-zinc-300 block">
                Field 4: Version Name / Display
              </label>
              <span className="text-[10px] text-stone-500 dark:text-zinc-400 font-semibold">current build</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#131722] border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-[11px]"
              />
              <button
                onClick={() => copyToClipboard(versionName, 'versionName')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                {copiedField === 'versionName' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                Copy
              </button>
            </div>
            <span className="text-[10px] text-stone-400 block">
              Friendly release version visible in Android settings.
            </span>
          </div>

          {/* Field 3: Local HTML Entry (Recommended Independent Mode) vs Optional Web URL */}
          <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/30 dark:bg-emerald-950/20 space-y-2.5">
            <label className="font-semibold text-emerald-800 dark:text-emerald-300 block">
              Recommended: 100% Independent Standalone APK (index.html)
            </label>
            <p className="text-[11px] text-stone-600 dark:text-zinc-400 leading-relaxed">
              In &quot;Free HTML to APK&quot;, select <strong>Local HTML File</strong> and pick your downloaded <code>index.html</code>. Runs all engines, grading, Statistical NLP, and autonomous upgrades directly on-device with no web server needed.
            </p>
            <button
              onClick={handleDownloadIndexHtml}
              disabled={downloadingHtml}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download index.html (Standalone)
            </button>
          </div>

          <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-[#1A1E26] space-y-2.5">
            <label className="font-semibold text-stone-700 dark:text-zinc-300 block">
              Optional: Live Hosted Web URL (For Server-Proxied Scraping)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={canonicalWebUrl}
                className="flex-1 px-3 py-2 bg-white dark:bg-[#131722] border border-stone-300 dark:border-stone-700 rounded-lg font-mono text-[10px] truncate"
              />
              <button
                onClick={() => copyToClipboard(canonicalWebUrl, 'webUrl')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                {copiedField === 'webUrl' ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                Copy URL
              </button>
            </div>
            <span className="text-[10px] text-stone-400 block">
              Connects directly to the live hosted AI Studio preview environment.
            </span>
          </div>
        </div>

        {/* Free HTML to APK Settings Checklist */}
        <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/30 dark:bg-[#161A22] space-y-2.5">
          <h4 className="font-semibold text-stone-900 dark:text-zinc-100 text-xs flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-blue-600" />
            Recommended WebView Settings in &quot;Free HTML to APK&quot;:
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Enable JavaScript: <strong>YES</strong></span>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Enable DOM Storage: <strong>YES</strong></span>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Zoom Controls: <strong>NO / OFF</strong></span>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-stone-800 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>File Access: <strong>YES</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: IN-BROWSER APK PHONE SIMULATOR */}
      <div className="p-6 bg-white dark:bg-[#131722] border border-stone-200 dark:border-stone-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-indigo-500" />
              <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                Interactive APK Mobile Simulator
              </h2>
            </div>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Live preview running the full single-file standalone app (<code>/SCAVENGER_Standalone_App.html</code>) in a mobile frame.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={simulatorDevice}
              onChange={(e) => setSimulatorDevice(e.target.value as any)}
              className="px-2.5 py-1.5 bg-stone-50 dark:bg-[#1A1E26] border border-stone-300 dark:border-stone-700 rounded-lg text-xs font-medium min-h-[38px]"
            >
              <option value="pixel">Google Pixel 8 (412x915)</option>
              <option value="galaxy">Samsung Galaxy S24 (393x873)</option>
              <option value="iphone">iPhone 15 Pro (393x852)</option>
            </select>

            <button
              onClick={() => setSimulatorOrientation((o) => (o === 'portrait' ? 'landscape' : 'portrait'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-stone-700 rounded-lg hover:bg-stone-50 dark:hover:bg-zinc-800 min-h-[38px]"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {simulatorOrientation === 'portrait' ? 'Rotate Landscape' : 'Rotate Portrait'}
            </button>

            <button
              onClick={() => setSimKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-stone-700 rounded-lg hover:bg-stone-50 dark:hover:bg-zinc-800 min-h-[38px]"
            >
              Reload Frame
            </button>
          </div>
        </div>

        {/* Simulator Frame Container */}
        <div className="p-2 sm:p-6 bg-stone-100 dark:bg-[#0A0D12] rounded-xl flex items-center justify-center overflow-x-auto max-w-full">
          <div
            className={`border-4 sm:border-8 border-stone-800 dark:border-zinc-700 rounded-[28px] sm:rounded-[36px] overflow-hidden shadow-2xl bg-white dark:bg-[#131722] flex flex-col transition-all duration-300 max-w-full ${
              simulatorOrientation === 'portrait' ? 'w-full max-w-[390px] h-[620px] sm:h-[720px]' : 'w-full max-w-[720px] h-[360px] sm:h-[390px]'
            }`}
          >
            {/* Simulated Phone Top Notch & Status Bar */}
            <div className="h-6 bg-stone-900 text-stone-400 text-[10px] px-4 flex items-center justify-between select-none">
              <span>9:41</span>
              <div className="w-20 h-3 bg-black rounded-full" />
              <span>100% 5G</span>
            </div>

            {/* Standalone HTML Iframe */}
            <iframe
              key={simKey}
              src="/SCAVENGER_Standalone_App.html"
              title="SCAVENGER Standalone APK Simulator"
              className="w-full flex-1 border-0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
            />
          </div>
        </div>
      </div>

      {/* Creator Briefing Modal */}
      <CreatorCapabilityBriefingModal
        isOpen={creatorModalOpen}
        onClose={() => setCreatorModalOpen(false)}
        installedPacks={installedPacks}
        activeCase={activeCase}
      />
    </div>
  );
};

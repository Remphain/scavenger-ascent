import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clipboard,
  Download,
  ExternalLink,
  FileJson,
  Globe,
  Info,
  QrCode,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { TabKey } from '../types/investigation.ts';
import {
  fetchDistributionManifest,
  recordDistributionScanApi,
  resetDistributionAnalyticsApi,
  saveDistributionConfig,
  type DistributionManifestResponse,
} from '../lib/api.ts';
import { downloadStandaloneApkHtml, getShareableAppUrl } from '../lib/apkHtmlExport.ts';
import {
  downloadQrPng,
  downloadQrSvg,
  renderQrSvg,
  type QrEcLevel,
} from '../lib/qrGenerator.ts';
import { STARTER_PACK_EXAMPLES } from '../lib/declarativePacks.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface QrDistributionTabProps {
  onNavigate: (tab: TabKey) => void;
  onRecordAuditNote: (note: string) => void;
}

const SOURCE_PRESETS = ['qr-main', 'field-card', 'newsroom', 'workshop', 'print-brief'];

export const QrDistributionTab: React.FC<QrDistributionTabProps> = ({
  onNavigate,
  onRecordAuditNote,
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    updateAvailable,
    install,
    checkForUpdate,
    applyUpdate,
  } = usePWAInstall();

  const defaultPublicUrl = useMemo(() => getShareableAppUrl() || 'https://scavenger.local', []);
  const [manifest, setManifest] = useState<DistributionManifestResponse | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  // QR Controls
  const [useRedirectEndpoint, setUseRedirectEndpoint] = useState(false);
  const [includeSourceTag, setIncludeSourceTag] = useState(true);
  const [sourceTag, setSourceTag] = useState('qr-main');
  const [ecLevel, setEcLevel] = useState<QrEcLevel>('M');
  const [regenNonce, setRegenNonce] = useState(0);

  // Editable Config Form
  const [permanentBaseUrl, setPermanentBaseUrl] = useState('');
  const [redirectMode, setRedirectMode] = useState<'web-app' | 'custom-url'>('web-app');
  const [redirectTargetUrl, setRedirectTargetUrl] = useState('');
  const [releaseVersion, setReleaseVersion] = useState('10.1.0-scavenger');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [trackingEnabled, setTrackingEnabled] = useState(true);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);
  const [checkingSw, setCheckingSw] = useState(false);

  const loadManifest = async () => {
    setLoadingManifest(true);
    try {
      const data = await fetchDistributionManifest();
      setManifest(data);
      setPermanentBaseUrl(data.config.permanentBaseUrl || '');
      setRedirectMode(data.config.redirectMode || 'web-app');
      setRedirectTargetUrl(data.config.redirectTargetUrl || '');
      setReleaseVersion(data.config.releaseVersion || '10.1.0-scavenger');
      setReleaseNotes(data.config.releaseNotes || '');
      setTrackingEnabled(data.config.trackingEnabled);
      if (data.config.defaultSourceTag) {
        setSourceTag(data.config.defaultSourceTag);
      }
    } catch {
      // Offline / static fallback
    } finally {
      setLoadingManifest(false);
    }
  };

  useEffect(() => {
    void loadManifest();
  }, []);

  const cleanTag = sourceTag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'qr-main';

  const activeBaseUrl = (permanentBaseUrl.trim() || defaultPublicUrl).replace(/\/+$/, '');

  const qrDestinationUrl = useMemo(() => {
    if (useRedirectEndpoint) {
      return `${activeBaseUrl}/r/scavenger?src=${encodeURIComponent(cleanTag)}`;
    }
    return includeSourceTag
      ? `${activeBaseUrl}/?src=${encodeURIComponent(cleanTag)}`
      : activeBaseUrl;
  }, [activeBaseUrl, useRedirectEndpoint, includeSourceTag, cleanTag, regenNonce]);

  const qrSvg = useMemo(() => {
    try {
      return renderQrSvg(qrDestinationUrl, { sizePx: 256, ecLevel });
    } catch {
      return '';
    }
  }, [qrDestinationUrl, ecLevel]);

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      const res = await saveDistributionConfig({
        permanentBaseUrl: permanentBaseUrl.trim(),
        redirectMode,
        redirectTargetUrl: redirectTargetUrl.trim(),
        defaultSourceTag: cleanTag,
        releaseVersion: releaseVersion.trim() || '10.1.0-scavenger',
        releaseNotes: releaseNotes.trim(),
        trackingEnabled,
      });
      setManifest((prev) =>
        prev
          ? { ...prev, config: res.config, apkIntegrity: res.apkIntegrity }
          : null
      );
      setStatusMsg('Saved distribution settings. Permanent QR URL remains unchanged.');
      onRecordAuditNote(`Updated QR distribution config (version ${res.config.releaseVersion}, mode ${res.config.redirectMode})`);
    } catch (err: any) {
      setErrMsg(err?.message || 'Could not update distribution configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrDestinationUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setErrMsg('Clipboard unavailable; copy the URL shown below the QR code.');
    }
  };

  const handleCopySha = async () => {
    const sha = manifest?.apkIntegrity?.sha256;
    if (!sha) return;
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {}
  };

  const handleShareQrUrl = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'SCAVENGER — Investigative Intelligence Platform',
          text: `Open and install SCAVENGER (${releaseVersion}) directly on your phone:`,
          url: qrDestinationUrl,
        });
      } catch {}
    } else {
      await handleCopyUrl();
    }
  };

  const handleCheckSwUpdate = async () => {
    setCheckingSw(true);
    setStatusMsg(null);
    try {
      const found = await checkForUpdate();
      await loadManifest();
      setStatusMsg(
        found
          ? 'A newer SCAVENGER release is staged. Click Reload to Update.'
          : `You are running the latest hosted release (${releaseVersion}).`
      );
    } finally {
      setCheckingSw(false);
    }
  };

  const handleSimulateScan = async () => {
    try {
      const res = await recordDistributionScanApi(cleanTag);
      setManifest((prev) =>
        prev ? { ...prev, config: { ...prev.config, analytics: res.analytics } } : null
      );
      setStatusMsg(
        res.recorded
          ? `Recorded test scan under source "${cleanTag}".`
          : 'Scan analytics are currently paused in settings.'
      );
    } catch {}
  };

  const handleResetAnalytics = async () => {
    try {
      const res = await resetDistributionAnalyticsApi();
      setManifest((prev) => (prev ? { ...prev, config: res.config } : null));
      setStatusMsg('Aggregate scan counters reset.');
    } catch {}
  };

  const handleDownloadQrPackJson = () => {
    const base = STARTER_PACK_EXAMPLES['qr-distribution'];
    const customPack = {
      ...base,
      version: '1.1.0',
      data: {
        ...base.data,
        permanentUrl: activeBaseUrl,
        redirectMode,
        redirectTargetUrl: redirectTargetUrl.trim(),
        defaultSourceTag: cleanTag,
        releaseVersion: releaseVersion.trim() || '10.1.0-scavenger',
        trackingEnabled,
      },
    };
    const blob = new Blob([JSON.stringify(customPack, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'scavenger-qr-distribution-pack.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const analytics = manifest?.config?.analytics;
  const sourceRows = Object.entries(analytics?.bySource || {}).sort((a, b) => b[1] - a[1]);
  const maxSourceCount = Math.max(1, ...sourceRows.map((r) => r[1]));

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Header */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-blue-600" />
              SCAVENGER Regenerative QR Distribution
            </h1>
            <p className="text-xs text-stone-500 dark:text-zinc-400 max-w-2xl">
              Share one permanent QR code pointing to SCAVENGER&apos;s live web application URL. Users scan to open directly in their mobile browser, install to their home screen as a PWA, and receive every future upgrade automatically without ever reprinting the QR code.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={handleDownloadQrPackJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 text-blue-600" />
              Export QR Upgrade Pack (.json)
            </button>
            <button
              onClick={() => onNavigate('upgrades')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:opacity-90 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Upgrade Centre
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2">
          <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
            New to QR sharing? Follow these 3 easy steps:
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-stone-600 dark:text-zinc-300">
            <li className="p-2.5 rounded-md bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
              <strong className="text-stone-900 dark:text-white">1. Open on your phone</strong>
              <div className="mt-0.5">Scan the QR code below with your phone camera.</div>
            </li>
            <li className="p-2.5 rounded-md bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
              <strong className="text-stone-900 dark:text-white">2. Install to home screen</strong>
              <div className="mt-0.5">Tap &ldquo;Add to Home Screen&rdquo; so it opens like a normal app.</div>
            </li>
            <li className="p-2.5 rounded-md bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
              <strong className="text-stone-900 dark:text-white">3. Move your saved work</strong>
              <div className="mt-0.5">
                Use <em>Back up everything</em> in Library to carry your files &amp; cases over.
              </div>
            </li>
          </ol>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
          >
            Open Library backups →
          </button>
        </div>

        {statusMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-md text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-300">
            {errMsg}
          </div>
        )}
      </section>

      {/* Main QR Preview + Mobile PWA / Integrity Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live QR Card */}
        <section className="lg:col-span-5 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4 flex flex-col items-center text-center">
          <div className="w-full flex items-center justify-between text-xs">
            <span className="font-semibold text-stone-800 dark:text-zinc-200">
              Permanent Distribution QR
            </span>
            <span className="font-mono-tabular text-[11px] text-stone-500 dark:text-zinc-400">
              ECC-{ecLevel} · v{releaseVersion}
            </span>
          </div>

          <div
            className="p-4 bg-white rounded-xl border border-stone-200 shadow-sm inline-flex items-center justify-center"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />

          <div className="w-full p-2.5 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md text-[11px] font-mono break-all text-left text-stone-700 dark:text-zinc-300">
            {qrDestinationUrl}
          </div>

          {/* Primary QR Actions */}
          <div className="w-full grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => downloadQrPng(qrDestinationUrl, `scavenger-qr-${cleanTag}.png`, ecLevel)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-700 text-white rounded-md font-semibold hover:bg-blue-800"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>
            <button
              onClick={() => downloadQrSvg(qrDestinationUrl, `scavenger-qr-${cleanTag}.svg`, ecLevel)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-zinc-700 rounded-md font-medium hover:bg-stone-50 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5" />
              Download SVG
            </button>
            <button
              onClick={handleCopyUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-zinc-700 rounded-md font-medium hover:bg-stone-50 dark:hover:bg-zinc-800"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Clipboard className="w-3.5 h-3.5" />}
              {copiedUrl ? 'Copied URL' : 'Copy Link'}
            </button>
            <button
              onClick={handleShareQrUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-zinc-700 rounded-md font-medium hover:bg-stone-50 dark:hover:bg-zinc-800"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share Link
            </button>
          </div>

          {/* QR Controls */}
          <div className="w-full pt-3 border-t border-stone-200 dark:border-zinc-800 space-y-3 text-left text-xs">
            <div>
              <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                Distribution Source Label
              </label>
              <div className="flex gap-2">
                <input
                  value={sourceTag}
                  onChange={(e) => setSourceTag(e.target.value)}
                  placeholder="e.g., field-card"
                  className="flex-1 px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                />
                <button
                  onClick={() => setRegenNonce((n) => n + 1)}
                  title="Regenerate QR matrix"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {SOURCE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setSourceTag(preset)}
                    className={`px-2 py-0.5 text-[11px] rounded border ${
                      cleanTag === preset
                        ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                        : 'border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">Error Correction</label>
                <select
                  value={ecLevel}
                  onChange={(e) => setEcLevel(e.target.value as QrEcLevel)}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="M">M (15% standard)</option>
                  <option value="Q">Q (25% resilient)</option>
                  <option value="H">H (30% print/outdoor)</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">QR Target Mode</label>
                <select
                  value={useRedirectEndpoint ? 'redirect' : 'direct'}
                  onChange={(e) => setUseRedirectEndpoint(e.target.value === 'redirect')}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="direct">Direct Web-App URL</option>
                  <option value="redirect">Dynamic /r/scavenger</option>
                </select>
              </div>
            </div>

            {!useRedirectEndpoint && (
              <label className="flex items-center gap-2 cursor-pointer text-stone-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={includeSourceTag}
                  onChange={(e) => setIncludeSourceTag(e.target.checked)}
                />
                <span>Append ?src={cleanTag} for scan source counts</span>
              </label>
            )}
          </div>
        </section>

        {/* Right: Mobile PWA Install, Release Awareness & Dynamic Redirect Config */}
        <div className="lg:col-span-7 space-y-6">
          {/* Release & PWA Installation Card */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                Mobile Browser Access, PWA Install & Release Integrity
              </h2>
              <button
                onClick={handleCheckSwUpdate}
                disabled={checkingSw}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                <RefreshCw className={`w-3 h-3 ${checkingSw ? 'animate-spin' : ''}`} />
                Check for Updates
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
                <div className="text-stone-500 dark:text-zinc-400">Active Release</div>
                <div className="font-semibold text-stone-900 dark:text-zinc-100 mt-0.5 font-mono-tabular">
                  {manifest?.config?.releaseVersion || releaseVersion}
                </div>
              </div>
              <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
                <div className="text-stone-500 dark:text-zinc-400">PWA Mode</div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {isInstalled ? 'Installed Standalone' : 'Browser + Add to Home Screen'}
                </div>
              </div>
              <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
                <div className="text-stone-500 dark:text-zinc-400">Auto-Update</div>
                <div className="font-semibold text-stone-900 dark:text-zinc-100 mt-0.5">
                  {updateAvailable ? 'Update Staged' : 'Current (No QR Reprint)'}
                </div>
              </div>
            </div>

            {/* Install & APK Integrity Row */}
            <div className="flex flex-wrap gap-2.5 text-xs">
              {updateAvailable && (
                <button
                  onClick={applyUpdate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white rounded-md font-semibold hover:bg-emerald-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload to Apply Hosted Update
                </button>
              )}
              {isInstallable && !isInstalled && (
                <button
                  onClick={() => install()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 text-white rounded-md font-semibold hover:bg-blue-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Add SCAVENGER to Home Screen
                </button>
              )}
              <a
                href={qrDestinationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 dark:border-zinc-700 rounded-md font-medium hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open QR Destination
              </a>
              <button
                onClick={() => downloadStandaloneApkHtml('index.html')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 dark:border-zinc-700 rounded-md font-medium hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                Download Verified APK HTML (index.html)
              </button>
            </div>

            {/* SHA-256 Integrity Block */}
            <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Standalone Android Package Integrity (SHA-256)
                </span>
                {manifest?.apkIntegrity?.sha256 && (
                  <button
                    onClick={handleCopySha}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    {copiedSha ? <Check className="w-3 h-3" /> : <Clipboard className="w-3 h-3" />}
                    {copiedSha ? 'Copied Hash' : 'Copy Checksum'}
                  </button>
                )}
              </div>
              <div className="font-mono text-[11px] break-all text-stone-600 dark:text-zinc-400">
                {loadingManifest
                  ? 'Computing live package checksum...'
                  : manifest?.apkIntegrity?.sha256 || 'Available when connected to SCAVENGER server.'}
              </div>
              {manifest?.apkIntegrity?.sizeBytes ? (
                <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                  Approved package: <code>{manifest.apkIntegrity.filename}</code> ·{' '}
                  {(manifest.apkIntegrity.sizeBytes / 1024).toFixed(1)} KB
                </div>
              ) : null}
            </div>

            {/* New User Mobile Guide */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1">
                <div className="font-semibold text-stone-800 dark:text-zinc-200">
                  Android Mobile Browser (Chrome / Edge)
                </div>
                <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
                  1. Scan QR with the camera to open SCAVENGER instantly.<br />
                  2. Tap <strong>Install SCAVENGER</strong> or browser menu &rarr; <strong>Add to Home screen</strong>.<br />
                  3. Hosted updates sync automatically via service worker.
                </p>
              </div>
              <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1">
                <div className="font-semibold text-stone-800 dark:text-zinc-200">
                  {isIOS ? 'iPhone / iPad (Safari — Active Device)' : 'iPhone / iPad (Safari) & Offline APK'}
                </div>
                <p className="text-stone-600 dark:text-zinc-400 leading-relaxed">
                  1. Scan QR to open in Safari.<br />
                  2. Tap <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>.<br />
                  3. Or wrap verified <code>index.html</code> into a standalone Android APK.
                </p>
              </div>
            </div>
          </section>

          {/* Dynamic Redirect & Distribution Configurator */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-600" />
              Permanent Destination, Dynamic Redirect & Release Settings
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                  Permanent Hosted Web-App URL (leave blank for current live URL)
                </label>
                <input
                  value={permanentBaseUrl}
                  onChange={(e) => setPermanentBaseUrl(e.target.value)}
                  placeholder={defaultPublicUrl}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                  Approved Release Version Label
                </label>
                <input
                  value={releaseVersion}
                  onChange={(e) => setReleaseVersion(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                  Dynamic /r/scavenger Redirect Target
                </label>
                <select
                  value={redirectMode}
                  onChange={(e) => setRedirectMode(e.target.value as 'web-app' | 'custom-url')}
                  className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  <option value="web-app">Live Hosted SCAVENGER Web App (Zero Extra Hosting)</option>
                  <option value="custom-url">Custom HTTPS Release / Domain URL</option>
                </select>
              </div>
              {redirectMode === 'custom-url' && (
                <div>
                  <label className="block text-stone-500 dark:text-zinc-400 mb-1">
                    Custom Redirect Destination (https://...)
                  </label>
                  <input
                    value={redirectTargetUrl}
                    onChange={(e) => setRedirectTargetUrl(e.target.value)}
                    placeholder="https://scavenger.example.org"
                    className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md font-mono"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-stone-500 dark:text-zinc-400 mb-1">Release Notes</label>
              <textarea
                rows={2}
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={trackingEnabled}
                  onChange={(e) => setTrackingEnabled(e.target.checked)}
                />
                <span>Enable privacy-safe aggregate scan counts (zero IPs/cookies)</span>
              </label>

              <button
                disabled={savingConfig}
                onClick={handleSaveConfig}
                className="px-4 py-2 bg-blue-700 text-white rounded-md font-semibold hover:bg-blue-800 disabled:opacity-50"
              >
                {savingConfig ? 'Saving...' : 'Save Distribution Config'}
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom: Optional Privacy-Safe Scan Analytics + Hosting Architecture Note */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Optional Scan Analytics ({analytics?.totalScans ?? 0} total)
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSimulateScan}
                className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                Test Scan
              </button>
              <button
                onClick={handleResetAnalytics}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          </div>

          <p className="text-stone-500 dark:text-zinc-400">
            Privacy guarantee: Only aggregate counts per <code>?src=</code> label and date are stored in <code>data/distribution.json</code>. No IP addresses, device fingerprints, cookies, or personal identifiers are logged.
          </p>

          {sourceRows.length === 0 ? (
            <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded text-stone-500 dark:text-zinc-400">
              No scans recorded yet. Opening the QR link with <code>?src=...</code> or clicking <strong>Test Scan</strong> increments the aggregate counter.
            </div>
          ) : (
            <div className="space-y-2">
              {sourceRows.map(([src, count]) => (
                <div key={src} className="space-y-1">
                  <div className="flex justify-between font-medium text-stone-700 dark:text-zinc-300">
                    <span className="font-mono">{src}</span>
                    <span className="font-mono-tabular">{count}</span>
                  </div>
                  <div className="h-1.5 bg-stone-100 dark:bg-zinc-800 rounded overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded"
                      style={{ width: `${Math.round((count / maxSourceCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
              {analytics?.lastScanAt && (
                <div className="pt-1 text-[11px] text-stone-500 dark:text-zinc-400">
                  Last scan recorded: {new Date(analytics.lastScanAt).toLocaleString()}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
            <Info className="w-4 h-4 text-blue-600" />
            Zero-Extra-Infrastructure Hosting & Update Architecture
          </h2>
          <ul className="space-y-2 text-stone-600 dark:text-zinc-300 leading-relaxed list-disc pl-4">
            <li>
              <strong>No Separate APK Hosting Needed:</strong> The QR points directly to your existing publicly hosted SCAVENGER web-app URL (<code>{defaultPublicUrl}</code>). Anyone scanning immediately loads the live interface on mobile.
            </li>
            <li>
              <strong>Instant Updates Without Reprinting:</strong> Deploying an update to the hosted web app (or installing a JSON Upgrade Pack) updates users via PWA service-worker refresh while the printed QR code stays permanent.
            </li>
            <li>
              <strong>Optional Dynamic Redirect:</strong> Using <code>/r/scavenger</code> lets you re-route printed QR codes to a custom domain later from Distribution Config without touching any printed materials.
            </li>
            <li>
              <strong>Offline Android APK Ready:</strong> For air-gapped field kits, download the verified <code>index.html</code> above and check its SHA-256 hash against this manifest before wrapping into an APK.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};

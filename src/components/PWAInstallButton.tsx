import React, { useState } from 'react';
import { Download, ExternalLink, FileCode2, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { downloadApkLauncherHtml } from '../lib/apkHtmlExport.ts';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, updateAvailable, install, applyUpdate } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  return (
    <>
      {updateAvailable && (
        <button
          onClick={applyUpdate}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 transition-colors whitespace-nowrap mb-2"
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          Update Ready — Reload
        </button>
      )}

      {!isInstalled && (
        <button
          onClick={async () => {
            if (isInstallable) {
              await install();
            } else {
              setShowGuide(true);
            }
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          {isIOS ? 'Add to Home Screen' : 'Install SCAVENGER'}
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-6 space-y-4">
            <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              {isIOS ? 'Add SCAVENGER on iPhone / iPad' : 'Install SCAVENGER on Device'}
            </h3>
            {isIOS ? (
              <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
                1. Open the SCAVENGER web URL directly in Safari (outside any preview frame).
                <br />
                2. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                <br />
                3. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
                <p>
                  On mobile Chrome or Edge, tap your browser menu and select{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
                <p>
                  For offline Android APK builds, download the self-contained{' '}
                  <code>index.html</code> below and wrap it in any HTML-to-APK shell.
                </p>
              </div>
            )}
            <div className="flex flex-col gap-2 pt-1">
              <a
                href="/SCAVENGER_Standalone_App.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Standalone SCAVENGER HTML
              </a>
              <button
                type="button"
                onClick={downloadApkLauncherHtml}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-500 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/40"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                Download index.html (Standalone APK)
              </button>
              <button
                onClick={() => setShowGuide(false)}
                className="w-full py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const { isOnline, isChecking, recheck } = useOnlineStatus();
  if (isOnline) return null;

  return (
    <button
      type="button"
      onClick={recheck}
      role="status"
      aria-live="polite"
      title="Tap to re-check internet connection"
      className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 text-[11px] font-medium text-amber-900 dark:text-amber-200 whitespace-nowrap shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
    >
      {isChecking ? (
        <RefreshCw className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400 animate-spin" />
      ) : (
        <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
      )}
      <span className="hidden sm:inline">
        {isChecking ? 'Checking...' : 'Offline · Tap to retry'}
      </span>
      <span className="sm:hidden">{isChecking ? 'Checking...' : 'Offline'}</span>
    </button>
  );
};

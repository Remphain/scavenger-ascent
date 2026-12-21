import { useEffect, useState } from 'react';
import { recordDistributionScanApi } from '../lib/api.ts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [qrSourceTag, setQrSourceTag] = useState<string | null>(null);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    // Detect QR code arrival (?dist=qr or ?src=...) and log optional aggregate scan once per session
    try {
      const params = new URLSearchParams(window.location.search);
      const srcParam = params.get('src');
      const distParam = params.get('dist');
      if (distParam === 'qr' || srcParam) {
        const tag = (srcParam || 'qr-direct').slice(0, 40);
        setQrSourceTag(tag);
        const key = `scavenger_qr_recorded_${tag}`;
        if (sessionStorage.getItem(key) !== '1') {
          sessionStorage.setItem(key, '1');
          recordDistributionScanApi(tag).catch(() => {});
        }
      }
    } catch {
      // Ignore URL parsing issues
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Monitor PWA service worker updates so new hosted releases arrive without a new QR code
    let swReg: ServiceWorkerRegistration | undefined;
    try {
      const sw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
      if (sw && typeof sw.getRegistration === 'function') {
        sw.getRegistration()
          .then((reg) => {
            if (!reg) return;
            swReg = reg;
            if (reg.waiting) {
              setWaitingWorker(reg.waiting);
              setUpdateAvailable(true);
            }
            reg.addEventListener('updatefound', () => {
              const nw = reg.installing;
              if (!nw) return;
              nw.addEventListener('statechange', () => {
                if (nw.state === 'installed' && sw.controller) {
                  setWaitingWorker(nw);
                  setUpdateAvailable(true);
                }
              });
            });
          })
          .catch(() => {});
      }
    } catch {
      // Service worker disabled in sandboxed/restricted WebView
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      void swReg;
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const checkForUpdate = async (): Promise<boolean> => {
    try {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
      const sw = navigator.serviceWorker;
      if (!sw || typeof sw.getRegistration !== 'function') return false;
      const reg = await sw.getRegistration();
      if (!reg) return false;
      await reg.update();
      if (reg.waiting) {
        setWaitingWorker(reg.waiting);
        setUpdateAvailable(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const applyUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    updateAvailable,
    qrSourceTag,
    install,
    checkForUpdate,
    applyUpdate,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined') {
      return navigator.onLine !== false;
    }
    return true;
  });

  useEffect(() => {
    let mounted = true;

    const checkReachability = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (mounted) setIsOnline(false);
        return;
      }

      // Check server health endpoint with timestamp to bypass all caches
      try {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = setTimeout(() => controller?.abort(), 3000);
        const res = await fetch(`/api/health?_t=${Date.now()}`, {
          method: 'HEAD',
          cache: 'no-store',
          signal: controller?.signal,
        }).catch(() => null);
        clearTimeout(timer);
        if (res && res.ok) {
          if (mounted) setIsOnline(true);
          return;
        }
      } catch {
        // ignore
      }

      // In standalone/static single-file mode without Express backend, probe public DNS over HTTPS
      try {
        const controller2 = typeof AbortController === 'function' ? new AbortController() : null;
        const timer2 = setTimeout(() => controller2?.abort(), 3000);
        const res2 = await fetch('https://cloudflare-dns.com/dns-query?name=cloudflare.com&type=A', {
          method: 'GET',
          headers: { accept: 'application/dns-json' },
          cache: 'no-store',
          signal: controller2?.signal,
        }).catch(() => null);
        clearTimeout(timer2);
        if (res2 && res2.ok) {
          if (mounted) setIsOnline(true);
          return;
        }
      } catch {
        // ignore
      }

      // If network requests failed and navigator says offline or requests failed completely
      if (mounted) {
        setIsOnline(false);
      }
    };

    void checkReachability();

    const onOnline = () => {
      void checkReachability();
    };
    const onOffline = () => {
      if (mounted) setIsOnline(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const interval = setInterval(() => {
      void checkReachability();
    }, 20000);

    return () => {
      mounted = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(interval);
    };
  }, []);

  return isOnline;
}

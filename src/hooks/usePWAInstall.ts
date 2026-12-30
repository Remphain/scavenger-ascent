import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [isChecking, setIsChecking] = useState(false);

  const checkReachabilityRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    let mounted = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const scheduleNext = (online: boolean) => {
      if (!mounted) return;
      if (retryTimer) clearTimeout(retryTimer);
      // Poll faster while offline so switching Wi-Fi ON recovers in seconds, not 20+ seconds
      retryTimer = setTimeout(() => {
        void checkReachability();
      }, online ? 25000 : 4000);
    };

    const probeWithTimeout = async (url: string, init: RequestInit, timeoutMs = 4500) => {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => controller?.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          ...init,
          cache: 'no-store',
          signal: controller?.signal,
        });
        return res;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    const checkReachability = async () => {
      if (inFlight) return;
      inFlight = true;
      if (mounted) setIsChecking(true);

      let online = false;
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          online = false;
          return;
        }

        // 1. Primary: same-origin GET /api/health (more reliable than HEAD behind mobile proxies/CDNs)
        const healthRes = await probeWithTimeout(`/api/health?_t=${Date.now()}`, {
          method: 'GET',
          headers: { accept: 'application/json' },
        });
        if (healthRes && healthRes.ok) {
          online = true;
          return;
        }

        // 2. Fallback: Cloudflare DNS-over-HTTPS (works in standalone HTML without backend)
        const dnsRes = await probeWithTimeout(
          'https://cloudflare-dns.com/dns-query?name=cloudflare.com&type=A',
          { method: 'GET', headers: { accept: 'application/dns-json' } },
          4000
        );
        if (dnsRes && dnsRes.ok) {
          online = true;
          return;
        }

        // 3. Fallback: lightweight no-cors connectivity probe (succeeds on Wi-Fi even if DoH/CORS is blocked)
        const pingRes = await probeWithTimeout(
          `https://www.gstatic.com/generate_204?_t=${Date.now()}`,
          { method: 'GET', mode: 'no-cors' },
          4000
        );
        if (pingRes) {
          online = true;
          return;
        }

        // 4. Same-origin fallback if API route returned non-OK (e.g., standalone HTML served over HTTPS)
        if (typeof location !== 'undefined' && location.protocol.startsWith('http')) {
          const selfRes = await probeWithTimeout(
            `${location.pathname}?_ping=${Date.now()}`,
            { method: 'HEAD' },
            3500
          );
          if (selfRes) {
            online = true;
            return;
          }
        }
      } finally {
        inFlight = false;
        if (mounted) {
          setIsOnline(online);
          setIsChecking(false);
          scheduleNext(online);
        }
      }
    };

    checkReachabilityRef.current = checkReachability;
    void checkReachability();

    const onOnline = () => {
      // Wait briefly for Wi-Fi DHCP/routing to settle, then probe immediately
      setTimeout(() => void checkReachability(), 400);
    };
    const onOffline = () => {
      // Don't instantly trust a transient handoff event (Wi-Fi <-> mobile data); verify right away
      setTimeout(() => void checkReachability(), 600);
    };
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkReachability();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    // Listen to Android/Chrome Network Information API when switching Wi-Fi <-> Mobile Data
    const navConn = (navigator as any)?.connection || (navigator as any)?.mozConnection || (navigator as any)?.webkitConnection;
    const onConnChange = () => {
      setTimeout(() => void checkReachability(), 400);
    };
    if (navConn && typeof navConn.addEventListener === 'function') {
      navConn.addEventListener('change', onConnChange);
    }

    return () => {
      mounted = false;
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      if (navConn && typeof navConn.removeEventListener === 'function') {
        navConn.removeEventListener('change', onConnChange);
      }
    };
  }, []);

  const recheck = useCallback(() => {
    void checkReachabilityRef.current?.();
  }, []);

  return { isOnline, isChecking, recheck };
}

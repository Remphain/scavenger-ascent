import React, { useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../types/investigation.ts';
import { getAndreInformalGreeting, loadUserProfile } from '../lib/userProfile.ts';

interface AndreGuideProps {
  onOpenProfile: () => void;
  onNavigateToPacks: () => void;
  onNavigateToSources: () => void;
  suppressFloating?: boolean;
}

const STEP_KEY = 'andre_step';
const HIDDEN_KEY = 'andre_hidden';
const MINI_POS_KEY = 'andre_mini_pos_v1';
const MINI_SIZE = 38;

function clampPos(x: number, y: number): { x: number; y: number } {
  const maxX = Math.max(8, (typeof window !== 'undefined' ? window.innerWidth : 360) - MINI_SIZE - 8);
  const maxY = Math.max(8, (typeof window !== 'undefined' ? window.innerHeight : 640) - MINI_SIZE - 8);
  return {
    x: Math.max(8, Math.min(maxX, Math.round(x))),
    y: Math.max(8, Math.min(maxY, Math.round(y))),
  };
}

function loadMiniPos(): { x: number; y: number } | null {
  try {
    const raw = safeGet(MINI_POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p?.x === 'number' && typeof p?.y === 'number') {
      return clampPos(p.x, p.y);
    }
    return null;
  } catch {
    return null;
  }
}

function safeGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // ignore in restricted mode
  }
}

function findButtonByText(text: string, exact = false): HTMLElement | null {
  const needle = text.toLowerCase();
  const els = Array.from(document.querySelectorAll<HTMLElement>('button,label,a,[role="button"]'));
  return (
    els.find((el) => {
      const t = (el.innerText || '').trim().toLowerCase();
      return exact ? t === needle : t.startsWith(needle) || (t.includes(needle) && t.length < 64);
    }) || null
  );
}

function bodyHas(text: string): boolean {
  return (document.body.innerText || '').includes(text);
}

export const AndreGuide: React.FC<AndreGuideProps> = ({
  onOpenProfile,
  onNavigateToPacks,
  onNavigateToSources,
  suppressFloating = false,
}) => {
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [step, setStep] = useState<number>(() => parseInt(safeGet(STEP_KEY) || '0', 10) || 0);
  const [hidden, setHidden] = useState<boolean>(() => safeGet(HIDDEN_KEY) !== '0');
  const [cracking, setCracking] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [scansCount, setScansCount] = useState(0);
  const [scansWithDocs, setScansWithDocs] = useState(false);
  const [resultsClosed, setResultsClosed] = useState(false);
  const stepShownAtRef = useRef<number>(Date.now());
  const hlRef = useRef<HTMLElement | null>(null);
  const animatingRef = useRef(false);
  const [miniPos, setMiniPos] = useState<{ x: number; y: number } | null>(() => loadMiniPos());
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const onResize = () => {
      setMiniPos((prev) => (prev ? clampPos(prev.x, prev.y) : prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const TOTAL_STEPS = 6;
  const finished = step >= TOTAL_STEPS;

  useEffect(() => {
    const onProfile = (e: Event) => {
      const detail = (e as CustomEvent<UserProfile>).detail;
      setProfile(detail || loadUserProfile());
    };
    const seen = new Set<string>();
    const onScan = (e: Event) => {
      const detail = (e as CustomEvent<{ name: string; matches?: Array<unknown> }>).detail;
      if (detail?.name) seen.add(detail.name);
      setScansCount(seen.size);
      if (detail?.matches && detail.matches.length > 0) setScansWithDocs(true);
    };
    const onResClosed = () => setResultsClosed(true);

    window.addEventListener('scav-user-profile-changed', onProfile);
    window.addEventListener('scav-scan-completed', onScan);
    window.addEventListener('scav-andre-results-closed', onResClosed);
    return () => {
      window.removeEventListener('scav-user-profile-changed', onProfile);
      window.removeEventListener('scav-scan-completed', onScan);
      window.removeEventListener('scav-andre-results-closed', onResClosed);
    };
  }, []);

  const persist = (nextStep: number, nextHidden: boolean) => {
    safeSet(STEP_KEY, String(nextStep));
    safeSet(HIDDEN_KEY, nextHidden ? '1' : '0');
  };

  const advance = () => {
    if (animatingRef.current) return;
    animatingRef.current = true;
    setCracking(true);
    window.setTimeout(() => {
      setSplitting(true);
      window.setTimeout(() => {
        setCracking(false);
        setSplitting(false);
        setStep((prev) => {
          const next = prev + 1;
          persist(next, false);
          if (next >= TOTAL_STEPS) {
            setToast('All steps done. Tap the A to restart.');
            window.setTimeout(() => setToast(null), 2600);
          }
          return next;
        });
        stepShownAtRef.current = Date.now();
        animatingRef.current = false;
      }, 560);
    }, 340);
  };

  useEffect(() => {
    stepShownAtRef.current = Date.now();
  }, [step]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (hlRef.current) {
        hlRef.current.classList.remove('andre-pulse');
        hlRef.current = null;
      }
      if (finished || hidden || animatingRef.current) return;

      const onPacks = bodyHas('Installed Upgrade Packs');
      let target: HTMLElement | null = null;
      let done = false;

      if (step === 0) {
        target = findButtonByText('settings and more');
        done = onPacks || !!findButtonByText('upgrade centre');
      } else if (step === 1) {
        target = findButtonByText('upgrade centre');
        done = onPacks;
      } else if (step === 2) {
        target = findButtonByText('install scanners bundle') || findButtonByText('import json');
        done = bodyHas('Scan: Commerce');
      } else if (step === 3) {
        target = document.getElementById('andre-scanall');
        done = scansCount >= 3;
      } else if (step === 4) {
        done = resultsClosed;
      } else if (step === 5) {
        target = findButtonByText('ingest', true) || findButtonByText('select folder');
        done = scansWithDocs;
      }

      if (target) {
        target.classList.add('andre-pulse');
        hlRef.current = target;
      }

      if (done && Date.now() - stepShownAtRef.current > 1500) {
        advance();
      }
    }, 500);

    return () => {
      window.clearInterval(interval);
      if (hlRef.current) {
        hlRef.current.classList.remove('andre-pulse');
        hlRef.current = null;
      }
    };
  }, [step, hidden, finished, scansCount, scansWithDocs, resultsClosed]);

  const greeting = getAndreInformalGreeting(profile);

  const stepsContent: Array<{
    body: React.ReactNode;
    action?: { label: string; onClick: () => void };
  }> = [
    {
      body: (
        <>
          <strong>{greeting}</strong>{' '}
          {!profile.preferredName && (
            <>
              Tap <strong>My Name</strong> below so I can greet you properly.{' '}
            </>
          )}
          I&apos;ll show you the way. First tap <strong>Settings and More</strong>.
        </>
      ),
      action: !profile.preferredName
        ? { label: 'My Name & Greeting', onClick: onOpenProfile }
        : { label: 'Open Packs', onClick: onNavigateToPacks },
    },
    {
      body: (
        <>
          Now tap <strong>Upgrade Centre &amp; Packs</strong>.
        </>
      ),
      action: { label: 'Go to Packs', onClick: onNavigateToPacks },
    },
    {
      body: (
        <>
          Add the scanners. Tap <strong>Install Scanners Bundle (11)</strong> or{' '}
          <strong>Import JSON Pack / Bundle</strong> and pick <strong>scav-designation-scanners-bundle</strong>.
        </>
      ),
    },
    {
      body: (
        <>
          Press the green <strong>Scan All</strong> button. I will tick each scanner when it has run.
        </>
      ),
      action: {
        label: 'Scan All now',
        onClick: () => {
          const btn = document.getElementById('andre-scanall');
          if (btn) btn.click();
          else onNavigateToPacks();
        },
      },
    },
    {
      body: (
        <>
          Look at the results. Each scanner shows a tick. Press <strong>Got it</strong> when you have read them.
        </>
      ),
    },
    {
      body: (
        <>
          Last step: add documents. Open <strong>Sources (FORAGER)</strong> to pick a whole folder or ingest sources, then come back and press <strong>Scan All</strong> again to see which faculty each belongs to.
        </>
      ),
      action: { label: 'Open Sources', onClick: onNavigateToSources },
    },
  ];

  const current = stepsContent[step];

  const bubbleInner = current && (
    <>
      <div
        className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center font-bold text-base text-white"
        style={{ background: 'var(--ac, #2962FF)' }}
      >
        A
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-baseline gap-2">
          <strong className="text-sm">Andre</strong>
          <span className="text-[11px] opacity-65">
            Step {step + 1} of {TOTAL_STEPS}
          </span>
        </div>
        <div className="text-xs leading-relaxed mt-1 mb-2">{current.body}</div>
        <div className="flex gap-1.5 mb-2">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <i
              key={i}
              className="h-1.5 w-4 rounded-sm block"
              style={{
                background:
                  i < step
                    ? 'var(--ok, #089981)'
                    : i === step
                    ? 'var(--ac, #2962FF)'
                    : 'var(--bd, #CFD3DC)',
              }}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {current.action && (
            <button
              type="button"
              onClick={current.action.onClick}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white"
              style={{ background: 'var(--ac, #2962FF)' }}
            >
              {current.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={advance}
            className="px-2.5 py-1 rounded-lg text-xs font-medium border"
            style={{ borderColor: 'var(--bd, #CFD3DC)' }}
          >
            I did it
          </button>
          <button
            type="button"
            onClick={() => {
              setHidden(true);
              persist(step, true);
            }}
            className="px-2.5 py-1 rounded-lg text-xs font-medium border"
            style={{ borderColor: 'var(--bd, #CFD3DC)' }}
          >
            Hide
          </button>
        </div>
      </div>
    </>
  );

  if (suppressFloating) return null;

  return (
    <>
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-32 z-50 bg-slate-900 text-white px-4 py-2 rounded-full text-xs shadow-lg">
          {toast}
        </div>
      )}

      {hidden || finished ? (
        <button
          id="andre-mini"
          type="button"
          data-evo-fab="1"
          data-evo-nowrap="1"
          title="Andre Guide (drag to move)"
          aria-label="Open Andre Guide (drag to move)"
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              origX: rect.left,
              origY: rect.top,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const d = dragRef.current;
            if (!d || d.pointerId !== e.pointerId) return;
            const dx = e.clientX - d.startX;
            const dy = e.clientY - d.startY;
            if (Math.abs(dx) + Math.abs(dy) > 6) d.moved = true;
            if (!d.moved) return;
            setMiniPos(clampPos(d.origX + dx, d.origY + dy));
          }}
          onPointerUp={(e) => {
            const d = dragRef.current;
            if (!d || d.pointerId !== e.pointerId) return;
            const wasMoved = d.moved;
            if (wasMoved) {
              const next = clampPos(d.origX + (e.clientX - d.startX), d.origY + (e.clientY - d.startY));
              setMiniPos(next);
              safeSet(MINI_POS_KEY, JSON.stringify(next));
              e.currentTarget.dataset.justDragged = '1';
            }
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onClick={(e) => {
            if (e.currentTarget.dataset.justDragged === '1') {
              delete e.currentTarget.dataset.justDragged;
              return;
            }
            const nextStep = finished ? 0 : step;
            setStep(nextStep);
            setHidden(false);
            persist(nextStep, false);
            stepShownAtRef.current = Date.now();
          }}
          className="fixed z-40 w-[38px] h-[38px] rounded-full text-white font-bold text-sm shadow-md flex items-center justify-center opacity-65 hover:opacity-100 active:opacity-100 transition-opacity touch-none select-none cursor-grab active:cursor-grabbing"
          style={
            miniPos
              ? { background: 'var(--ac, #2962FF)', left: `${miniPos.x}px`, top: `${miniPos.y}px` }
              : { background: 'var(--ac, #2962FF)', left: '12px', bottom: '16px' }
          }
        >
          A
        </button>
      ) : (
        <div className="fixed left-2.5 right-2.5 bottom-3 z-40 max-w-[560px] mx-auto pointer-events-none">
          {/* Main bubble */}
          <div
            id="andre-bubble"
            className={`relative pointer-events-auto flex gap-2.5 p-3 rounded-2xl border-2 shadow-2xl transition-opacity ${
              !splitting ? 'andre-pop' : 'invisible'
            }`}
            style={{
              background: 'var(--card, #FFFFFF)',
              color: 'var(--fg, #141518)',
              borderColor: 'var(--ac, #2962FF)',
            }}
          >
            {bubbleInner}
            {cracking && (
              <svg
                className="andre-crack absolute inset-0 w-full h-full pointer-events-none rounded-2xl"
                viewBox="0 0 100 40"
                preserveAspectRatio="none"
              >
                <path d="M50 0 L46 9 L54 16 L47 25 L53 32 L49 40" />
                <path d="M46 9 L36 13 M54 16 L65 19 M47 25 L38 30" />
              </svg>
            )}
          </div>

          {/* Two falling jagged halves during split transition */}
          {splitting && (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-0 flex gap-2.5 p-3 rounded-2xl border-2 shadow-2xl transition-all duration-500 ease-in"
                style={{
                  background: 'var(--card, #FFFFFF)',
                  color: 'var(--fg, #141518)',
                  borderColor: 'var(--ac, #2962FF)',
                  clipPath:
                    'polygon(0 0,52% 0,46% 22%,54% 40%,47% 62%,53% 80%,49% 100%,0 100%)',
                  transform: 'translate(-70px, 110px) rotate(-14deg)',
                  opacity: 0,
                }}
              >
                {bubbleInner}
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 flex gap-2.5 p-3 rounded-2xl border-2 shadow-2xl transition-all duration-500 ease-in"
                style={{
                  background: 'var(--card, #FFFFFF)',
                  color: 'var(--fg, #141518)',
                  borderColor: 'var(--ac, #2962FF)',
                  clipPath:
                    'polygon(52% 0,100% 0,100% 100%,49% 100%,53% 80%,47% 62%,54% 40%,46% 22%)',
                  transform: 'translate(70px, 130px) rotate(12deg)',
                  opacity: 0,
                }}
              >
                {bubbleInner}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};

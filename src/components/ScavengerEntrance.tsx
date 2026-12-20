import React, { useEffect, useRef, useState } from 'react';

interface ScavengerEntranceProps {
  open: boolean;
  onComplete: () => void;
  brandName?: string;
  subtitleLine?: string;
  crestLetter?: 'C' | 'P';
}

interface Particle {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  phase: number;
  delay: number;
}

const COLORS = ['#F59E0B', '#D97706', '#60A5FA', '#2DD4BF', '#FDE68A', '#E2E8F0'];

function buildFeatherAndPanopticTargets(
  cx: number,
  cy: number,
  scale: number,
  crestLetter: 'C' | 'P' = 'P'
) {
  const pts: Array<{ x: number; y: number; color: string; size: number }> = [];

  // 1. Calligraphic Feather Quill Spine (curved diagonal rachis) & asymmetric barbs
  const steps = 110;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = nib tip (bottom-left), 1 = plume crown (top-right)
    const sx = cx + (-72 + t * 150) * scale;
    const sy = cy + (68 - t * 145 - Math.sin(t * Math.PI) * 14) * scale;

    // Rachis shaft particle
    pts.push({
      x: sx,
      y: sy,
      color: t < 0.25 ? '#FDE68A' : '#F59E0B',
      size: (1.5 + (1 - t) * 1.1) * Math.max(0.85, scale * 0.8),
    });

    // Plume barbs emerge along t in [0.18, 0.96]
    if (t > 0.18 && t < 0.96) {
      const envelope = Math.sin(((t - 0.18) / 0.78) * Math.PI);
      const upperLen = (18 + envelope * 46) * scale;
      const lowerLen = (10 + envelope * 26) * scale;
      const notch = Math.abs(t - 0.62) < 0.035 ? 0.45 : 1; // subtle natural feather split

      const barbCount = 4;
      for (let b = 1; b <= barbCount; b++) {
        const bt = b / barbCount;
        // Upper vane (gold/ivory)
        pts.push({
          x: sx - bt * upperLen * 0.62 * notch,
          y: sy - bt * upperLen * 0.56 * notch,
          color: bt > 0.7 ? '#FDE68A' : '#F59E0B',
          size: (1.15 + (1 - bt) * 0.7) * Math.max(0.85, scale * 0.8),
        });
        // Lower vane (teal/cobalt accent)
        pts.push({
          x: sx + bt * lowerLen * 0.68 * notch,
          y: sy + bt * lowerLen * 0.48 * notch,
          color: bt > 0.6 ? '#60A5FA' : '#2DD4BF',
          size: (1.1 + (1 - bt) * 0.65) * Math.max(0.85, scale * 0.8),
        });
      }
    }
  }

  // 2. Monogram crest nested behind/beside the plume ('P' for PANOPTIC or 'C' for CORVUS)
  if (crestLetter === 'C') {
    const r = 50 * scale;
    const cCx = cx - 4 * scale;
    const cCy = cy - 4 * scale;
    for (let i = 0; i <= 75; i++) {
      const angle = 0.65 + (i / 75) * (Math.PI * 2 - 1.3);
      pts.push({
        x: cCx + Math.cos(angle) * r,
        y: cCy + Math.sin(angle) * r,
        color: i % 3 === 0 ? '#2DD4BF' : '#60A5FA',
        size: 1.75 * Math.max(0.85, scale * 0.8),
      });
    }
  } else {
    const px = cx - 44 * scale;
    const pyTop = cy - 64 * scale;
    const pyBot = cy + 56 * scale;

    for (let i = 0; i <= 34; i++) {
      const t = i / 34;
      pts.push({
        x: px,
        y: pyTop + t * (pyBot - pyTop),
        color: '#60A5FA',
        size: 1.8 * Math.max(0.85, scale * 0.8),
      });
    }
    const rx = 40 * scale;
    const ry = 31 * scale;
    const arcCy = pyTop + ry;
    for (let i = 0; i <= 40; i++) {
      const angle = -Math.PI / 2 + (i / 40) * Math.PI;
      pts.push({
        x: px + Math.cos(angle) * rx,
        y: arcCy + Math.sin(angle) * ry,
        color: i % 3 === 0 ? '#2DD4BF' : '#60A5FA',
        size: 1.65 * Math.max(0.85, scale * 0.8),
      });
    }
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      pts.push({ x: px + t * (rx * 0.35), y: pyTop, color: '#93C5FD', size: 1.4 });
      pts.push({ x: px + t * (rx * 0.35), y: arcCy + ry, color: '#93C5FD', size: 1.4 });
    }
  }

  // Halo motes around the crest for dispersion richness
  for (let i = 0; i < 65; i++) {
    const a = (i / 65) * Math.PI * 2;
    const rad = (76 + (i % 5) * 14) * scale;
    pts.push({
      x: cx + Math.cos(a) * rad,
      y: cy + Math.sin(a) * rad,
      color: COLORS[i % COLORS.length],
      size: 1.2 + (i % 3) * 0.4,
    });
  }

  return pts;
}

export const ScavengerEntrance: React.FC<ScavengerEntranceProps> = ({
  open,
  onComplete,
  brandName = 'SCAVENGER',
  subtitleLine = 'ASCENT · PANOPTIC · SCAV',
  crestLetter = 'P',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'coalesce' | 'disperse' | 'done'>('coalesce');
  const [veilOpacity, setVeilOpacity] = useState<number>(1);
  const dismissedRef = useRef(false);

  const triggerDismiss = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setPhase('disperse');
    setVeilOpacity(0);
    window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 520);
  };

  useEffect(() => {
    if (!open) return;
    dismissedRef.current = false;
    setPhase('coalesce');
    setVeilOpacity(1);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      dismissedRef.current = true;
      setVeilOpacity(0);
      setPhase('done');
      onComplete();
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerDismiss();
      }
    };
    window.addEventListener('keydown', onKey);

    const canvas = canvasRef.current;
    if (!canvas) {
      const t = window.setTimeout(triggerDismiss, 1400);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener('keydown', onKey);
      };
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const cx = width / 2;
    const cy = height / 2 - 22;
    const scale = Math.max(0.75, Math.min(1.25, Math.min(width, height) / 680));
    const targets = buildFeatherAndPanopticTargets(cx, cy, scale, crestLetter);

    const particles: Particle[] = targets.map((t, idx) => {
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const dist = 120 + (idx % 9) * 38;
      const dx = t.x - cx;
      const dy = t.y - cy;
      const mag = Math.hypot(dx, dy) || 1;
      const speed = 2.6 + (idx % 7) * 0.75;
      return {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        homeX: t.x,
        homeY: t.y,
        vx: (dx / mag) * speed + Math.cos(angle) * 1.1,
        vy: (dy / mag) * speed + Math.sin(angle) * 1.1 - 0.35,
        size: t.size,
        alpha: 0.92,
        color: t.color,
        phase: idx * 0.17,
        delay: (idx % 20) * 10,
      };
    });

    const startTime = performance.now();
    // Star animation lasts over 7 seconds total: 2.8s constellation assemble + 4.4s majestic star dispersion
    const DISPERSE_AT = 2800;
    const END_AT = 7200;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      const isDispersing = dismissedRef.current || elapsed >= DISPERSE_AT;
      if (elapsed >= DISPERSE_AT && !dismissedRef.current) {
        setPhase('disperse');
        const dispProgress = Math.min(1, (elapsed - DISPERSE_AT) / (END_AT - DISPERSE_AT));
        setVeilOpacity(Math.max(0, 1 - Math.pow(dispProgress, 1.5) * 1.05));
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += 0.045;
        const twinkle = 0.8 + Math.sin(p.phase) * 0.22;

        if (!isDispersing) {
          const ease = 0.085;
          p.x += (p.homeX - p.x) * ease;
          p.y += (p.homeY - p.y) * ease;
          p.alpha = Math.min(1, 0.2 + (elapsed / 600) * 0.8);
        } else {
          // Graceful cosmic drift allowing stars to be visibly tracked across the entire screen
          p.x += p.vx * 0.65;
          p.y += p.vy * 0.65;
          p.vx *= 0.995;
          p.vy *= 0.995;
          const dispFraction = Math.min(1, Math.max(0, (elapsed - DISPERSE_AT) / (END_AT - DISPERSE_AT)));
          // Smooth power curve so stars stay visible and brilliant well past the 5-second mark
          p.alpha = Math.max(0, (1 - Math.pow(dispFraction, 1.25)) * 0.92);
        }

        const currentAlpha = p.alpha * twinkle;
        if (currentAlpha <= 0.01) continue;

        ctx.globalAlpha = currentAlpha;
        ctx.fillStyle = p.color;

        // Draw star core
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (isDispersing ? 1.1 : 1.0), 0, Math.PI * 2);
        ctx.fill();

        // For larger accented star motes, render a 4-point radiant star glint
        if (p.size >= 1.25 && currentAlpha > 0.2) {
          const glintLen = p.size * (isDispersing ? 2.6 : 2.0) * twinkle;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x - glintLen, p.y);
          ctx.lineTo(p.x + glintLen, p.y);
          ctx.moveTo(p.x, p.y - glintLen);
          ctx.lineTo(p.x, p.y + glintLen);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      if (elapsed >= END_AT && !dismissedRef.current) {
        dismissedRef.current = true;
        setPhase('done');
        onComplete();
        return;
      }

      if (!(dismissedRef.current && particles.every((p) => p.alpha <= 0.015))) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  if (!open || phase === 'done') return null;

  return (
    <div
      role="dialog"
      aria-label="SCAVENGER Entrance Animation"
      onClick={triggerDismiss}
      style={{
        opacity: veilOpacity,
        transition: 'opacity 520ms cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: phase === 'disperse' ? 'none' : 'auto',
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-end pb-14 bg-[#0B0E14]/92 backdrop-blur-[2px] cursor-pointer select-none"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Crisp wordmark anchored beneath the feather + PANOPTIC P visual crest */}
      <div
        className="relative z-10 text-center space-y-2 px-6"
        style={{
          transform: phase === 'disperse' ? 'translateY(10px) scale(0.98)' : 'translateY(0)',
          transition: 'transform 500ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div className="font-display text-3xl sm:text-4xl font-semibold tracking-[0.14em] text-stone-100">
          {brandName}
        </div>
        <div className="text-xs tracking-[0.22em] text-stone-400 uppercase">
          {subtitleLine}
        </div>
        <div className="pt-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerDismiss();
            }}
            className="px-4 py-1.5 text-xs font-medium text-stone-200 border border-stone-700/80 bg-stone-900/70 hover:bg-stone-800 rounded-md transition-colors"
          >
            Enter Workspace
          </button>
        </div>
      </div>
    </div>
  );
};

export const DispersedParticlesBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const motes = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 197) % 100) * (width / 100),
      y: ((i * 131) % 100) * (height / 100),
      vx: ((i % 2 === 0 ? 1 : -1) * (0.12 + (i % 5) * 0.04)),
      vy: ((i % 3 === 0 ? -1 : 1) * (0.09 + (i % 4) * 0.03)),
      r: 1 + (i % 3) * 0.55,
      color: COLORS[i % COLORS.length],
      alpha: 0.14 + (i % 4) * 0.04,
    }));

    let raf = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;
        if (m.y < -10) m.y = height + 10;
        if (m.y > height + 10) m.y = -10;
        ctx.globalAlpha = m.alpha;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none w-full h-full"
    />
  );
};

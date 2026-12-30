import React, { useEffect, useRef, useState } from 'react';

export interface InterfaceCrestConfig {
  letter: string;
  motif: string;
  accent: string;
}

export const DEFAULT_INTERFACE_CRESTS: Record<string, InterfaceCrestConfig> = {
  overview: { letter: 'C', motif: 'CORVUS Unified Desk', accent: '#2962FF' },
  sources: { letter: 'F', motif: 'FORAGER · Multi-Source Scavenging', accent: '#089981' },
  evidence: { letter: 'S', motif: 'SCAV 10 · Evidence & Graph', accent: '#2962FF' },
  chronology: { letter: 'P', motif: 'PANOPTIC · Chronology & Squeeze', accent: '#D97706' },
  report: { letter: 'R', motif: 'Unbiased Investigative Report', accent: '#2563EB' },
  narrative: { letter: 'N', motif: 'ASCENT · Narrative & Omission', accent: '#0D9488' },
  globe: { letter: 'G', motif: 'ASCENT · Global Interests Globe', accent: '#089981' },
  wit: { letter: 'W', motif: 'WIT Engine · Reasoning Challenge', accent: '#7C3AED' },
  picture_finder: { letter: 'I', motif: 'Picture & Source Verifier', accent: '#0284C7' },
  photo_studio: { letter: 'S', motif: 'Photo Studio · Develop & Layers', accent: '#E11D48' },
  audio: { letter: 'A', motif: 'Audio Intelligence Capture', accent: '#EA580C' },
  adre: { letter: 'E', motif: 'ADRE · Forage, Tutor & Chat', accent: '#0D9488' },
  audit: { letter: 'V', motif: 'Audit Ledger & Schema', accent: '#64748B' },
  upgrades: { letter: 'U', motif: 'JSON Upgrades & AI Handoff', accent: '#2962FF' },
  qr_distribution: { letter: 'Q', motif: 'Regenerative QR Distribution', accent: '#059669' },
  apk: { letter: 'D', motif: 'Android APK & HTML Builder', accent: '#4F46E5' },
};

const LETTER_STROKES: Record<string, Array<Array<[number, number]>>> = {
  A: [[[0.18, 0.88], [0.5, 0.14], [0.82, 0.88]], [[0.3, 0.62], [0.7, 0.62]]],
  B: [[[0.24, 0.14], [0.24, 0.86]], [[0.24, 0.14], [0.64, 0.14], [0.74, 0.3], [0.64, 0.48], [0.24, 0.48]], [[0.24, 0.48], [0.68, 0.48], [0.78, 0.68], [0.68, 0.86], [0.24, 0.86]]],
  C: [[[0.78, 0.24], [0.58, 0.14], [0.34, 0.2], [0.22, 0.5], [0.34, 0.8], [0.58, 0.86], [0.78, 0.74]]],
  D: [[[0.24, 0.14], [0.24, 0.86]], [[0.24, 0.14], [0.6, 0.18], [0.78, 0.5], [0.6, 0.82], [0.24, 0.86]]],
  E: [[[0.74, 0.14], [0.26, 0.14], [0.26, 0.86], [0.74, 0.86]], [[0.26, 0.5], [0.64, 0.5]]],
  F: [[[0.74, 0.14], [0.26, 0.14], [0.26, 0.86]], [[0.26, 0.5], [0.64, 0.5]]],
  G: [[[0.76, 0.24], [0.56, 0.14], [0.32, 0.22], [0.22, 0.5], [0.32, 0.8], [0.58, 0.86], [0.78, 0.72], [0.78, 0.52], [0.54, 0.52]]],
  H: [[[0.24, 0.14], [0.24, 0.86]], [[0.76, 0.14], [0.76, 0.86]], [[0.24, 0.5], [0.76, 0.5]]],
  I: [[[0.34, 0.14], [0.66, 0.14]], [[0.5, 0.14], [0.5, 0.86]], [[0.34, 0.86], [0.66, 0.86]]],
  J: [[[0.66, 0.14], [0.66, 0.72], [0.52, 0.86], [0.34, 0.82], [0.24, 0.68]]],
  K: [[[0.26, 0.14], [0.26, 0.86]], [[0.76, 0.14], [0.28, 0.52], [0.78, 0.86]]],
  L: [[[0.28, 0.14], [0.28, 0.86], [0.76, 0.86]]],
  M: [[[0.18, 0.86], [0.18, 0.14], [0.5, 0.54], [0.82, 0.14], [0.82, 0.86]]],
  N: [[[0.24, 0.86], [0.24, 0.14], [0.76, 0.86], [0.76, 0.14]]],
  O: [[[0.5, 0.14], [0.74, 0.26], [0.8, 0.5], [0.72, 0.76], [0.5, 0.86], [0.28, 0.76], [0.2, 0.5], [0.28, 0.26], [0.5, 0.14]]],
  P: [[[0.26, 0.86], [0.26, 0.14], [0.62, 0.14], [0.76, 0.3], [0.62, 0.5], [0.26, 0.5]]],
  Q: [[[0.5, 0.14], [0.74, 0.26], [0.8, 0.5], [0.72, 0.74], [0.5, 0.84], [0.28, 0.74], [0.2, 0.5], [0.28, 0.26], [0.5, 0.14]], [[0.58, 0.66], [0.82, 0.88]]],
  R: [[[0.26, 0.86], [0.26, 0.14], [0.62, 0.14], [0.74, 0.3], [0.62, 0.48], [0.26, 0.48]], [[0.48, 0.48], [0.76, 0.86]]],
  S: [[[0.74, 0.22], [0.54, 0.14], [0.3, 0.2], [0.26, 0.36], [0.5, 0.48], [0.74, 0.62], [0.7, 0.8], [0.46, 0.86], [0.24, 0.76]]],
  T: [[[0.18, 0.14], [0.82, 0.14]], [[0.5, 0.14], [0.5, 0.86]]],
  U: [[[0.24, 0.14], [0.24, 0.68], [0.38, 0.84], [0.62, 0.84], [0.76, 0.68], [0.76, 0.14]]],
  V: [[[0.2, 0.14], [0.5, 0.86], [0.8, 0.14]]],
  W: [[[0.14, 0.14], [0.32, 0.86], [0.5, 0.42], [0.68, 0.86], [0.86, 0.14]]],
  X: [[[0.2, 0.14], [0.8, 0.86]], [[0.8, 0.14], [0.2, 0.86]]],
  Y: [[[0.2, 0.14], [0.5, 0.52], [0.8, 0.14]], [[0.5, 0.52], [0.5, 0.86]]],
  Z: [[[0.22, 0.14], [0.78, 0.14], [0.22, 0.86], [0.78, 0.86]]],
};

function buildCrestTargets(letter: string, size: number, accent: string) {
  const pts: Array<{ x: number; y: number; color: string; r: number }> = [];
  const pad = size * 0.13;
  const span = size - pad * 2;
  const ch = (letter || 'C').trim().toUpperCase().slice(0, 1);
  const strokes = LETTER_STROKES[ch] || LETTER_STROKES.C;

  // Calligraphic Feather quill sweeping diagonally behind the interface monogram
  const quillSteps = 26;
  for (let i = 0; i <= quillSteps; i++) {
    const t = i / quillSteps;
    const x = pad + t * span;
    const y = pad + span * (0.9 - t * 0.78 - Math.sin(t * Math.PI) * 0.08);
    pts.push({ x, y, color: t < 0.3 ? '#FDE68A' : '#F59E0B', r: 1.05 });
    if (i % 3 === 0 && t > 0.2 && t < 0.92) {
      pts.push({ x: x - span * 0.12, y: y - span * 0.08, color: '#F59E0B', r: 0.85 });
      pts.push({ x: x + span * 0.09, y: y + span * 0.06, color: accent, r: 0.85 });
    }
  }

  // Interface monogram points
  for (const poly of strokes) {
    for (let s = 0; s < poly.length - 1; s++) {
      const [x1, y1] = poly[s];
      const [x2, y2] = poly[s + 1];
      const segLen = Math.hypot(x2 - x1, y2 - y1);
      const count = Math.max(5, Math.round(segLen * 24));
      for (let k = 0; k <= count; k++) {
        const t = k / count;
        pts.push({
          x: pad + (x1 + (x2 - x1) * t) * span,
          y: pad + (y1 + (y2 - y1) * t) * span,
          color: k % 4 === 0 ? '#E2E8F0' : accent,
          r: 1.25,
        });
      }
    }
  }

  return pts;
}

interface InterfaceCrestCanvasProps {
  interfaceId?: string;
  letter: string;
  accent?: string;
  motif: string;
  behavior?: 'static' | 'coalesce-disintegrate';
  size?: number;
}

export const InterfaceCrestCanvas: React.FC<InterfaceCrestCanvasProps> = ({
  interfaceId,
  letter,
  accent = '#2962FF',
  motif,
  behavior = 'coalesce-disintegrate',
  size = 44,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pulseKey, setPulseKey] = useState(0);
  const [settledMonogram, setSettledMonogram] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targets = buildCrestTargets(letter, size, accent);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced || behavior === 'static') {
      setSettledMonogram(false);
      ctx.clearRect(0, 0, size, size);
      for (const t of targets) {
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    setSettledMonogram(false);
    const cx = size / 2;
    const cy = size / 2;
    const particles = targets.map((t, i) => {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const dist = size * (0.34 + (i % 5) * 0.14);
      const dx = t.x - cx;
      const dy = t.y - cy;
      const mag = Math.hypot(dx, dy) || 1;
      const speed = 0.75 + (i % 5) * 0.25;
      return {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        tx: t.x,
        ty: t.y,
        vx: (dx / mag) * speed + Math.cos(angle) * 0.35,
        vy: (dy / mag) * speed + Math.sin(angle) * 0.35 - 0.12,
        alpha: 0.95,
        color: t.color,
        r: t.r,
      };
    });

    const DISINTEGRATE_AT = 1800;
    const END_AT = 4600;
    const start = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, size, size);
      const dispersing = elapsed >= DISINTEGRATE_AT;

      for (const p of particles) {
        if (!dispersing) {
          p.x += (p.tx - p.x) * 0.12;
          p.y += (p.ty - p.y) * 0.12;
          p.alpha = Math.min(1, 0.3 + (elapsed / 450) * 0.7);
        } else {
          p.x += p.vx * 0.6;
          p.y += p.vy * 0.6;
          p.vx *= 0.992;
          p.vy *= 0.992;
          p.alpha = Math.max(0, p.alpha - 0.009);
        }

        if (p.alpha <= 0.02) continue;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (elapsed >= END_AT || (dispersing && particles.every((p) => p.alpha <= 0.03))) {
        // After disintegration finishes, leave crisp settled monogram + ember dust
        ctx.clearRect(0, 0, size, size);
        for (let i = 0; i < targets.length; i += 2) {
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = targets[i].color;
          ctx.beginPath();
          ctx.arc(targets[i].x, targets[i].y, targets[i].r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        setSettledMonogram(true);
        return;
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [interfaceId, letter, accent, behavior, size, pulseKey]);

  const ch = (letter || 'C').trim().toUpperCase().slice(0, 1);

  return (
    <button
      type="button"
      onClick={(e) => {
        setPulseKey((k) => k + 1);
        if (e.shiftKey || e.altKey) {
          window.dispatchEvent(new CustomEvent('scav-replay-entrance'));
        }
      }}
      onDoubleClick={() => {
        window.dispatchEvent(new CustomEvent('scav-replay-entrance'));
      }}
      title={`${motif} — Click to replay crest · Double-click to replay startup screen`}
      aria-label={`${motif} (${ch}) crest`}
      className="relative shrink-0 rounded-lg bg-[#0F172A] dark:bg-[#131722] border border-[#1E293B] dark:border-[#2A2E39] p-0.5 hover:border-[#2962FF] transition-colors cursor-pointer flex items-center justify-center overflow-hidden"
      style={{ width: size + 6, height: size + 6 }}
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" />
      {settledMonogram && (
        <span
          className="absolute inset-0 flex items-center justify-center font-display text-sm font-bold tracking-tight pointer-events-none"
          style={{ color: accent }}
        >
          {ch}
        </span>
      )}
    </button>
  );
};

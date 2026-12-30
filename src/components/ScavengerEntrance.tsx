import React, { useEffect, useRef, useState } from 'react';
import type { TabKey } from '../types/investigation.ts';

interface ScavengerEntranceProps {
  open: boolean;
  onComplete: () => void;
  onSelectEcosystemTab?: (tab: TabKey) => void;
  brandName?: string;
  subtitleLine?: string;
  crestLetter?: 'C' | 'P';
}

interface FeatherParticle {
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
  reintDelay: number;
}

interface EcosystemNode {
  letter: string;
  name: string;
  summary: string;
  tab: TabKey;
  color: string;
  angle: number;
}

interface InflowStream {
  angle: number;
  startDist: number;
  curveBias: number;
  size: number;
  color: string;
  delayMs: number;
  durationMs: number;
}

interface RippleWave {
  x: number;
  y: number;
  color: string;
  bornAt: number;
}

const FEATHER_COLORS = ['#F59E0B', '#D97706', '#60A5FA', '#2DD4BF', '#FDE68A', '#E2E8F0'];
const STREAM_COLORS = ['#38BDF8', '#2DD4BF', '#60A5FA', '#34D399', '#94A3B8', '#E2E8F0'];

const ECOSYSTEM_NODES: EcosystemNode[] = [
  {
    letter: 'S',
    name: 'SCAV',
    summary: 'Clarity Map & primary evidence ledger',
    tab: 'clarity_map',
    color: '#38BDF8',
    angle: -Math.PI / 2,
  },
  {
    letter: 'A',
    name: 'ASCENT',
    summary: 'Narrative comparison & global provenance',
    tab: 'narrative',
    color: '#2DD4BF',
    angle: -Math.PI / 6,
  },
  {
    letter: 'P',
    name: 'PANOPTIC',
    summary: 'Chronology & Squeeze-Through trace',
    tab: 'chronology',
    color: '#F59E0B',
    angle: Math.PI / 6,
  },
  {
    letter: 'C',
    name: 'CORVUS',
    summary: 'Unified dossier overview & workbench',
    tab: 'overview',
    color: '#60A5FA',
    angle: Math.PI / 2,
  },
  {
    letter: 'E',
    name: 'CAPS EDU',
    summary: '11-language CAPS learning studio',
    tab: 'education',
    color: '#34D399',
    angle: (5 * Math.PI) / 6,
  },
  {
    letter: 'F',
    name: 'FORAGER',
    summary: 'Public records & source ingestion',
    tab: 'sources',
    color: '#93C5FD',
    angle: -(5 * Math.PI) / 6,
  },
];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

// Exact Panoptic Feather + Monogram P/C target geometry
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
    const t = i / steps;
    const sx = cx + (-72 + t * 150) * scale;
    const sy = cy + (68 - t * 145 - Math.sin(t * Math.PI) * 14) * scale;

    pts.push({
      x: sx,
      y: sy,
      color: t < 0.25 ? '#FDE68A' : '#F59E0B',
      size: (1.5 + (1 - t) * 1.1) * Math.max(0.85, scale * 0.8),
    });

    if (t > 0.18 && t < 0.96) {
      const envelope = Math.sin(((t - 0.18) / 0.78) * Math.PI);
      const upperLen = (18 + envelope * 46) * scale;
      const lowerLen = (10 + envelope * 26) * scale;
      const notch = Math.abs(t - 0.62) < 0.035 ? 0.45 : 1;

      const barbCount = 4;
      for (let b = 1; b <= barbCount; b++) {
        const bt = b / barbCount;
        pts.push({
          x: sx - bt * upperLen * 0.62 * notch,
          y: sy - bt * upperLen * 0.56 * notch,
          color: bt > 0.7 ? '#FDE68A' : '#F59E0B',
          size: (1.15 + (1 - bt) * 0.7) * Math.max(0.85, scale * 0.8),
        });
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

  // Halo motes around the crest
  for (let i = 0; i < 65; i++) {
    const a = (i / 65) * Math.PI * 2;
    const rad = (76 + (i % 5) * 14) * scale;
    pts.push({
      x: cx + Math.cos(a) * rad,
      y: cy + Math.sin(a) * rad,
      color: FEATHER_COLORS[i % FEATHER_COLORS.length],
      size: 1.2 + (i % 3) * 0.4,
    });
  }

  return pts;
}

export const ScavengerEntrance: React.FC<ScavengerEntranceProps> = ({
  open,
  onComplete,
  onSelectEcosystemTab,
  brandName = 'SCAVENGER',
  subtitleLine = 'SCAV · ASCENT · PANOPTIC · CORVUS · CAPS · FORAGER',
  crestLetter = 'P',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'active' | 'closing'>('active');
  const [veilOpacity, setVeilOpacity] = useState<number>(1);
  const [stageLabel, setStageLabel] = useState<string>('Panoptic feather assembling');
  const [selectedNode, setSelectedNode] = useState<EcosystemNode | null>(null);
  const [pinnedOpen, setPinnedOpen] = useState<boolean>(false);

  const dismissedRef = useRef(false);
  const pinnedRef = useRef(false);
  const selectedIndexRef = useRef<number>(-1);
  const hoveredIndexRef = useRef<number>(-1);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const ripplesRef = useRef<RippleWave[]>([]);
  const nodePositionsRef = useRef<Array<{ x: number; y: number; r: number }>>([]);
  const nodePulseAtRef = useRef<number[]>(ECOSYSTEM_NODES.map(() => -10000));
  const constellationReadyRef = useRef(false);
  const lastElapsedRef = useRef(0);

  useEffect(() => {
    pinnedRef.current = pinnedOpen;
  }, [pinnedOpen]);

  const triggerDismiss = (targetTab?: TabKey) => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setPhase('closing');
    setVeilOpacity(0);
    window.setTimeout(() => {
      if (targetTab && onSelectEcosystemTab) {
        onSelectEcosystemTab(targetTab);
      }
      onComplete();
    }, 450);
  };

  useEffect(() => {
    if (!open) return;
    dismissedRef.current = false;
    setPhase('active');
    setVeilOpacity(1);
    setSelectedNode(null);
    setPinnedOpen(false);
    pinnedRef.current = false;
    selectedIndexRef.current = -1;
    hoveredIndexRef.current = -1;
    constellationReadyRef.current = false;
    ripplesRef.current = [];
    nodePulseAtRef.current = ECOSYSTEM_NODES.map(() => -10000);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      dismissedRef.current = true;
      setVeilOpacity(0);
      onComplete();
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        triggerDismiss();
      }
    };
    window.addEventListener('keydown', onKey);

    const canvas = canvasRef.current;
    if (!canvas) {
      const t = window.setTimeout(() => triggerDismiss(), 1400);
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

    const computeLayout = (w: number, h: number) => {
      const compactMobile = w < 440 || h < 560;
      const reservedBottom = h < 560 ? 154 : 210;
      const usableH = Math.max(155, h - reservedBottom);
      const cx = w / 2;
      const cy = Math.max(92, usableH * 0.48);
      const scale = Math.max(0.72, Math.min(1.22, Math.min(w, usableH) / 480));
      const orbitR = Math.max(58, Math.min(w * 0.34, usableH * 0.35, 195));
      return { cx, cy, scale, orbitR, compactMobile };
    };

    const initialLayout = computeLayout(width, height);
    const targets = buildFeatherAndPanopticTargets(
      initialLayout.cx,
      initialLayout.cy,
      initialLayout.scale,
      crestLetter
    );

    const featherParticles: FeatherParticle[] = targets.map((t, idx) => {
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const dist = 130 + (idx % 9) * 38;
      const dx = t.x - initialLayout.cx;
      const dy = t.y - initialLayout.cy;
      const mag = Math.hypot(dx, dy) || 1;
      const speed = 1.9 + (idx % 7) * 0.55;
      return {
        x: initialLayout.cx + Math.cos(angle) * dist,
        y: initialLayout.cy + Math.sin(angle) * dist,
        homeX: t.x,
        homeY: t.y,
        vx: (dx / mag) * speed + Math.cos(angle) * 0.85,
        vy: (dy / mag) * speed + Math.sin(angle) * 0.85 - 0.2,
        size: t.size,
        alpha: 0.92,
        color: t.color,
        phase: idx * 0.16,
        reintDelay: (idx % 18) * 18,
      };
    });

    const inflowStreams: InflowStream[] = Array.from({ length: 160 }, (_, idx) => ({
      angle: ((idx * 137.508) % 360) * (Math.PI / 180),
      startDist: 175 + (idx % 11) * 34,
      curveBias: (idx % 2 === 0 ? 1 : -1) * (0.28 + (idx % 4) * 0.12),
      size: 1.15 + (idx % 4) * 0.55,
      color: STREAM_COLORS[idx % STREAM_COLORS.length],
      delayMs: (idx % 24) * 26,
      durationMs: 780 + (idx % 7) * 90,
    }));

    // Timeline (ms):
    // Act 1: 0 -> 2150ms    : Panoptic feather + P assembles
    // Act 2: 2150 -> 3550ms : Panoptic feather + P disintegrates outward
    // Act 3: 3550 -> 4750ms : Beam from Panoptic crest + particles re-integrate into central prism
    // Act 4: 4750 -> 6200ms : Inward energy streams gather into the re-integrated prism
    // Act 5: 6200 -> 7500ms : Radial shoots fire outward to ignite the 6 ecosystem letters
    // Act 6: 7500 -> 11200ms: Interactive constellation hold (pinned if user explores nodes)
    const DISINTEGRATE_AT = 2150;
    const BEAM_REINT_AT = 3550;
    const CONVERGE_AT = 4750;
    const SHOOT_AT = 6200;
    const CONSTELLATION_AT = 7300;
    const AUTO_CLOSE_AT = 11400;

    const startTime = performance.now();
    let rafId = 0;
    let lastStageSeen = '';

    const updateStage = (label: string) => {
      if (lastStageSeen !== label) {
        lastStageSeen = label;
        setStageLabel(label);
      }
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      lastElapsedRef.current = elapsed;
      ctx.clearRect(0, 0, width, height);

      const { cx, cy, scale, orbitR, compactMobile } = computeLayout(width, height);
      const panopticBeamStartX = cx - 44 * scale;
      const panopticBeamStartY = cy - 28 * scale;

      const isPinned = pinnedRef.current;
      const closeStart = AUTO_CLOSE_AT - 850;
      const globalFade =
        isPinned || elapsed < closeStart
          ? 1
          : Math.max(0, 1 - (elapsed - closeStart) / 850);

      if (!isPinned && elapsed >= closeStart && !dismissedRef.current) {
        setPhase('closing');
        setVeilOpacity(globalFade);
      }

      if (elapsed < DISINTEGRATE_AT) {
        updateStage('Panoptic feather & P crest assembling · Move pointer to ripple light');
      } else if (elapsed < BEAM_REINT_AT) {
        updateStage('Panoptic crest disintegrating across space');
      } else if (elapsed < CONVERGE_AT) {
        updateStage('Beam from Panoptic re-integrating at the center');
      } else if (elapsed < SHOOT_AT) {
        updateStage('Gathering energy streams into focal prism');
      } else if (elapsed < CONSTELLATION_AT) {
        updateStage('Firing radial shoots to all six ecosystems');
      } else {
        updateStage('Tap any letter (S · A · P · C · E · F) to inspect or jump in');
        constellationReadyRef.current = true;
      }

      // ------------------------------------------------------------------
      // ACTS 1–3: Panoptic Feather + P Assemble -> Disintegrate -> Re-integrate
      // ------------------------------------------------------------------
      if (elapsed <= CONVERGE_AT + 350) {
        const reintElapsed = Math.max(0, elapsed - BEAM_REINT_AT);
        const pointer = pointerRef.current;

        for (let i = 0; i < featherParticles.length; i++) {
          const p = featherParticles[i];
          p.phase += 0.045;
          const twinkle = 0.8 + Math.sin(p.phase) * 0.22;

          if (elapsed < DISINTEGRATE_AT) {
            // Act 1: Assemble into exact Panoptic Feather + P
            p.x += (p.homeX - p.x) * 0.085;
            p.y += (p.homeY - p.y) * 0.085;
            p.alpha = Math.min(1, 0.2 + (elapsed / 650) * 0.8);
          } else if (elapsed < BEAM_REINT_AT) {
            // Act 2: Disintegrate outward
            p.x += p.vx * 0.72;
            p.y += p.vy * 0.72;
            p.vx *= 0.994;
            p.vy *= 0.994;
            const frac = (elapsed - DISINTEGRATE_AT) / (BEAM_REINT_AT - DISINTEGRATE_AT);
            p.alpha = Math.max(0.28, 0.94 - frac * 0.56);
          } else {
            // Act 3: Re-integrate into central point (cx, cy)
            const localT = Math.max(0, reintElapsed - p.reintDelay) / (CONVERGE_AT - BEAM_REINT_AT);
            const pull = easeInOutCubic(Math.min(1, localT));
            p.x += (cx - p.x) * (0.045 + pull * 0.19);
            p.y += (cy - p.y) * (0.045 + pull * 0.19);
            p.alpha = Math.max(0, 0.95 * (1 - Math.max(0, (elapsed - CONVERGE_AT) / 350)));
          }

          // Subtle live pointer repulsion/attraction interaction
          if (pointer.active) {
            const pdx = p.x - pointer.x;
            const pdy = p.y - pointer.y;
            const pdist = Math.hypot(pdx, pdy);
            if (pdist > 1 && pdist < 95) {
              const force = (1 - pdist / 95) * 1.4;
              p.x += (pdx / pdist) * force;
              p.y += (pdy / pdist) * force;
            }
          }

          const curAlpha = p.alpha * twinkle;
          if (curAlpha <= 0.02) continue;

          ctx.globalAlpha = curAlpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (elapsed >= DISINTEGRATE_AT && elapsed < BEAM_REINT_AT ? 1.12 : 1), 0, Math.PI * 2);
          ctx.fill();

          if (p.size >= 1.25 && curAlpha > 0.22) {
            const glintLen = p.size * (elapsed >= DISINTEGRATE_AT ? 2.4 : 1.9) * twinkle;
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
      }

      // ------------------------------------------------------------------
      // ACT 3 BEAM: Luminous Beam from Panoptic ('P') Re-integrating at Center
      // ------------------------------------------------------------------
      if (elapsed >= BEAM_REINT_AT && elapsed <= CONVERGE_AT + 160) {
        const bT = Math.min(1, (elapsed - BEAM_REINT_AT) / (CONVERGE_AT - BEAM_REINT_AT));
        const headP = easeOutCubic(Math.min(1, bT * 1.45));
        const tailP = easeInQuad(Math.max(0, (bT - 0.35) / 0.65));

        const sx = panopticBeamStartX + (cx - panopticBeamStartX) * tailP;
        const sy = panopticBeamStartY + (cy - panopticBeamStartY) * tailP;
        const ex = panopticBeamStartX + (cx - panopticBeamStartX) * headP;
        const ey = panopticBeamStartY + (cy - panopticBeamStartY) * headP;

        const beamAlpha = bT < 0.85 ? 0.95 : Math.max(0, 1 - (bT - 0.85) / 0.15);

        // Soft ghost P outline pulse at origin as it fires the beam
        if (bT < 0.55) {
          ctx.globalAlpha = (1 - bT / 0.55) * 0.45;
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(panopticBeamStartX, panopticBeamStartY, 18 * scale * (1 + bT), 0, Math.PI * 2);
          ctx.stroke();
        }

        const beamGrad = ctx.createLinearGradient(sx, sy, ex, ey);
        beamGrad.addColorStop(0, 'rgba(245, 158, 11, 0.15)');
        beamGrad.addColorStop(0.55, '#38BDF8');
        beamGrad.addColorStop(1, '#F8FAFC');

        ctx.globalAlpha = beamAlpha;
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Bright focal impact ring when beam hits center
        if (headP > 0.72) {
          const hitT = (headP - 0.72) / 0.28;
          ctx.globalAlpha = (1 - hitT * 0.4) * beamAlpha;
          ctx.fillStyle = '#E0F2FE';
          ctx.beginPath();
          ctx.arc(ex, ey, 5 + hitT * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // ------------------------------------------------------------------
      // ACT 4: Energy Stream Convergence into Re-integrated Central Prism
      // ------------------------------------------------------------------
      if (elapsed >= CONVERGE_AT && elapsed <= SHOOT_AT + 240) {
        const convElapsed = elapsed - CONVERGE_AT;
        const inflowFade =
          elapsed <= SHOOT_AT ? 1 : Math.max(0, 1 - (elapsed - SHOOT_AT) / 240);

        for (let i = 0; i < inflowStreams.length; i++) {
          const m = inflowStreams[i];
          const localElapsed = convElapsed - m.delayMs;
          if (localElapsed <= 0) continue;

          const p = Math.min(1, localElapsed / m.durationMs);
          if (p >= 1) continue;

          const pull = easeInQuad(p);
          const dist = m.startDist * (1 - pull) * (width < 480 ? 0.72 : 1.0);
          const theta = m.angle + m.curveBias * p;
          const px = cx + Math.cos(theta) * dist;
          const py = cy + Math.sin(theta) * dist;

          const tailDist = dist + 14 * (1 - pull * 0.35);
          const tailTheta = theta - m.curveBias * 0.08;
          const tx = cx + Math.cos(tailTheta) * tailDist;
          const ty = cy + Math.sin(tailTheta) * tailDist;

          const alpha = Math.sin(p * Math.PI) * 0.84 * inflowFade;
          if (alpha <= 0.02) continue;

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = m.color;
          ctx.lineWidth = m.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(px, py, m.size * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // ------------------------------------------------------------------
      // CENTRAL RE-INTEGRATED STAR PRISM (Acts 3–6)
      // ------------------------------------------------------------------
      if (elapsed >= BEAM_REINT_AT + 150) {
        const coreRise = Math.min(1, (elapsed - (BEAM_REINT_AT + 150)) / 950);
        const convCharge =
          elapsed >= CONVERGE_AT
            ? Math.min(1, (elapsed - CONVERGE_AT) / (SHOOT_AT - CONVERGE_AT))
            : 0;
        const preShootSnap =
          elapsed > SHOOT_AT - 180 && elapsed < SHOOT_AT
            ? 1 - 0.16 * Math.sin(((elapsed - (SHOOT_AT - 180)) / 180) * Math.PI)
            : 1;
        const postShootSettle =
          elapsed >= SHOOT_AT
            ? 1 - 0.54 * easeOutCubic((elapsed - SHOOT_AT) / 550)
            : 1;

        const pulseBoost = pointerRef.current.active && Math.hypot(pointerRef.current.x - cx, pointerRef.current.y - cy) < 52 ? 1.18 : 1;
        const focalRadius =
          (5 + coreRise * 7 + convCharge * 13) * preShootSnap * postShootSettle * pulseBoost;

        if (focalRadius > 1 && globalFade > 0.02) {
          const glowRadius = focalRadius * 3.1;
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
          grad.addColorStop(0, `rgba(248, 250, 252, ${0.95 * globalFade})`);
          grad.addColorStop(0.28, `rgba(56, 189, 248, ${0.65 * globalFade})`);
          grad.addColorStop(0.62, `rgba(245, 158, 11, ${0.22 * globalFade})`);
          grad.addColorStop(1, 'rgba(4, 9, 20, 0)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
          ctx.fill();

          const spike = focalRadius * 2.2;
          ctx.globalAlpha = (0.45 + convCharge * 0.45) * globalFade;
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(cx - spike, cy);
          ctx.lineTo(cx + spike, cy);
          ctx.moveTo(cx, cy - spike);
          ctx.lineTo(cx, cy + spike);
          ctx.stroke();

          const dSize = focalRadius * 0.84;
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(cx, cy - dSize);
          ctx.lineTo(cx + dSize, cy);
          ctx.lineTo(cx, cy + dSize);
          ctx.lineTo(cx - dSize, cy);
          ctx.closePath();
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // ------------------------------------------------------------------
      // ACT 5 & 6: Radial Ecosystem Shoots + Interactive Nodes
      // ------------------------------------------------------------------
      if (elapsed >= SHOOT_AT) {
        const shootElapsed = elapsed - SHOOT_AT;
        const shootProgress = Math.min(1, shootElapsed / (CONSTELLATION_AT - SHOOT_AT));

        if (shootElapsed < 720) {
          const ringP = easeOutCubic(shootElapsed / 720);
          const ringR = 12 + ringP * orbitR * 1.12;
          ctx.globalAlpha = (1 - ringP) * 0.5;
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.7 * (1 - ringP * 0.65);
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        const nextNodePositions: Array<{ x: number; y: number; r: number }> = [];

        for (let i = 0; i < ECOSYSTEM_NODES.length; i++) {
          const node = ECOSYSTEM_NODES[i];
          const staggeredP = Math.max(0, Math.min(1, (shootProgress - i * 0.05) / 0.72));
          const travel = easeOutCubic(staggeredP);

          const targetX = cx + Math.cos(node.angle) * orbitR;
          const targetY = cy + Math.sin(node.angle) * orbitR;
          const headX = cx + (targetX - cx) * travel;
          const headY = cy + (targetY - cy) * travel;

          const tailStart = Math.max(0, travel - 0.55);
          const tailX = cx + (targetX - cx) * tailStart;
          const tailY = cy + (targetY - cy) * tailStart;

          const isSelected = selectedIndexRef.current === i;
          const isHovered = hoveredIndexRef.current === i;
          const pulseAge = elapsed - nodePulseAtRef.current[i];
          const pulseActive = pulseAge >= 0 && pulseAge < 650;

          const beamFade =
            staggeredP < 1
              ? 0.92
              : (isSelected || isHovered || pulseActive ? 0.75 : 0.24) * globalFade;

          if (travel > 0.02 && beamFade > 0.02) {
            const beamGrad = ctx.createLinearGradient(
              staggeredP < 1 ? tailX : cx,
              staggeredP < 1 ? tailY : cy,
              headX,
              headY
            );
            beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
            beamGrad.addColorStop(0.7, node.color);
            beamGrad.addColorStop(1, '#F8FAFC');

            ctx.globalAlpha = beamFade;
            ctx.strokeStyle = beamGrad;
            ctx.lineWidth = staggeredP < 1 || pulseActive ? 2.8 : isSelected || isHovered ? 2.0 : 1.0;
            ctx.beginPath();
            ctx.moveTo(staggeredP < 1 ? tailX : cx, staggeredP < 1 ? tailY : cy);
            ctx.lineTo(headX, headY);
            ctx.stroke();

            if (staggeredP < 1) {
              ctx.fillStyle = '#F8FAFC';
              ctx.beginPath();
              ctx.arc(headX, headY, 3.8, 0, Math.PI * 2);
              ctx.fill();
            } else if (pulseActive) {
              const pTravel = easeOutCubic(pulseAge / 650);
              const px = cx + (targetX - cx) * pTravel;
              const py = cy + (targetY - cy) * pTravel;
              ctx.fillStyle = '#F8FAFC';
              ctx.beginPath();
              ctx.arc(px, py, 3.6, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }

          if (staggeredP >= 0.75) {
            const arriveT = Math.min(1, (staggeredP - 0.75) / 0.25);
            const hoverBoost = isSelected ? 1.16 : isHovered ? 1.09 : 1;
            const nodeScale = (0.76 + 0.24 * easeOutCubic(arriveT)) * hoverBoost;
            const badgeR = (compactMobile ? 21 : 26) * nodeScale;
            nextNodePositions[i] = { x: targetX, y: targetY, r: badgeR + 10 };

            const nodeAlpha = arriveT * globalFade;
            if (nodeAlpha > 0.02) {
              const auraGrad = ctx.createRadialGradient(
                targetX,
                targetY,
                0,
                targetX,
                targetY,
                badgeR * (isSelected ? 2.2 : 1.8)
              );
              auraGrad.addColorStop(0, `${node.color}${isSelected ? '75' : '48'}`);
              auraGrad.addColorStop(1, 'rgba(4, 9, 20, 0)');
              ctx.globalAlpha = nodeAlpha;
              ctx.fillStyle = auraGrad;
              ctx.beginPath();
              ctx.arc(targetX, targetY, badgeR * (isSelected ? 2.2 : 1.8), 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = isSelected ? 'rgba(15, 28, 52, 0.96)' : 'rgba(8, 15, 29, 0.9)';
              ctx.beginPath();
              ctx.arc(targetX, targetY, badgeR, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = isSelected ? '#F8FAFC' : node.color;
              ctx.lineWidth = isSelected ? 2.2 : 1.5;
              ctx.beginPath();
              ctx.arc(targetX, targetY, badgeR, 0, Math.PI * 2);
              ctx.stroke();

              ctx.fillStyle = '#F8FAFC';
              ctx.font = `600 ${Math.round((compactMobile ? 16 : 20) * nodeScale)}px "Fraunces", Georgia, serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(node.letter, targetX, targetY + 1);

              ctx.fillStyle = node.color;
              ctx.font = `600 ${compactMobile ? 9 : 10}px "Plus Jakarta Sans", system-ui, sans-serif`;
              ctx.fillText(node.name, targetX, targetY + badgeR + (compactMobile ? 11 : 13));
              ctx.globalAlpha = 1;
            }
          }
        }
        nodePositionsRef.current = nextNodePositions;
      }

      // Interactive pointer/tap ripples anywhere on the canvas
      const activeRipples: RippleWave[] = [];
      for (const rp of ripplesRef.current) {
        const age = elapsed - rp.bornAt;
        if (age >= 0 && age < 680) {
          activeRipples.push(rp);
          const p = easeOutCubic(age / 680);
          ctx.globalAlpha = (1 - p) * 0.55;
          ctx.strokeStyle = rp.color;
          ctx.lineWidth = 1.4 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, 8 + p * 46, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ripplesRef.current = activeRipples;

      if (!isPinned && elapsed >= AUTO_CLOSE_AT && !dismissedRef.current) {
        dismissedRef.current = true;
        onComplete();
        return;
      }

      rafId = requestAnimationFrame(tick);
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
  }, [open, crestLetter]);

  const hitTestNode = (x: number, y: number): number => {
    const list = nodePositionsRef.current;
    for (let i = 0; i < list.length; i++) {
      const pos = list[i];
      if (!pos) continue;
      if (Math.hypot(x - pos.x, y - pos.y) <= pos.r) return i;
    }
    return -1;
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    pointerRef.current = { x, y, active: true };
    hoveredIndexRef.current = hitTestNode(x, y);
  };

  const handleCanvasPointerLeave = () => {
    pointerRef.current.active = false;
    hoveredIndexRef.current = -1;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hitIdx = hitTestNode(x, y);

    if (hitIdx >= 0) {
      e.stopPropagation();
      const node = ECOSYSTEM_NODES[hitIdx];
      selectedIndexRef.current = hitIdx;
      nodePulseAtRef.current[hitIdx] = lastElapsedRef.current;
      setSelectedNode(node);
      setPinnedOpen(true);
      pinnedRef.current = true;
      ripplesRef.current.push({ x, y, color: node.color, bornAt: lastElapsedRef.current });
      return;
    }

    // Tapping empty space creates an interactive light ripple without abruptly ending the sequence
    ripplesRef.current.push({
      x,
      y,
      color: '#38BDF8',
      bornAt: lastElapsedRef.current,
    });
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="SCAVENGER Entrance Animation"
      style={{
        opacity: veilOpacity,
        transition: 'opacity 450ms cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: phase === 'closing' ? 'none' : 'auto',
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-end pb-7 sm:pb-11 bg-[#060B14]/94 backdrop-blur-[2px] select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerMove={handleCanvasPointerMove}
        onPointerLeave={handleCanvasPointerLeave}
        onClick={handleCanvasClick}
        className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
      />

      <div
        className="relative z-10 w-full max-w-md text-center space-y-2.5 px-5 pointer-events-none"
        style={{
          transform: phase === 'closing' ? 'translateY(10px) scale(0.98)' : 'translateY(0)',
          transition: 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div className="font-display text-3xl sm:text-4xl font-semibold tracking-[0.14em] text-stone-100">
          {brandName}
        </div>
        <div className="text-[11px] sm:text-xs tracking-[0.18em] text-stone-400 uppercase">
          {subtitleLine}
        </div>

        <p className="text-xs text-sky-300/90 min-h-[18px]">
          {selectedNode
            ? `${selectedNode.letter} · ${selectedNode.name} — ${selectedNode.summary}`
            : stageLabel}
        </p>

        <div className="pt-1 flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
          {selectedNode && onSelectEcosystemTab && (
            <button
              type="button"
              onClick={() => triggerDismiss(selectedNode.tab)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors"
            >
              Open {selectedNode.name}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPinnedOpen((p) => !p)}
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-stone-200 border border-stone-700/80 bg-stone-900/75 hover:bg-stone-800 rounded-md transition-colors"
          >
            {pinnedOpen ? 'Resume auto-enter' : 'Stay & explore'}
          </button>
          <button
            type="button"
            onClick={() => triggerDismiss()}
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-stone-100 border border-stone-600 bg-stone-800/90 hover:bg-stone-700 rounded-md transition-colors"
          >
            Enter Workspace
          </button>
        </div>
      </div>
    </div>
  );
};

export const DispersedParticlesBackdrop: React.FC<{ disabled?: boolean }> = ({
  disabled = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (disabled) return;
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
      vx: (i % 2 === 0 ? 1 : -1) * (0.12 + (i % 5) * 0.04),
      vy: (i % 3 === 0 ? -1 : 1) * (0.09 + (i % 4) * 0.03),
      r: 1 + (i % 3) * 0.55,
      color: STREAM_COLORS[i % STREAM_COLORS.length],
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
  }, [disabled]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none w-full h-full"
    />
  );
};

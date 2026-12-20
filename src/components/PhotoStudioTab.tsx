import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FlipHorizontal,
  Image as ImageIcon,
  Layers as LayersIcon,
  Loader2,
  Redo2,
  RefreshCw,
  RotateCw,
  Scissors,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import type {
  GeneratedImageKind,
  ImageServiceSnapshot,
  MediaAsset,
  ReportVisualEntry,
} from '../types/media.ts';
import {
  fetchImageServiceStatusApi,
  fetchMediaAssetsApi,
  fetchPictureProxyApi,
  generateMediaAssetApi,
  probeImageAdapterApi,
  updateImageAdapterApi,
  updateImagePolicyApi,
  updateMediaAssetApi,
  uploadMediaReferenceApi,
} from '../lib/api.ts';
import { uid } from '../lib/scav.ts';

interface PhotoStudioTabProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
}

type CurveChannel = 'm' | 'r' | 'g' | 'b';
type HueBand = 'red' | 'orange' | 'yellow' | 'green' | 'aqua' | 'blue' | 'purple' | 'magenta';
type BlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten';
type StudioTool =
  | 'brush'
  | 'eraser'
  | 'move'
  | 'clone'
  | 'srect'
  | 'sell'
  | 'lasso'
  | 'text'
  | 'rect'
  | 'ellipse';

interface DevelopSettings {
  exp: number;
  con: number;
  hl: number;
  sh: number;
  temp: number;
  tint: number;
  sat: number;
  vib: number;
  sharp: number;
  vig: number;
  grain: number;
  nr: number;
  ang: number;
  rot: number;
  flip: boolean;
  crop: 'free' | '1:1' | '4:5' | '3:2' | '16:9';
  bw: boolean;
  cv: Record<CurveChannel, Array<[number, number]>>;
  hsl: Partial<Record<HueBand, [number, number, number]>>;
}

interface LayerAdjustment {
  exp: number;
  con: number;
  sat: number;
  temp: number;
  bw: boolean;
}

interface StudioLayer {
  id: string;
  name: string;
  canvas: HTMLCanvasElement;
  mask: HTMLCanvasElement | null;
  vis: boolean;
  op: number;
  bl: BlendMode;
  adj: LayerAdjustment | null;
}

interface HistoryEntry {
  label: string;
  s: DevelopSettings;
}

interface SelectionShape {
  shape: Path2D;
  inv: boolean;
}

const STUDIO_STORAGE_KEY = 'scavenger_photo_studio_v1';

const DEFAULT_SETTINGS: DevelopSettings = {
  exp: 0,
  con: 0,
  hl: 0,
  sh: 0,
  temp: 0,
  tint: 0,
  sat: 0,
  vib: 0,
  sharp: 0,
  vig: 0,
  grain: 0,
  nr: 0,
  ang: 0,
  rot: 0,
  flip: false,
  crop: 'free',
  bw: false,
  cv: {
    m: [[0, 0], [255, 255]],
    r: [[0, 0], [255, 255]],
    g: [[0, 0], [255, 255]],
    b: [[0, 0], [255, 255]],
  },
  hsl: {},
};

const SLIDERS: Array<[keyof DevelopSettings, string, number, number, number?]> = [
  ['exp', 'Exposure', -100, 100, 1],
  ['con', 'Contrast', -100, 100, 1],
  ['hl', 'Highlights', -100, 100, 1],
  ['sh', 'Shadows', -100, 100, 1],
  ['temp', 'Warm / Cool', -100, 100, 1],
  ['tint', 'Green / Magenta', -100, 100, 1],
  ['sat', 'Saturation', -100, 100, 1],
  ['vib', 'Vibrance', -100, 100, 1],
  ['sharp', 'Sharpen', 0, 100, 1],
  ['vig', 'Vignette', 0, 100, 1],
  ['grain', 'Film Grain', 0, 100, 1],
  ['nr', 'Noise Reduction', 0, 100, 1],
  ['ang', 'Straighten (°)', -15, 15, 0.5],
];

const PRESETS: Record<string, Partial<DevelopSettings>> = {
  Natural: { con: 8, vib: 15 },
  Punchy: { con: 25, sat: 20, sharp: 30, hl: -20, sh: 20 },
  Mono: { bw: true, con: 20, vig: 30 },
  Faded: { con: -20, sh: 30, sat: -15, grain: 20 },
  Warm: { temp: 35, vib: 15, vig: 15 },
};

const BANDS: Array<[HueBand, number]> = [
  ['red', 0],
  ['orange', 30],
  ['yellow', 60],
  ['green', 120],
  ['aqua', 180],
  ['blue', 240],
  ['purple', 275],
  ['magenta', 320],
];

const BLEND_MODES: Array<[string, BlendMode]> = [
  ['Normal', 'source-over'],
  ['Multiply', 'multiply'],
  ['Screen', 'screen'],
  ['Overlay', 'overlay'],
  ['Darken', 'darken'],
  ['Lighten', 'lighten'],
];

const ID_CURVE = JSON.stringify([[0, 0], [255, 255]]);

function cloneSettings(s: DevelopSettings): DevelopSettings {
  return JSON.parse(JSON.stringify(s));
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(src, 0, 0);
  return c;
}

async function sha256Buffer(buf: ArrayBuffer): Promise<string> {
  if (!window.crypto?.subtle) return 'sha256-unavailable';
  const digest = await window.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}

function isIdentityCurve(cv: DevelopSettings['cv']): boolean {
  return (['m', 'r', 'g', 'b'] as CurveChannel[]).every(
    (ch) => JSON.stringify(cv[ch]) === ID_CURVE
  );
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 1 ? 255 : (v * 255 + 0.5) | 0;
}

// Monotone Cubic Hermite Spline (Fritsch-Carlson) for smooth 256-entry tone curve LUTs
export function buildSplineLut(pts: Array<[number, number]>): Uint8ClampedArray {
  const p = pts.slice().sort((a, b) => a[0] - b[0]);
  const n = p.length;
  const xs = p.map((z) => z[0]);
  const ys = p.map((z) => z[1]);
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1));
  }
  m.push(d[0] ?? 1);
  for (let i = 1; i < n - 1; i++) {
    m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  }
  m.push(d[n - 2] ?? 1);

  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const t = a * a + b * b;
      if (t > 9) {
        const u = 3 / Math.sqrt(t);
        m[i] = u * a * d[i];
        m[i + 1] = u * b * d[i];
      }
    }
  }

  const out = new Uint8ClampedArray(256);
  let k = 0;
  for (let x = 0; x < 256; x++) {
    while (k < n - 2 && x > xs[k + 1]) k++;
    const h = xs[k + 1] - xs[k] || 1;
    const t = (x - xs[k]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    out[x] =
      (2 * t3 - 3 * t2 + 1) * ys[k] +
      (t3 - 2 * t2 + t) * h * m[k] +
      (-2 * t3 + 3 * t2) * ys[k + 1] +
      (t3 - t2) * h * m[k + 1];
  }
  return out;
}

function buildCurveLuts(cv: DevelopSettings['cv']): [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray] {
  const master = buildSplineLut(cv.m);
  const compose = (ch: 'r' | 'g' | 'b') => {
    const cLut = buildSplineLut(cv[ch]);
    const o = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) o[i] = cLut[master[i]];
    return o;
  };
  return [compose('r'), compose('g'), compose('b')];
}

function hslAdjust(
  rIn: number,
  gIn: number,
  bIn: number,
  bands: Array<{ center: number; v: [number, number, number] }>
): [number, number, number] {
  const r = rIn < 0 ? 0 : rIn > 1 ? 1 : rIn;
  const g = gIn < 0 ? 0 : gIn > 1 ? 1 : gIn;
  const b = bIn < 0 ? 0 : bIn > 1 ? 1 : bIn;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const dl = mx - mn;
  if (dl < 0.004) return [r, g, b];

  let hh = 0;
  let ss = dl / (1 - Math.abs(2 * l - 1) || 1);
  if (mx === r) hh = ((g - b) / dl + 6) % 6;
  else if (mx === g) hh = (b - r) / dl + 2;
  else hh = (r - g) / dl + 4;
  hh *= 60;

  let dh = 0;
  let ds = 0;
  let dlum = 0;
  for (const bd of bands) {
    let diff = Math.abs(hh - bd.center);
    if (diff > 180) diff = 360 - diff;
    const wt = diff >= 45 ? 0 : 1 - diff / 45;
    if (wt > 0) {
      dh += wt * bd.v[0] * 0.3;
      ds += (wt * bd.v[1]) / 100;
      dlum += (wt * bd.v[2]) / 100 * 0.25;
    }
  }
  hh = (hh + dh + 360) % 360;
  ss = Math.max(0, Math.min(1, ss * (1 + ds)));
  const l2 = Math.max(0, Math.min(1, l + dlum * (1 - Math.abs(2 * l - 1))));
  const C = (1 - Math.abs(2 * l2 - 1)) * ss;
  const X = C * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l2 - C / 2;
  const k = (hh / 60) | 0;
  let R = 0;
  let G = 0;
  let B = 0;
  if (k === 0) {
    R = C; G = X;
  } else if (k === 1) {
    R = X; G = C;
  } else if (k === 2) {
    G = C; B = X;
  } else if (k === 3) {
    G = X; B = C;
  } else if (k === 4) {
    R = X; B = C;
  } else {
    R = C; B = X;
  }
  return [R + m, G + m, B + m];
}

function applyTonePipeline(d: Uint8ClampedArray, w: number, h: number, s: DevelopSettings) {
  const ex = Math.pow(2, s.exp / 50);
  const c = 1 + s.con / 100;
  const hl = s.hl / 100;
  const sh = s.sh / 100;
  const tw = (s.temp / 100) * 0.15;
  const ti = (s.tint / 100) * 0.15;
  const sa = 1 + s.sat / 100;
  const vb = s.vib / 100;
  const vg = s.vig / 100;
  const gr = (s.grain / 100) * 0.25;
  const cx = w / 2;
  const cy = h / 2;
  const md = cx * cx + cy * cy || 1;
  const lu = s.cv && !isIdentityCurve(s.cv) ? buildCurveLuts(s.cv) : null;
  const activeBands = BANDS.map(([name, center]) => ({
    center,
    v: (s.hsl?.[name] || [0, 0, 0]) as [number, number, number],
  })).filter((z) => z.v.some((val) => val !== 0));

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let r = (d[i] / 255) * ex;
    let g = (d[i + 1] / 255) * ex;
    let b = (d[i + 2] / 255) * ex;

    let l = 0.299 * r + 0.587 * g + 0.114 * b;
    l = l < 0 ? 0 : l > 1 ? 1 : l;
    const adj = (sh * (1 - l) * (1 - l) + hl * l * l) * 0.4;
    r += adj + tw + ti / 2;
    g += adj - ti;
    b += adj - tw + ti / 2;

    r = (r - 0.5) * c + 0.5;
    g = (g - 0.5) * c + 0.5;
    b = (b - 0.5) * c + 0.5;

    if (lu) {
      r = lu[0][clampByte(r)] / 255;
      g = lu[1][clampByte(g)] / 255;
      b = lu[2][clampByte(b)] / 255;
    }

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (s.bw) {
      r = g = b = lum;
    } else {
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const factor = sa * (1 + vb * (1 - (mx - mn)));
      r = lum + (r - lum) * factor;
      g = lum + (g - lum) * factor;
      b = lum + (b - lum) * factor;
      if (activeBands.length > 0) {
        const res = hslAdjust(r, g, b, activeBands);
        r = res[0];
        g = res[1];
        b = res[2];
      }
    }

    if (vg > 0) {
      const x = (p % w) - cx;
      const y = ((p / w) | 0) - cy;
      const k = 1 - vg * ((x * x + y * y) / md);
      r *= k;
      g *= k;
      b *= k;
    }

    if (gr > 0) {
      // Deterministic spatial hash grain so previews don't flicker uncontrollably
      const n = (Math.sin(p * 12.9898 + 78.233) * 43758.5453) % 1;
      const offset = (n - 0.5) * gr;
      r += offset;
      g += offset;
      b += offset;
    }

    d[i] = clampByte(r);
    d[i + 1] = clampByte(g);
    d[i + 2] = clampByte(b);
  }
}

function applyDenoise(d: Uint8ClampedArray, w: number, h: number, amt: number) {
  const o = new Uint8ClampedArray(d);
  const k = amt / 100;
  const thr = 10 + amt * 0.4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += o[i + c + (dy * w + dx) * 4];
          }
        }
        const diff = o[i + c] - sum / 9;
        if (Math.abs(diff) < thr) d[i + c] = o[i + c] - diff * k;
      }
    }
  }
}

function applySharpen(d: Uint8ClampedArray, w: number, h: number, amt: number) {
  const o = new Uint8ClampedArray(d);
  const k = (amt / 100) * 1.5;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += o[i + c + (dy * w + dx) * 4];
          }
        }
        d[i + c] = o[i + c] + k * (o[i + c] - sum / 9);
      }
    }
  }
}

function renderGeometry(img: ImageBitmap, s: DevelopSettings, maxDim: number): HTMLCanvasElement {
  const sw = img.width;
  const sh = img.height;
  const q = s.rot % 2;
  let cw = q ? sh : sw;
  let ch = q ? sw : sh;
  if (s.crop !== 'free') {
    const [a, b] = s.crop.split(':').map(Number);
    const ratio = a / b;
    if (cw / ch > ratio) cw = Math.round(ch * ratio);
    else ch = Math.round(cw / ratio);
  }
  const sc = Math.min(1, maxDim / Math.max(cw, ch));
  const W = Math.max(1, Math.round(cw * sc));
  const H = Math.max(1, Math.round(ch * sc));
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  ctx.translate(W / 2, H / 2);
  const rad = ((s.ang || 0) * Math.PI) / 180;
  const kk = Math.cos(Math.abs(rad)) + Math.max(cw / ch, ch / cw) * Math.sin(Math.abs(rad));
  ctx.rotate((s.rot * Math.PI) / 2 + rad);
  if (s.flip) ctx.scale(-1, 1);
  ctx.scale(sc * kk, sc * kk);
  ctx.drawImage(img, -sw / 2, -sh / 2);
  return c;
}

function applyMaskToCanvas(l: StudioLayer): HTMLCanvasElement {
  if (!l.mask) return l.canvas;
  const tmp = cloneCanvas(l.canvas);
  const y = tmp.getContext('2d')!;
  y.globalCompositeOperation = 'destination-in';
  y.drawImage(l.mask, 0, 0);
  return tmp;
}

function blurCanvas(src: HTMLCanvasElement, W: number, H: number, r: number): HTMLCanvasElement {
  const k = Math.max(1.5, r / 2);
  const q = makeCanvas(Math.max(1, Math.ceil(W / k)), Math.max(1, Math.ceil(H / k)));
  const qx = q.getContext('2d')!;
  qx.imageSmoothingQuality = 'high';
  qx.drawImage(src, 0, 0, q.width, q.height);
  const out = makeCanvas(W, H);
  const ox = out.getContext('2d')!;
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(q, 0, 0, W, H);
  return out;
}

export const PhotoStudioTab: React.FC<PhotoStudioTabProps> = ({ activeCase, onUpdateCase }) => {
  const [mode, setMode] = useState<'develop' | 'layers' | 'ai_generator'>('develop');
  const [imgBitmap, setImgBitmap] = useState<ImageBitmap | null>(null);
  const [imgName, setImgName] = useState('photo');
  const [origHash, setOrigHash] = useState('');
  const [meta, setMeta] = useState<{
    source?: string;
    url?: string;
    provenance?: string;
    title?: string;
    assetId?: string;
    origin?: string;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState(
    'Load an image from your device, Picture Finder, or Shared AI Media Library. Your original file is never modified.'
  );
  const [settings, setSettings] = useState<DevelopSettings>(() => cloneSettings(DEFAULT_SETTINGS));
  const [clipboardSettings, setClipboardSettings] = useState<DevelopSettings | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);

  // Shared AI Generator & Media Library State
  const [imageStatus, setImageStatus] = useState<ImageServiceSnapshot | null>(null);
  const [libraryAssets, setLibraryAssets] = useState<MediaAsset[]>([]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiKind, setAiKind] = useState<GeneratedImageKind>('illustration');
  const [aiAspect, setAiAspect] = useState<'1:1' | '16:9' | '4:3' | '3:4' | '9:16'>('16:9');
  const [aiRefAssetId, setAiRefAssetId] = useState('');
  const [aiRefAuthorized, setAiRefAuthorized] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [probingAdapterId, setProbingAdapterId] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // History
  const [devHistory, setDevHistory] = useState<HistoryEntry[]>([]);
  const [devHistIdx, setDevHistIdx] = useState(0);

  // Curves & HSL
  const [activeCurveCh, setActiveCurveCh] = useState<CurveChannel>('m');
  const [selectedCurvePt, setSelectedCurvePt] = useState(-1);
  const [activeHueBand, setActiveHueBand] = useState<HueBand>('red');

  // Layers Compositor State (mutable refs paired with render tick for fluid canvas drawing)
  const [layers, setLayers] = useState<StudioLayer[]>([]);
  const [activeLayerIdx, setActiveLayerIdx] = useState(0);
  const [layerDim, setLayerDim] = useState<{ W: number; H: number }>({ W: 1000, H: 700 });
  const [layerCap, setLayerCap] = useState<number>(1400);
  const [tool, setTool] = useState<StudioTool>('brush');
  const [brushColor, setBrushColor] = useState('#ff3b30');
  const [brushSize, setBrushSize] = useState(14);
  const [textInput, setTextInput] = useState('');
  const [editMask, setEditMask] = useState(false);
  const [layerTick, setLayerTick] = useState(0);

  const layerUndoRef = useRef<StudioLayer[][]>([]);
  const layerRedoRef = useRef<StudioLayer[][]>([]);
  const selRef = useRef<SelectionShape | null>(null);
  const lassoRef = useRef<Array<{ x: number; y: number }> | null>(null);
  const cloneSourceRef = useRef<{ x: number; y: number } | null>(null);
  const clonePickingRef = useRef(false);
  const cloneBufferRef = useRef<HTMLCanvasElement | null>(null);
  const cloneOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const curveDragRef = useRef<number>(-1);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const curveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const persistTimerRef = useRef<number | null>(null);

  const galleryPictures = useMemo(() => {
    const arr = Array.isArray((activeCase as any).pictures) ? ((activeCase as any).pictures as any[]) : [];
    return arr.slice(0, 14);
  }, [activeCase]);

  const savedSettingsMap = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(STUDIO_STORAGE_KEY) || '{}') as Record<string, DevelopSettings>;
    } catch {
      return {};
    }
  }, []);

  const persistDevelopSettings = useCallback((hash: string, s: DevelopSettings) => {
    if (!hash) return;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      try {
        const cur = JSON.parse(localStorage.getItem(STUDIO_STORAGE_KEY) || '{}');
        cur[hash] = s;
        localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(cur));
      } catch {
        // Ignore storage quota restrictions
      }
    }, 450);
  }, []);

  const pushDevHistory = useCallback(
    (label: string, s: DevelopSettings) => {
      setDevHistory((prev) => {
        const sliced = prev.slice(0, devHistIdx + 1);
        const next = [...sliced, { label, s: cloneSettings(s) }].slice(-40);
        setDevHistIdx(next.length - 1);
        return next;
      });
    },
    [devHistIdx]
  );

  const refreshSharedMedia = useCallback(async () => {
    try {
      const [statusRes, assetsRes] = await Promise.all([
        fetchImageServiceStatusApi(),
        fetchMediaAssetsApi(),
      ]);
      setImageStatus(statusRes);
      setLibraryAssets(assetsRes.assets || []);
    } catch {
      // Non-fatal if media endpoint temporarily unavailable
    }
  }, []);

  useEffect(() => {
    void refreshSharedMedia();
    const onUpdated = () => {
      void refreshSharedMedia();
    };
    window.addEventListener('scavenger-media-updated', onUpdated);
    return () => window.removeEventListener('scavenger-media-updated', onUpdated);
  }, [refreshSharedMedia]);

  const rasterizeSvgBlobToPng = async (svgBlob: Blob): Promise<Blob> => {
    const objUrl = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode SVG visual into bitmap.'));
        el.src = objUrl;
      });
      const w = img.naturalWidth > 0 ? img.naturalWidth : 1024;
      const h = img.naturalHeight > 0 ? img.naturalHeight : 768;
      const cv = makeCanvas(w, h);
      const ctx = cv.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(img, 0, 0, w, h);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        cv.toBlob((b) => resolve(b), 'image/png', 0.95)
      );
      if (!pngBlob) throw new Error('Failed converting SVG visual to PNG canvas.');
      return pngBlob;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  const loadBlobIntoStudio = useCallback(
    async (
      blob: Blob,
      name: string,
      imgMeta: {
        source?: string;
        url?: string;
        provenance?: string;
        title?: string;
        assetId?: string;
        origin?: string;
      } | null
    ) => {
      try {
        const origBuf = await blob.arrayBuffer();
        const hash = await sha256Buffer(origBuf);
        let decodeBlob = new Blob([origBuf], { type: blob.type || 'image/jpeg' });
        let bmp: ImageBitmap;
        if ((blob.type || '').toLowerCase().includes('svg')) {
          decodeBlob = await rasterizeSvgBlobToPng(decodeBlob);
          bmp = await createImageBitmap(decodeBlob);
        } else {
          try {
            bmp = await createImageBitmap(decodeBlob);
          } catch {
            decodeBlob = await rasterizeSvgBlobToPng(decodeBlob);
            bmp = await createImageBitmap(decodeBlob);
          }
        }
        const restored = savedSettingsMap[hash]
          ? { ...cloneSettings(DEFAULT_SETTINGS), ...cloneSettings(savedSettingsMap[hash]) }
          : cloneSettings(DEFAULT_SETTINGS);
        setOrigHash(hash);
        setImgBitmap(bmp);
        setImgName((name || 'photo').replace(/\.[^.]+$/, ''));
        setMeta(imgMeta);
        setSettings(restored);
        setDevHistory([{ label: 'Opened', s: cloneSettings(restored) }]);
        setDevHistIdx(0);
        setCompareOriginal(false);
        setMode('develop');
        setStatusMsg(
          `Loaded "${name}" (${bmp.width}×${bmp.height}px · SHA-256 ${hash.slice(0, 12)}…). Original untouched.`
        );
      } catch (err: any) {
        setStatusMsg(`Failed to decode image: ${err?.message || String(err)}`);
      }
    },
    [savedSettingsMap]
  );

  const loadFromPictureUrl = useCallback(
    async (pic: {
      title?: string;
      url: string;
      sourceUrl?: string;
      provenance?: string;
      assetId?: string;
      origin?: string;
      prompt?: string;
    }) => {
      setStatusMsg(`Loading "${pic.title || 'Image'}" into Photo Studio canvas buffer…`);
      try {
        let blob: Blob;
        if (pic.url.startsWith('/api/') || pic.url.startsWith('data:') || pic.url.startsWith('blob:')) {
          const directRes = await fetch(pic.url);
          if (!directRes.ok) throw new Error(`HTTP ${directRes.status}`);
          blob = await directRes.blob();
        } else {
          const proxied = await fetchPictureProxyApi(pic.url);
          const blobRes = await fetch(proxied.dataUrl);
          blob = await blobRes.blob();
        }
        await loadBlobIntoStudio(blob, pic.title || 'studio-image', {
          source: pic.sourceUrl || pic.url,
          url: pic.url,
          provenance:
            pic.provenance ||
            (pic.origin ? `Shared Media Asset (${pic.origin})` : undefined),
          title: pic.title,
          assetId: pic.assetId,
          origin: pic.origin,
        });
      } catch (err: any) {
        setStatusMsg(
          `Could not load image (${err?.message || 'error'}). Download the image from its source link and open it via device upload.`
        );
      }
    },
    [loadBlobIntoStudio]
  );

  // Pick up Picture Finder / Chat handoff on mount AND whenever handoff event fires while mounted
  useEffect(() => {
    const consumeHandoff = (parsed: any) => {
      if (parsed?.url) {
        void loadFromPictureUrl(parsed);
      }
    };
    try {
      const raw = sessionStorage.getItem('scavenger_studio_handoff');
      if (raw) {
        sessionStorage.removeItem('scavenger_studio_handoff');
        consumeHandoff(JSON.parse(raw));
      }
    } catch {
      // Ignore
    }
    const onHandoff = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      try {
        sessionStorage.removeItem('scavenger_studio_handoff');
      } catch {
        // Ignore
      }
      if (detail?.url) {
        consumeHandoff(detail);
      }
    };
    window.addEventListener('scavenger-studio-handoff', onHandoff);
    return () => window.removeEventListener('scavenger-studio-handoff', onHandoff);
  }, [loadFromPictureUrl]);

  const handleGenerateStudioImage = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt || isGeneratingAi) return;
    setIsGeneratingAi(true);
    setAiNotice(null);
    try {
      const res = await generateMediaAssetApi({
        prompt,
        kind: aiKind,
        aspectRatio: aiAspect,
        sourceContext: 'ai_generator',
        caseId: activeCase?.id,
        caseTitle: activeCase?.title,
        referenceAssetId: aiRefAssetId || undefined,
        referenceAuthorized: aiRefAuthorized,
      });
      if (!res.ok) {
        setAiNotice({
          ok: false,
          text: `${res.error} ${res.availabilityDetail}`,
        });
      } else {
        setAiNotice({
          ok: true,
          text: `Generated "${res.asset.title}" via ${res.asset.providerLabel} (${res.asset.model}). Saved to Shared Media Library.`,
        });
        await refreshSharedMedia();
        window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
      }
    } catch (err: any) {
      setAiNotice({
        ok: false,
        text: err?.message || 'Image generation failed.',
      });
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleUploadStudioReference = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setAiNotice({ ok: false, text: 'Please select a PNG, JPEG, or WebP image file.' });
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadMediaReferenceApi({
        name: file.name,
        dataUrl,
        caseId: activeCase?.id,
        caseTitle: activeCase?.title,
        sourceContext: 'photo_studio',
        authorized: aiRefAuthorized,
      });
      setAiRefAssetId(res.asset.id);
      setAiNotice({
        ok: true,
        text: `Reference "${res.asset.title}" added to Shared Media Library.`,
      });
      await refreshSharedMedia();
      window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
    } catch (err: any) {
      setAiNotice({ ok: false, text: err?.message || 'Could not upload reference.' });
    }
  };

  const handleInsertAssetToReport = async (asset: MediaAsset) => {
    try {
      await updateMediaAssetApi(asset.id, {
        insertedIntoReport: true,
        savedToProject: true,
        caseId: activeCase?.id,
        caseTitle: activeCase?.title,
      });
      onUpdateCase((c) => {
        const existing = Array.isArray(c.reportVisuals) ? c.reportVisuals : [];
        if (existing.some((v) => v.assetId === asset.id)) return c;
        const entry: ReportVisualEntry = {
          id: `vis_${uid()}`,
          assetId: asset.id,
          title: asset.title,
          caption: asset.prompt,
          url: asset.url,
          kind: asset.kind,
          origin: asset.origin,
          providerLabel: `${asset.providerLabel} (${asset.model})`,
          sha256: asset.sha256,
          syntheticWarning: asset.syntheticWarning,
          insertedAt: new Date().toISOString(),
          sourceContext: asset.sourceContext,
        };
        return {
          ...c,
          reportVisuals: [...existing, entry],
          audit: [
            {
              at: new Date().toISOString(),
              s: `[Photo Studio / AI Library] Inserted visual "${asset.title}" (${asset.id}) into Report.`,
            },
            ...c.audit,
          ],
        };
      });
      setAiNotice({ ok: true, text: `Inserted "${asset.title}" into current case Report.` });
      await refreshSharedMedia();
      window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
    } catch (err: any) {
      setAiNotice({ ok: false, text: err?.message || 'Failed to insert into report.' });
    }
  };

  const renderDevelopedCanvas = useCallback(
    (maxDim: number, rawSettings?: DevelopSettings) => {
      if (!imgBitmap) return null;
      const s = rawSettings || settings;
      const c = renderGeometry(imgBitmap, s, maxDim);
      const ctx = c.getContext('2d')!;
      const im = ctx.getImageData(0, 0, c.width, c.height);
      applyTonePipeline(im.data, c.width, c.height, s);
      if (s.nr > 0) applyDenoise(im.data, c.width, c.height, s.nr);
      if (s.sharp > 0) applySharpen(im.data, c.width, c.height, s.sharp);
      ctx.putImageData(im, 0, 0);
      return c;
    },
    [imgBitmap, settings]
  );

  const renderLayersComposite = useCallback((): HTMLCanvasElement | null => {
    if (!layers.length) return null;
    const { W, H } = layerDim;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d')!;
    for (const l of layers) {
      if (!l.vis) continue;
      if (l.adj) {
        const im = ctx.getImageData(0, 0, W, H);
        const adjSettings: DevelopSettings = {
          ...cloneSettings(DEFAULT_SETTINGS),
          exp: l.adj.exp,
          con: l.adj.con,
          sat: l.adj.sat,
          temp: l.adj.temp,
          bw: l.adj.bw,
        };
        applyTonePipeline(im.data, W, H, adjSettings);
        const t = makeCanvas(W, H);
        t.getContext('2d')!.putImageData(im, 0, 0);
        ctx.globalAlpha = l.op / 100;
        ctx.globalCompositeOperation = 'source-over';
        const wrapped: StudioLayer = { ...l, canvas: t };
        ctx.drawImage(applyMaskToCanvas(wrapped), 0, 0);
        continue;
      }
      ctx.globalAlpha = l.op / 100;
      ctx.globalCompositeOperation = l.bl;
      ctx.drawImage(applyMaskToCanvas(l), 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return c;
  }, [layerDim, layers]);

  const drawHistogram = useCallback((cv: HTMLCanvasElement) => {
    const hc = histCanvasRef.current;
    if (!hc) return;
    const d = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height).data;
    const bins = [new Array(256).fill(0), new Array(256).fill(0), new Array(256).fill(0)];
    for (let i = 0; i < d.length; i += 16) {
      bins[0][d[i]]++;
      bins[1][d[i + 1]]++;
      bins[2][d[i + 2]]++;
    }
    const maxVal = Math.max(...bins.flat()) || 1;
    const x = hc.getContext('2d')!;
    x.clearRect(0, 0, 256, 60);
    (['rgba(255,75,75,0.75)', 'rgba(65,210,115,0.75)', 'rgba(75,140,255,0.75)'] as const).forEach(
      (col, chIdx) => {
        x.strokeStyle = col;
        x.lineWidth = 1.25;
        x.beginPath();
        for (let i = 0; i < 256; i++) {
          const y = 60 - (bins[chIdx][i] / maxVal) * 56;
          if (i === 0) x.moveTo(i, y);
          else x.lineTo(i, y);
        }
        x.stroke();
      }
    );
  }, []);

  const drawCurveEditor = useCallback(() => {
    const c = curveCanvasRef.current;
    if (!c) return;
    const x = c.getContext('2d')!;
    const pts = settings.cv[activeCurveCh];
    const colMap: Record<CurveChannel, string> = {
      m: '#E2E8F0',
      r: '#F87171',
      g: '#4ADE80',
      b: '#60A5FA',
    };
    const col = colMap[activeCurveCh];
    x.clearRect(0, 0, 256, 256);
    x.strokeStyle = '#2A2E39';
    x.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      x.beginPath();
      x.moveTo(i * 64, 0);
      x.lineTo(i * 64, 256);
      x.moveTo(0, i * 64);
      x.lineTo(256, i * 64);
      x.stroke();
    }
    x.strokeStyle = '#475569';
    x.beginPath();
    x.moveTo(0, 256);
    x.lineTo(256, 0);
    x.stroke();

    const L = buildSplineLut(pts);
    x.strokeStyle = col;
    x.lineWidth = 2;
    x.beginPath();
    for (let i = 0; i < 256; i++) {
      const y = 255 - L[i];
      if (i === 0) x.moveTo(i, y);
      else x.lineTo(i, y);
    }
    x.stroke();

    pts.forEach((pt, idx) => {
      x.fillStyle = idx === selectedCurvePt ? '#FACC15' : col;
      x.beginPath();
      x.arc(pt[0], 255 - pt[1], idx === selectedCurvePt ? 6.5 : 4.5, 0, Math.PI * 2);
      x.fill();
    });
  }, [activeCurveCh, selectedCurvePt, settings.cv]);

  const redrawMainCanvas = useCallback(() => {
    const cv = mainCanvasRef.current;
    if (!cv) return;
    let rendered: HTMLCanvasElement | null = null;
    if (mode === 'develop') {
      if (!imgBitmap) return;
      rendered = compareOriginal
        ? renderGeometry(imgBitmap, settings, 960)
        : renderDevelopedCanvas(960);
    } else {
      rendered = renderLayersComposite();
    }
    if (!rendered) return;
    cv.width = rendered.width;
    cv.height = rendered.height;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(rendered, 0, 0);

    if (mode === 'develop') {
      drawHistogram(cv);
    } else if (selRef.current) {
      ctx.save();
      ctx.lineWidth = Math.max(1.2, layerDim.W / 420);
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke(selRef.current.shape);
      ctx.lineDashOffset = 7;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke(selRef.current.shape);
      ctx.restore();
    }
  }, [
    compareOriginal,
    drawHistogram,
    imgBitmap,
    layerDim.W,
    mode,
    renderDevelopedCanvas,
    renderLayersComposite,
    settings,
  ]);

  useEffect(() => {
    redrawMainCanvas();
  }, [redrawMainCanvas, layerTick]);

  useEffect(() => {
    if (mode === 'develop') drawCurveEditor();
  }, [drawCurveEditor, mode]);

  // Helper: snapshot layers for Undo/Redo
  const cloneLayerObj = (l: StudioLayer): StudioLayer => ({
    ...l,
    canvas: cloneCanvas(l.canvas),
    mask: l.mask ? cloneCanvas(l.mask) : null,
    adj: l.adj ? { ...l.adj } : null,
  });

  const snapshotLayers = () => {
    const cap = layerDim.W * layerDim.H > 2.5e6 ? 4 : 8;
    layerUndoRef.current = [...layerUndoRef.current, layers.map(cloneLayerObj)].slice(-cap);
    layerRedoRef.current = [];
  };

  const makeBlankLayer = (name: string, src?: HTMLCanvasElement, W = layerDim.W, H = layerDim.H): StudioLayer => {
    const canvas = makeCanvas(W, H);
    if (src) canvas.getContext('2d')!.drawImage(src, 0, 0, W, H);
    return {
      id: 'lyr_' + uid(),
      name,
      canvas,
      mask: null,
      vis: true,
      op: 100,
      bl: 'source-over',
      adj: null,
    };
  };

  const sendToLayers = () => {
    const developed = renderDevelopedCanvas(layerCap);
    if (!developed) return;
    const W = developed.width;
    const H = developed.height;
    setLayerDim({ W, H });
    const baseLayer = makeBlankLayer('Photo (Developed)', developed, W, H);
    layerUndoRef.current = [];
    layerRedoRef.current = [];
    selRef.current = null;
    setLayers([baseLayer]);
    setActiveLayerIdx(0);
    setEditMask(false);
    setMode('layers');
    setStatusMsg(`Transferred to Layers compositor (${W}×${H}px).`);
  };

  // Layer pointer drawing tools
  const canvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = mainCanvasRef.current!;
    const rect = cv.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * cv.width) / rect.width,
      y: ((e.clientY - rect.top) * cv.height) / rect.height,
    };
  };

  const clipSelection = (ctx: CanvasRenderingContext2D) => {
    if (!selRef.current) return;
    if (selRef.current.inv) {
      const p = new Path2D();
      p.rect(0, 0, layerDim.W, layerDim.H);
      p.addPath(selRef.current.shape);
      ctx.clip(p, 'evenodd');
    } else {
      ctx.clip(selRef.current.shape);
    }
  };

  const getPaintTargetCtx = (L: StudioLayer) =>
    (editMask && L.mask ? L.mask : L.canvas).getContext('2d')!;

  const drawBrushSegment = (ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, L: StudioLayer) => {
    ctx.save();
    clipSelection(ctx);
    const paintingMask = editMask && Boolean(L.mask);
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = paintingMask ? '#ffffff' : brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x + 0.01, b.y);
    ctx.stroke();
    ctx.restore();
  };

  const cloneStamp = (ctx: CanvasRenderingContext2D, p: { x: number; y: number }) => {
    if (!cloneBufferRef.current || !cloneOffsetRef.current) return;
    const r = brushSize / 2;
    const d = Math.max(2, Math.ceil(r * 2));
    const tmp = makeCanvas(d, d);
    const y = tmp.getContext('2d')!;
    y.drawImage(
      cloneBufferRef.current,
      p.x + cloneOffsetRef.current.dx - r,
      p.y + cloneOffsetRef.current.dy - r,
      d,
      d,
      0,
      0,
      d,
      d
    );
    y.globalCompositeOperation = 'destination-in';
    const grad = y.createRadialGradient(r, r, r * 0.38, r, r, r);
    grad.addColorStop(0, '#000');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    y.fillStyle = grad;
    y.fillRect(0, 0, d, d);
    ctx.save();
    clipSelection(ctx);
    ctx.drawImage(tmp, p.x - r, p.y - r);
    ctx.restore();
  };

  const handleMainPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'layers') return;
    const L = layers[activeLayerIdx];
    if (!L) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = canvasPoint(e);

    if (L.adj && !(editMask && L.mask) && !['srect', 'sell', 'lasso'].includes(tool)) {
      setStatusMsg('Add a mask on this Adjustment layer and enable "Paint on MASK" to paint selective adjustments.');
      return;
    }

    if (tool === 'clone') {
      if (clonePickingRef.current) {
        cloneSourceRef.current = p;
        clonePickingRef.current = false;
        setStatusMsg('Clone source captured. Paint onto the target region.');
        return;
      }
      if (!cloneSourceRef.current) {
        setStatusMsg('Click "Set clone source" first, then click the pixel region to copy from.');
        return;
      }
      snapshotLayers();
      cloneBufferRef.current = cloneCanvas(L.canvas);
      cloneOffsetRef.current = { dx: cloneSourceRef.current.x - p.x, dy: cloneSourceRef.current.y - p.y };
      pointerDownRef.current = p;
      cloneStamp(L.canvas.getContext('2d')!, p);
      setLayerTick((t) => t + 1);
      return;
    }

    if (tool === 'srect' || tool === 'sell' || tool === 'lasso') {
      pointerDownRef.current = p;
      lassoRef.current = [p];
      return;
    }

    snapshotLayers();
    pointerDownRef.current = p;
    const ctx = getPaintTargetCtx(L);
    if (tool === 'text') {
      ctx.save();
      clipSelection(ctx);
      ctx.fillStyle = editMask && L.mask ? '#ffffff' : brushColor;
      ctx.font = `${Math.max(12, brushSize * 2)}px sans-serif`;
      ctx.fillText(textInput.trim() || 'Annotation', p.x, p.y);
      ctx.restore();
      pointerDownRef.current = null;
    } else if (tool === 'brush' || tool === 'eraser') {
      drawBrushSegment(ctx, p, p, L);
    }
    setLayerTick((t) => t + 1);
  };

  const handleMainPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerDownRef.current;
    if (!down || mode !== 'layers') return;
    const L = layers[activeLayerIdx];
    if (!L) return;
    const p = canvasPoint(e);

    if (tool === 'clone') {
      const ctx = L.canvas.getContext('2d')!;
      const dist = Math.hypot(p.x - down.x, p.y - down.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(2, brushSize / 4)));
      for (let i = 1; i <= steps; i++) {
        cloneStamp(ctx, {
          x: down.x + ((p.x - down.x) * i) / steps,
          y: down.y + ((p.y - down.y) * i) / steps,
        });
      }
      pointerDownRef.current = p;
    } else if (tool === 'brush' || tool === 'eraser') {
      drawBrushSegment(getPaintTargetCtx(L), down, p, L);
      pointerDownRef.current = p;
    } else if (tool === 'move') {
      const ctx = L.canvas.getContext('2d')!;
      const tmp = cloneCanvas(L.canvas);
      ctx.clearRect(0, 0, layerDim.W, layerDim.H);
      ctx.drawImage(tmp, p.x - down.x, p.y - down.y);
      pointerDownRef.current = p;
    } else if (tool === 'lasso') {
      lassoRef.current?.push(p);
    }

    redrawMainCanvas();

    if ((tool === 'lasso' || tool === 'srect' || tool === 'sell') && mainCanvasRef.current) {
      const ctx = mainCanvasRef.current.getContext('2d')!;
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = Math.max(1.2, layerDim.W / 400);
      if (tool === 'lasso' && lassoRef.current) {
        ctx.beginPath();
        lassoRef.current.forEach((pt, idx) => (idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.stroke();
      } else {
        ctx.strokeRect(down.x, down.y, p.x - down.x, p.y - down.y);
      }
      ctx.restore();
    }
  };

  const handleMainPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerDownRef.current;
    if (!down || mode !== 'layers') return;
    const p = canvasPoint(e);
    const L = layers[activeLayerIdx];

    if (tool === 'srect' || tool === 'sell') {
      const shape = new Path2D();
      if (tool === 'srect') {
        shape.rect(down.x, down.y, p.x - down.x, p.y - down.y);
      } else {
        shape.ellipse(
          (down.x + p.x) / 2,
          (down.y + p.y) / 2,
          Math.abs(p.x - down.x) / 2,
          Math.abs(p.y - down.y) / 2,
          0,
          0,
          Math.PI * 2
        );
      }
      selRef.current =
        Math.abs(p.x - down.x) > 3 && Math.abs(p.y - down.y) > 3 ? { shape, inv: false } : null;
    } else if (tool === 'lasso') {
      if (lassoRef.current && lassoRef.current.length > 2) {
        const shape = new Path2D();
        lassoRef.current.forEach((z, i) => (i ? shape.lineTo(z.x, z.y) : shape.moveTo(z.x, z.y)));
        shape.closePath();
        selRef.current = { shape, inv: false };
      }
      lassoRef.current = null;
    } else if ((tool === 'rect' || tool === 'ellipse') && L) {
      const ctx = getPaintTargetCtx(L);
      ctx.save();
      clipSelection(ctx);
      ctx.fillStyle = editMask && L.mask ? '#ffffff' : brushColor;
      ctx.beginPath();
      if (tool === 'rect') ctx.rect(down.x, down.y, p.x - down.x, p.y - down.y);
      else
        ctx.ellipse(
          (down.x + p.x) / 2,
          (down.y + p.y) / 2,
          Math.abs(p.x - down.x) / 2,
          Math.abs(p.y - down.y) / 2,
          0,
          0,
          Math.PI * 2
        );
      ctx.fill();
      ctx.restore();
    }

    pointerDownRef.current = null;
    setLayerTick((t) => t + 1);
  };

  // Export final image + cryptographic provenance log
  const handleExport = async (fmt: 'jpeg' | 'png' | 'webp') => {
    const outCanvas =
      mode === 'develop' ? renderDevelopedCanvas(4096) : renderLayersComposite();
    if (!outCanvas) return;

    const edits: string[] =
      mode === 'develop'
        ? (Object.keys(DEFAULT_SETTINGS) as Array<keyof DevelopSettings>)
            .filter((k) => JSON.stringify(settings[k]) !== JSON.stringify(DEFAULT_SETTINGS[k]))
            .map((k) => `${k}=${JSON.stringify(settings[k])}`)
        : [
            `layers: ${layers
              .map(
                (l) =>
                  `${l.name}${l.adj ? ' [adj]' : ''}${l.mask ? ' [mask]' : ''}${l.vis ? '' : ' (hidden)'}`
              )
              .join(', ')}`,
          ];

    const mime =
      fmt === 'png' ? 'image/png' : fmt === 'webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) => outCanvas.toBlob(resolve, mime, 0.92));
    if (!blob) return;
    const exportHash = await sha256Buffer(await blob.arrayBuffer());
    const outName = `${imgName}-edited.${fmt === 'jpeg' ? 'jpg' : fmt}`;

    onUpdateCase((c) => {
      const existingChecks = Array.isArray((c as any).imageChecks) ? (c as any).imageChecks : [];
      return {
        ...c,
        imageChecks: [
          {
            id: 'imgchk_' + uid(),
            name: outName,
            size: blob.size,
            type: mime,
            date: new Date().toISOString(),
            hash: exportHash,
            parentHash: origHash || 'unknown',
            dims: `${outCanvas.width} × ${outCanvas.height}px`,
            edited: true,
            edits,
            sourceMeta: meta,
          },
          ...existingChecks,
        ],
        audit: [
          {
            at: new Date().toISOString(),
            s: `[Photo Studio] Exported edited copy "${outName}" (${outCanvas.width}×${outCanvas.height}, SHA-256 ${exportHash.slice(0, 14)}…, parent ${origHash.slice(0, 12) || 'n/a'}).`,
          },
          ...c.audit,
        ],
      };
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = outName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatusMsg(
      `Exported "${outName}" (${exportHash.slice(0, 14)}…) and logged provenance record linking to original fingerprint.`
    );
  };

  // Curve pointer mapping
  const curveCoord = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(255, Math.round(((e.clientX - rect.left) * 256) / rect.width))),
      Math.max(0, Math.min(255, Math.round(255 - ((e.clientY - rect.top) * 256) / rect.height))),
    ];
  };

  const activeLayer = layers[activeLayerIdx] || null;
  const activeHueValues = settings.hsl[activeHueBand] || [0, 0, 0];

  return (
    <div className="space-y-4">
      {/* Studio Header & Provenance Banner */}
      <section className="p-5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-[#2A2E39] rounded-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-[#D1D4DC] flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              SCAVENGER Photo Studio — Non-Destructive Develop &amp; Layers
            </h2>
            <p className="text-xs text-stone-600 dark:text-[#94A3B8] mt-1">
              Full non-destructive RAW-style tone, cubic spline curves, 8-band HSL mixer, and raster compositor with SHA-256 provenance logging.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md cursor-pointer hover:bg-blue-800 whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Open Image File
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadBlobIntoStudio(file, file.name, null);
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setMode('develop')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border ${
                mode === 'develop'
                  ? 'bg-stone-900 dark:bg-blue-600 text-white border-stone-900 dark:border-blue-600'
                  : 'border-stone-300 dark:border-[#2A2E39] text-stone-700 dark:text-[#CBD5E1]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 inline mr-1.5" />
              Develop Engine
            </button>
            <button
              type="button"
              onClick={() => {
                if (layers.length === 0 && imgBitmap) sendToLayers();
                else setMode('layers');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border ${
                mode === 'layers'
                  ? 'bg-stone-900 dark:bg-blue-600 text-white border-stone-900 dark:border-blue-600'
                  : 'border-stone-300 dark:border-[#2A2E39] text-stone-700 dark:text-[#CBD5E1]'
              }`}
            >
              <LayersIcon className="w-3.5 h-3.5 inline mr-1.5" />
              Layers ({layers.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('ai_generator');
                void refreshSharedMedia();
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border ${
                mode === 'ai_generator'
                  ? 'bg-stone-900 dark:bg-blue-600 text-white border-stone-900 dark:border-blue-600'
                  : 'border-stone-300 dark:border-[#2A2E39] text-stone-700 dark:text-[#CBD5E1]'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 inline mr-1.5" />
              AI Generator &amp; Library ({libraryAssets.length})
            </button>
          </div>
        </div>

        {/* Epistemic Provenance Notice */}
        <div className="p-3 rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
          <span>
            <strong>Evidentiary Integrity:</strong> Original uploads are never altered. AI-generated and edited assets are permanently marked synthetic/non-evidentiary with SHA-256 provenance tracking.
          </span>
        </div>

        {/* Picture Finder Gallery Loader */}
        {galleryPictures.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-stone-500 dark:text-[#94A3B8]">
              Open From Picture Finder Results (loaded CORS-safely via local server proxy):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {galleryPictures.map((pic, i) => (
                <button
                  key={pic.id || i}
                  type="button"
                  onClick={() => void loadFromPictureUrl(pic)}
                  className="px-2.5 py-1 text-[11px] border border-stone-200 dark:border-[#2A2E39] rounded hover:bg-stone-100 dark:hover:bg-[#131722] text-stone-700 dark:text-[#CBD5E1]"
                >
                  {String(pic.title || 'Picture').slice(0, 28)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="text-xs font-mono-tabular text-stone-600 dark:text-[#94A3B8]" aria-live="polite">
          {statusMsg}
        </div>
      </section>

      {/* AI Generator & Shared Media Library Mode */}
      {mode === 'ai_generator' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Shared AI Image Generator Form */}
            <section className="xl:col-span-6 p-5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-[#2A2E39] rounded-lg space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-[#D1D4DC] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Shared AI Image Generator
                </h3>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                    imageStatus && imageStatus.readyAdapterCount > 0
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {imageStatus
                    ? `${imageStatus.readyAdapterCount} ready adapter(s)`
                    : 'Checking adapters...'}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-[#94A3B8] mb-1">
                    Visual Description / Prompt
                  </label>
                  <textarea
                    rows={3}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Describe the illustration, conceptual diagram, timeline graphic, or visual to create..."
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded-md text-stone-900 dark:text-[#E2E8F0]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-stone-600 dark:text-[#94A3B8] mb-1">
                      Visual Kind
                    </label>
                    <select
                      value={aiKind}
                      onChange={(e) => setAiKind(e.target.value as GeneratedImageKind)}
                      className="w-full px-2.5 py-2 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded-md"
                    >
                      <option value="illustration">Illustration</option>
                      <option value="diagram">Diagram / Architecture</option>
                      <option value="report_visual">Report Visual</option>
                      <option value="artwork">Editorial Artwork</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-stone-600 dark:text-[#94A3B8] mb-1">
                      Aspect Ratio
                    </label>
                    <select
                      value={aiAspect}
                      onChange={(e) =>
                        setAiAspect(e.target.value as '1:1' | '16:9' | '4:3' | '3:4' | '9:16')
                      }
                      className="w-full px-2.5 py-2 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded-md"
                    >
                      <option value="16:9">16:9 (Widescreen Report)</option>
                      <option value="4:3">4:3 (Editorial Diagram)</option>
                      <option value="1:1">1:1 (Square)</option>
                      <option value="3:4">3:4 (Portrait)</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 rounded-md border border-stone-200 dark:border-[#2A2E39] bg-stone-50 dark:bg-[#131722] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-stone-700 dark:text-[#CBD5E1]">
                      Optional Reference / Edit Source
                    </span>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-300 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] cursor-pointer hover:bg-stone-100 dark:hover:bg-[#262B38]">
                      <Upload className="w-3 h-3" />
                      Upload Reference
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadStudioReference(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <select
                    value={aiRefAssetId}
                    onChange={(e) => setAiRefAssetId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-[#1E222D] border border-stone-300 dark:border-[#2A2E39] rounded"
                  >
                    <option value="">None (generate fresh visual)</option>
                    {libraryAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title} ({a.origin === 'uploaded_reference' ? 'Ref' : 'Gen'})
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={aiRefAuthorized}
                      onChange={(e) => setAiRefAuthorized(e.target.checked)}
                    />
                    <span>Authorise reference image for AI transformation</span>
                  </label>
                </div>

                {aiNotice && (
                  <div
                    className={`p-3 rounded-md border text-xs ${
                      aiNotice.ok
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                        : 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {aiNotice.text}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isGeneratingAi || !aiPrompt.trim()}
                  onClick={() => void handleGenerateStudioImage()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
                >
                  {isGeneratingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {isGeneratingAi ? 'Generating Visual...' : 'Generate Visual into Shared Library'}
                </button>
              </div>
            </section>

            {/* Provider Independence & Adapter Governance */}
            <section className="xl:col-span-6 p-5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-[#2A2E39] rounded-lg space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-[#D1D4DC]">
                  Image Provider Adapters &amp; Routing
                </h3>
                {imageStatus && (
                  <div className="flex items-center gap-2">
                    <span className="text-stone-500 dark:text-[#94A3B8]">Policy:</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = await updateImagePolicyApi({
                          mode: imageStatus.policy.mode === 'auto' ? 'manual' : 'auto',
                        });
                        setImageStatus(next);
                      }}
                      className="px-2.5 py-1 rounded border border-stone-300 dark:border-[#2A2E39] font-medium hover:bg-stone-100 dark:hover:bg-[#262B38]"
                    >
                      {imageStatus.policy.mode === 'auto' ? 'Auto Failover' : 'Manual Selection'}
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {(imageStatus?.adapters || []).map((ad) => (
                  <div
                    key={ad.id}
                    className="p-3 rounded-md border border-stone-200 dark:border-[#2A2E39] bg-stone-50 dark:bg-[#131722] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-[#E2E8F0]">
                          {ad.label}
                        </span>
                        <span className="ml-2 font-mono-tabular text-[10px] text-stone-500">
                          {ad.model} · {ad.tier.toUpperCase()}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          ad.availability === 'ready'
                            ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                            : ad.availability === 'paid_locked'
                              ? 'bg-stone-500/15 text-stone-600 dark:text-stone-400'
                              : 'bg-amber-600/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {ad.availability.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-600 dark:text-[#94A3B8]">
                      {ad.availabilityDetail}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={probingAdapterId === ad.id}
                        onClick={async () => {
                          setProbingAdapterId(ad.id);
                          try {
                            const probe = await probeImageAdapterApi(ad.id);
                            setImageStatus(probe.snapshot);
                            setAiNotice({ ok: probe.ok, text: probe.message });
                          } finally {
                            setProbingAdapterId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-stone-300 dark:border-[#2A2E39] hover:bg-stone-100 dark:hover:bg-[#1E222D]"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${probingAdapterId === ad.id ? 'animate-spin' : ''}`}
                        />
                        Probe
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await updateImageAdapterApi({
                            id: ad.id,
                            enabled: !ad.enabled,
                          });
                          setImageStatus(next);
                        }}
                        className="px-2 py-0.5 rounded border border-stone-300 dark:border-[#2A2E39] hover:bg-stone-100 dark:hover:bg-[#1E222D]"
                      >
                        {ad.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Shared Media Library (Chat + Studio + AI Generator Unified Assets) */}
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-[#2A2E39] rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-[#D1D4DC] flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Shared Studio, AI Generator &amp; Chat Media Library ({libraryAssets.length})
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-[#94A3B8]">
                  Every image generated in ADRE Chat, SCAVENGER/ASCENT Chat, or AI Generator appears here and can be opened directly onto the Photo Studio canvas or inserted into reports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshSharedMedia()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-[#2A2E39] rounded hover:bg-stone-100 dark:hover:bg-[#262B38]"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>

            {libraryAssets.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-[#94A3B8]">
                No shared assets generated or uploaded yet. Generate an image above or ask ADRE / ASCENT Chat to create one.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {libraryAssets.map((asset) => {
                  const inReport =
                    asset.insertedIntoReport ||
                    Boolean(activeCase?.reportVisuals?.some((v) => v.assetId === asset.id));
                  return (
                    <div
                      key={asset.id}
                      className="rounded-lg border border-stone-200 dark:border-[#2A2E39] bg-stone-50 dark:bg-[#131722] p-3 space-y-2 text-xs flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="px-2 py-0.5 rounded font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            {asset.origin === 'uploaded_reference'
                              ? 'UPLOADED REFERENCE'
                              : 'SYNTHETIC / NOT EVIDENCE'}
                          </span>
                          <span className="font-mono-tabular text-stone-500 dark:text-[#94A3B8]">
                            {asset.sourceContext}
                          </span>
                        </div>
                        <div className="h-44 rounded border border-stone-300 dark:border-[#2A2E39] bg-[#0B0E14] flex items-center justify-center overflow-hidden">
                          <img
                            src={asset.url}
                            alt={asset.title}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="font-semibold text-stone-900 dark:text-[#E2E8F0] truncate">
                          {asset.title}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-[#94A3B8] line-clamp-2">
                          {asset.prompt}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-stone-500">
                          {asset.providerLabel} · SHA {asset.sha256.slice(0, 10)}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-stone-200 dark:border-[#2A2E39]">
                        <button
                          type="button"
                          onClick={() =>
                            void loadFromPictureUrl({
                              title: asset.title,
                              url: asset.url,
                              assetId: asset.id,
                              origin: asset.origin,
                              prompt: asset.prompt,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-700 text-white font-medium hover:bg-blue-800"
                        >
                          <Camera className="w-3 h-3" /> Open on Canvas
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAiRefAssetId(asset.id);
                            setAiRefAuthorized(true);
                            setAiNotice({
                              ok: true,
                              text: `Selected "${asset.title}" as reference image for editing/derivation.`,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-300 dark:border-[#2A2E39] hover:bg-stone-100 dark:hover:bg-[#1E222D]"
                        >
                          <Wand2 className="w-3 h-3" /> Use as Ref
                        </button>
                        <button
                          type="button"
                          disabled={asset.savedToProject}
                          onClick={async () => {
                            await updateMediaAssetApi(asset.id, {
                              savedToProject: true,
                              caseId: activeCase?.id,
                              caseTitle: activeCase?.title,
                            });
                            await refreshSharedMedia();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-300 dark:border-[#2A2E39] disabled:opacity-60"
                        >
                          {asset.savedToProject ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" /> In Project
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3 h-3" /> Save to Project
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={inReport}
                          onClick={() => void handleInsertAssetToReport(asset)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-300 dark:border-[#2A2E39] disabled:opacity-60"
                        >
                          {inReport ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" /> In Report
                            </>
                          ) : (
                            <>
                              <FilePlus2 className="w-3 h-3" /> Insert to Report
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
      /* Main Studio Workspace */
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Center Dark Neutral Viewport Matte */}
        <section className="xl:col-span-7 bg-[#131722] border border-[#2A2E39] rounded-lg p-4 space-y-3">
          {!imgBitmap && layers.length === 0 ? (
            <div className="h-96 flex flex-col items-center justify-center text-center border border-dashed border-[#2A2E39] rounded-md text-[#94A3B8] p-6 space-y-3">
              <Camera className="w-9 h-9 text-[#475569]" />
              <div className="text-sm font-medium text-[#E2E8F0]">No Image Active in Studio</div>
              <p className="text-xs max-w-md">
                Open a photo from your device above or click <strong>Open in Studio →</strong> on any Picture Finder result to inspect curves, histograms, masks, and export with provenance.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <canvas
                ref={mainCanvasRef}
                onPointerDown={handleMainPointerDown}
                onPointerMove={handleMainPointerMove}
                onPointerUp={handleMainPointerUp}
                className="max-w-full max-h-[640px] object-contain rounded border border-[#2A2E39] touch-none cursor-crosshair bg-[#0B0E14]"
              />
            </div>
          )}

          {mode === 'develop' && imgBitmap && (
            <div className="pt-2 border-t border-[#2A2E39] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>Live RGB Histogram (256 bins)</span>
                {compareOriginal && (
                  <span className="text-amber-400 font-semibold">Showing Unedited Original</span>
                )}
              </div>
              <canvas
                ref={histCanvasRef}
                width={256}
                height={60}
                className="w-full h-16 bg-[#0B0E14] rounded border border-[#2A2E39]"
              />
            </div>
          )}

          {/* Export Bar */}
          {(imgBitmap || layers.length > 0) && (
            <div className="pt-3 border-t border-[#2A2E39] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleExport('jpeg')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JPEG
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport('png')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1E222D] text-[#E2E8F0] border border-[#2A2E39] rounded hover:bg-[#262B38]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export PNG
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport('webp')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1E222D] text-[#E2E8F0] border border-[#2A2E39] rounded hover:bg-[#262B38]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export WebP
                </button>
              </div>
              {mode === 'develop' && imgBitmap && (
                <button
                  type="button"
                  onClick={sendToLayers}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800"
                >
                  <LayersIcon className="w-3.5 h-3.5" />
                  Send to Layers →
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right Controls Panel */}
        <section className="xl:col-span-5 bg-white dark:bg-[#1E222D] border border-stone-200 dark:border-[#2A2E39] rounded-lg p-5 space-y-5 max-h-[820px] overflow-y-auto">
          {mode === 'develop' ? (
            <>
              {/* Look Presets & Transform Quick Bar */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-stone-900 dark:text-[#D1D4DC]">
                  Presets &amp; Geometry
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(PRESETS).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        const next: DevelopSettings = {
                          ...cloneSettings(DEFAULT_SETTINGS),
                          rot: settings.rot,
                          flip: settings.flip,
                          crop: settings.crop,
                          ang: settings.ang,
                          ...PRESETS[preset],
                        };
                        setSettings(next);
                        persistDevelopSettings(origHash, next);
                        pushDevHistory(`Preset: ${preset}`, next);
                      }}
                      className="px-2.5 py-1 text-xs border border-stone-300 dark:border-[#2A2E39] rounded hover:bg-stone-100 dark:hover:bg-[#131722] text-stone-800 dark:text-[#CBD5E1]"
                    >
                      <Sparkles className="w-3 h-3 inline mr-1 text-blue-500" />
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...settings, rot: (settings.rot + 1) % 4 };
                      setSettings(next);
                      persistDevelopSettings(origHash, next);
                      pushDevHistory('Rotate 90°', next);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                  >
                    <RotateCw className="w-3 h-3" /> Rotate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...settings, flip: !settings.flip };
                      setSettings(next);
                      persistDevelopSettings(origHash, next);
                      pushDevHistory('Flip', next);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                  >
                    <FlipHorizontal className="w-3 h-3" /> Flip
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareOriginal((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 border rounded ${
                      compareOriginal
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'border-stone-300 dark:border-[#2A2E39]'
                    }`}
                  >
                    <Eye className="w-3 h-3" /> Compare Original
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setClipboardSettings(cloneSettings(settings));
                      setStatusMsg('Develop settings copied.');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                  <button
                    type="button"
                    disabled={!clipboardSettings}
                    onClick={() => {
                      if (!clipboardSettings) return;
                      const next = cloneSettings(clipboardSettings);
                      setSettings(next);
                      persistDevelopSettings(origHash, next);
                      pushDevHistory('Paste Settings', next);
                    }}
                    className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                  >
                    Paste
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = cloneSettings(DEFAULT_SETTINGS);
                      setSettings(next);
                      persistDevelopSettings(origHash, next);
                      pushDevHistory('Reset', next);
                    }}
                    className="px-2 py-1 text-red-600 border border-red-200 dark:border-red-900/40 rounded"
                  >
                    Reset
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.bw}
                      onChange={(e) => {
                        const next = { ...settings, bw: e.target.checked };
                        setSettings(next);
                        persistDevelopSettings(origHash, next);
                        pushDevHistory('Black & White', next);
                      }}
                    />
                    Black &amp; White
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5 text-stone-500" />
                    Crop:
                    <select
                      value={settings.crop}
                      onChange={(e) => {
                        const next = { ...settings, crop: e.target.value as DevelopSettings['crop'] };
                        setSettings(next);
                        persistDevelopSettings(origHash, next);
                        pushDevHistory(`Crop ${next.crop}`, next);
                      }}
                      className="px-2 py-1 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded"
                    >
                      {['free', '1:1', '4:5', '3:2', '16:9'].map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* 13 Develop Sliders */}
              <div className="pt-3 border-t border-stone-200 dark:border-[#2A2E39] grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                {SLIDERS.map(([key, label, min, max, step]) => (
                  <div key={String(key)}>
                    <div className="flex justify-between text-[11px] text-stone-700 dark:text-[#CBD5E1]">
                      <span>{label}</span>
                      <span className="font-mono-tabular">{String(settings[key])}</span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step || 1}
                      value={Number(settings[key])}
                      onChange={(e) => {
                        const next = { ...settings, [key]: Number(e.target.value) };
                        setSettings(next);
                        persistDevelopSettings(origHash, next);
                      }}
                      onMouseUp={() => pushDevHistory(label, settings)}
                      onTouchEnd={() => pushDevHistory(label, settings)}
                      className="w-full accent-blue-600"
                    />
                  </div>
                ))}
              </div>

              {/* Tone Curves Spline Editor */}
              <div className="pt-3 border-t border-stone-200 dark:border-[#2A2E39] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-900 dark:text-[#D1D4DC]">
                    Tone Curve (Hermite Spline)
                  </span>
                  <div className="flex gap-1">
                    {(['m', 'r', 'g', 'b'] as CurveChannel[]).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setActiveCurveCh(ch);
                          setSelectedCurvePt(-1);
                        }}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                          activeCurveCh === ch
                            ? 'bg-blue-600 text-white'
                            : 'border border-stone-300 dark:border-[#2A2E39] text-stone-700 dark:text-[#CBD5E1]'
                        }`}
                      >
                        {ch === 'm' ? 'RGB' : ch.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <canvas
                    ref={curveCanvasRef}
                    width={256}
                    height={256}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const p = curveCoord(e);
                      const pts = settings.cv[activeCurveCh].slice();
                      let best = -1;
                      let minDist = 18;
                      pts.forEach((z, idx) => {
                        const d = Math.hypot(z[0] - p[0], z[1] - p[1]);
                        if (d < minDist) {
                          minDist = d;
                          best = idx;
                        }
                      });
                      if (best < 0) {
                        pts.push(p);
                        pts.sort((a, b) => a[0] - b[0]);
                        best = pts.findIndex((z) => z[0] === p[0] && z[1] === p[1]);
                        setSettings((prev) => ({
                          ...prev,
                          cv: { ...prev.cv, [activeCurveCh]: pts },
                        }));
                      }
                      curveDragRef.current = best;
                      setSelectedCurvePt(best);
                    }}
                    onPointerMove={(e) => {
                      const dragIdx = curveDragRef.current;
                      if (dragIdx < 0) return;
                      const p = curveCoord(e);
                      const pts = settings.cv[activeCurveCh].slice();
                      if (dragIdx === 0) p[0] = 0;
                      else if (dragIdx === pts.length - 1) p[0] = 255;
                      else p[0] = Math.max(pts[dragIdx - 1][0] + 1, Math.min(pts[dragIdx + 1][0] - 1, p[0]));
                      pts[dragIdx] = p;
                      const next = { ...settings, cv: { ...settings.cv, [activeCurveCh]: pts } };
                      setSettings(next);
                      persistDevelopSettings(origHash, next);
                    }}
                    onPointerUp={() => {
                      if (curveDragRef.current < 0) return;
                      curveDragRef.current = -1;
                      pushDevHistory(`Curve (${activeCurveCh.toUpperCase()})`, settings);
                    }}
                    className="w-44 h-44 bg-[#131722] border border-[#2A2E39] rounded touch-none cursor-crosshair shrink-0"
                  />
                  <div className="space-y-2 text-xs">
                    <p className="text-[11px] text-stone-500 dark:text-[#94A3B8]">
                      Click anywhere on the grid to add control points; drag to bend tone curve.
                    </p>
                    <button
                      type="button"
                      disabled={selectedCurvePt <= 0 || selectedCurvePt >= settings.cv[activeCurveCh].length - 1}
                      onClick={() => {
                        const pts = settings.cv[activeCurveCh].slice();
                        if (selectedCurvePt > 0 && selectedCurvePt < pts.length - 1) {
                          pts.splice(selectedCurvePt, 1);
                          const next = { ...settings, cv: { ...settings.cv, [activeCurveCh]: pts } };
                          setSettings(next);
                          setSelectedCurvePt(-1);
                          pushDevHistory('Remove Curve Point', next);
                        }
                      }}
                      className="block w-full px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      Remove Selected Point
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = {
                          ...settings,
                          cv: { ...settings.cv, [activeCurveCh]: [[0, 0], [255, 255]] },
                        };
                        setSettings(next);
                        setSelectedCurvePt(-1);
                        pushDevHistory(`Reset ${activeCurveCh.toUpperCase()} Curve`, next);
                      }}
                      className="block w-full px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                    >
                      Reset Channel Curve
                    </button>
                  </div>
                </div>
              </div>

              {/* 8-Band HSL Color Mixer */}
              <div className="pt-3 border-t border-stone-200 dark:border-[#2A2E39] space-y-2">
                <div className="text-xs font-semibold text-stone-900 dark:text-[#D1D4DC]">
                  8-Band HSL Mixer
                </div>
                <div className="flex flex-wrap gap-1">
                  {BANDS.map(([band]) => (
                    <button
                      key={band}
                      type="button"
                      onClick={() => setActiveHueBand(band)}
                      className={`px-2 py-0.5 text-[11px] rounded capitalize ${
                        activeHueBand === band
                          ? 'bg-blue-600 text-white'
                          : 'border border-stone-300 dark:border-[#2A2E39]'
                      }`}
                    >
                      {band}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  {(['Hue', 'Sat', 'Lum'] as const).map((lbl, idx) => (
                    <div key={lbl}>
                      <div className="flex justify-between">
                        <span>{lbl}</span>
                        <span className="font-mono-tabular">{activeHueValues[idx]}</span>
                      </div>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={activeHueValues[idx]}
                        onChange={(e) => {
                          const triplet: [number, number, number] = [...activeHueValues] as any;
                          triplet[idx] = Number(e.target.value);
                          const nextHsl = { ...settings.hsl };
                          if (triplet.every((z) => z === 0)) delete nextHsl[activeHueBand];
                          else nextHsl[activeHueBand] = triplet;
                          const next = { ...settings, hsl: nextHsl };
                          setSettings(next);
                          persistDevelopSettings(origHash, next);
                        }}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Undo / Redo History */}
              <div className="pt-3 border-t border-stone-200 dark:border-[#2A2E39] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-900 dark:text-[#D1D4DC]">
                    History ({devHistory.length})
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={devHistIdx <= 0}
                      onClick={() => {
                        const i = Math.max(0, devHistIdx - 1);
                        setDevHistIdx(i);
                        setSettings(cloneSettings(devHistory[i].s));
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      <Undo2 className="w-3 h-3" /> Undo
                    </button>
                    <button
                      type="button"
                      disabled={devHistIdx >= devHistory.length - 1}
                      onClick={() => {
                        const i = Math.min(devHistory.length - 1, devHistIdx + 1);
                        setDevHistIdx(i);
                        setSettings(cloneSettings(devHistory[i].s));
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      <Redo2 className="w-3 h-3" /> Redo
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {devHistory.slice(-6).map((h, i) => {
                    const realIdx = Math.max(0, devHistory.length - 6) + i;
                    return (
                      <button
                        key={realIdx}
                        type="button"
                        onClick={() => {
                          setDevHistIdx(realIdx);
                          setSettings(cloneSettings(devHistory[realIdx].s));
                        }}
                        className={`px-2 py-0.5 text-[11px] rounded ${
                          realIdx === devHistIdx
                            ? 'bg-blue-600 text-white'
                            : 'bg-stone-100 dark:bg-[#131722] text-stone-700 dark:text-[#CBD5E1]'
                        }`}
                      >
                        {h.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1 text-stone-500">
                  <span>Send-to-Layers max resolution:</span>
                  <select
                    value={layerCap}
                    onChange={(e) => setLayerCap(Number(e.target.value))}
                    className="px-2 py-0.5 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded"
                  >
                    {[1000, 1400, 2000].map((v) => (
                      <option key={v} value={v}>
                        {v}px
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          ) : (
            /* LAYERS COMPOSITOR CONTROLS */
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    snapshotLayers();
                    const nl = makeBlankLayer(`Layer ${layers.length + 1}`);
                    setLayers((prev) => [...prev, nl]);
                    setActiveLayerIdx(layers.length);
                  }}
                  className="px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                >
                  + Blank Layer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    snapshotLayers();
                    const adj: StudioLayer = {
                      id: 'adj_' + uid(),
                      name: 'Adjustment Layer',
                      canvas: makeCanvas(1, 1),
                      mask: null,
                      vis: true,
                      op: 100,
                      bl: 'source-over',
                      adj: { exp: 0, con: 0, sat: 0, temp: 0, bw: false },
                    };
                    setLayers((prev) => [...prev, adj]);
                    setActiveLayerIdx(layers.length);
                  }}
                  className="px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                >
                  + Adjustment
                </button>
                <label className="px-2.5 py-1 border border-stone-300 dark:border-[#2A2E39] rounded cursor-pointer">
                  + Image Layer
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const bmp = await createImageBitmap(f);
                      snapshotLayers();
                      const l = makeBlankLayer(f.name.replace(/\.[^.]+$/, ''));
                      const sc = Math.min(layerDim.W / bmp.width, layerDim.H / bmp.height);
                      const w = bmp.width * sc;
                      const h = bmp.height * sc;
                      l.canvas
                        .getContext('2d')!
                        .drawImage(bmp, (layerDim.W - w) / 2, (layerDim.H - h) / 2, w, h);
                      setLayers((prev) => [...prev, l]);
                      setActiveLayerIdx(layers.length);
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={layerUndoRef.current.length === 0}
                  onClick={() => {
                    if (!layerUndoRef.current.length) return;
                    layerRedoRef.current = [...layerRedoRef.current, layers.map(cloneLayerObj)];
                    const prev = layerUndoRef.current.pop()!;
                    setLayers(prev);
                    setActiveLayerIdx((idx) => Math.min(idx, Math.max(0, prev.length - 1)));
                  }}
                  className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                >
                  Undo
                </button>
                <button
                  type="button"
                  disabled={layerRedoRef.current.length === 0}
                  onClick={() => {
                    if (!layerRedoRef.current.length) return;
                    layerUndoRef.current = [...layerUndoRef.current, layers.map(cloneLayerObj)];
                    const next = layerRedoRef.current.pop()!;
                    setLayers(next);
                    setActiveLayerIdx((idx) => Math.min(idx, Math.max(0, next.length - 1)));
                  }}
                  className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                >
                  Redo
                </button>
              </div>

              {/* Layer Stack */}
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {layers
                  .map((l, idx) => ({ l, idx }))
                  .reverse()
                  .map(({ l, idx }) => (
                    <div
                      key={l.id}
                      onClick={() => setActiveLayerIdx(idx)}
                      className={`p-2 rounded border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                        idx === activeLayerIdx
                          ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/25'
                          : 'border-stone-200 dark:border-[#2A2E39]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLayers((prev) =>
                              prev.map((x, j) => (j === idx ? { ...x, vis: !x.vis } : x))
                            );
                          }}
                          className="text-stone-500"
                        >
                          {l.vis ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <span className="font-medium text-stone-800 dark:text-[#E2E8F0]">
                          {l.name}
                          {l.mask ? ' [Mask]' : ''}
                          {l.adj ? ' [Adj]' : ''}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-stone-500">{l.op}%</span>
                    </div>
                  ))}
              </div>

              {/* Layer Actions */}
              {activeLayer && (
                <div className="pt-2 border-t border-stone-200 dark:border-[#2A2E39] space-y-3 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        snapshotLayers();
                        const copy = { ...cloneLayerObj(activeLayer), id: 'lyr_' + uid(), name: activeLayer.name + ' copy' };
                        const next = layers.slice();
                        next.splice(activeLayerIdx + 1, 0, copy);
                        setLayers(next);
                        setActiveLayerIdx(activeLayerIdx + 1);
                      }}
                      className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      disabled={layers.length <= 1}
                      onClick={() => {
                        snapshotLayers();
                        const next = layers.filter((_, i) => i !== activeLayerIdx);
                        setLayers(next);
                        setActiveLayerIdx(Math.max(0, activeLayerIdx - 1));
                      }}
                      className="px-2 py-1 border border-red-200 dark:border-red-900/40 text-red-600 rounded disabled:opacity-40"
                    >
                      <Trash2 className="w-3 h-3 inline mr-1" /> Delete
                    </button>
                    <button
                      type="button"
                      disabled={activeLayerIdx >= layers.length - 1}
                      onClick={() => {
                        snapshotLayers();
                        const next = layers.slice();
                        [next[activeLayerIdx], next[activeLayerIdx + 1]] = [
                          next[activeLayerIdx + 1],
                          next[activeLayerIdx],
                        ];
                        setLayers(next);
                        setActiveLayerIdx(activeLayerIdx + 1);
                      }}
                      className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      Move Up
                    </button>
                    <button
                      type="button"
                      disabled={activeLayerIdx <= 0}
                      onClick={() => {
                        snapshotLayers();
                        const next = layers.slice();
                        [next[activeLayerIdx], next[activeLayerIdx - 1]] = [
                          next[activeLayerIdx - 1],
                          next[activeLayerIdx],
                        ];
                        setLayers(next);
                        setActiveLayerIdx(activeLayerIdx - 1);
                      }}
                      className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      Move Down
                    </button>
                    <button
                      type="button"
                      disabled={activeLayerIdx <= 0 || Boolean(activeLayer.adj)}
                      onClick={() => {
                        if (activeLayerIdx <= 0 || activeLayer.adj) return;
                        snapshotLayers();
                        const next = layers.slice();
                        const below = next[activeLayerIdx - 1];
                        const ctx = below.canvas.getContext('2d')!;
                        ctx.globalAlpha = activeLayer.op / 100;
                        ctx.globalCompositeOperation = activeLayer.bl;
                        ctx.drawImage(applyMaskToCanvas(activeLayer), 0, 0);
                        ctx.globalAlpha = 1;
                        ctx.globalCompositeOperation = 'source-over';
                        next.splice(activeLayerIdx, 1);
                        setLayers(next);
                        setActiveLayerIdx(activeLayerIdx - 1);
                      }}
                      className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      Merge Down
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(activeLayer.adj)}
                      onClick={() => {
                        if (activeLayer.adj) return;
                        snapshotLayers();
                        const blurred = blurCanvas(activeLayer.canvas, layerDim.W, layerDim.H, brushSize);
                        const ctx = activeLayer.canvas.getContext('2d')!;
                        ctx.save();
                        clipSelection(ctx);
                        ctx.clearRect(0, 0, layerDim.W, layerDim.H);
                        ctx.drawImage(blurred, 0, 0);
                        ctx.restore();
                        setLayerTick((t) => t + 1);
                      }}
                      className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                    >
                      Blur Layer
                    </button>
                  </div>

                  {/* Opacity & Blend */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span>Opacity</span>
                        <span className="font-mono-tabular">{activeLayer.op}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={activeLayer.op}
                        onChange={(e) => {
                          const op = Number(e.target.value);
                          setLayers((prev) =>
                            prev.map((x, j) => (j === activeLayerIdx ? { ...x, op } : x))
                          );
                        }}
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] mb-1">Blend Mode</div>
                      <select
                        value={activeLayer.bl}
                        onChange={(e) => {
                          const bl = e.target.value as BlendMode;
                          setLayers((prev) =>
                            prev.map((x, j) => (j === activeLayerIdx ? { ...x, bl } : x))
                          );
                        }}
                        className="w-full px-2 py-1 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        {BLEND_MODES.map(([lbl, val]) => (
                          <option key={val} value={val}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Adjustment Layer Sliders */}
                  {activeLayer.adj && (
                    <div className="p-3 bg-stone-50 dark:bg-[#131722] border border-stone-200 dark:border-[#2A2E39] rounded space-y-2">
                      <div className="font-semibold text-[11px]">Adjustment Layer Parameters</div>
                      {(['exp', 'con', 'sat', 'temp'] as const).map((k) => (
                        <div key={k} className="flex items-center gap-2 text-[11px]">
                          <span className="w-12 uppercase">{k}</span>
                          <input
                            type="range"
                            min={-100}
                            max={100}
                            value={activeLayer.adj![k]}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setLayers((prev) =>
                                prev.map((x, j) =>
                                  j === activeLayerIdx && x.adj
                                    ? { ...x, adj: { ...x.adj, [k]: v } }
                                    : x
                                )
                              );
                            }}
                            className="flex-1 accent-blue-600"
                          />
                        </div>
                      ))}
                      <label className="inline-flex items-center gap-1.5 text-[11px]">
                        <input
                          type="checkbox"
                          checked={activeLayer.adj.bw}
                          onChange={(e) => {
                            const bw = e.target.checked;
                            setLayers((prev) =>
                              prev.map((x, j) =>
                                j === activeLayerIdx && x.adj
                                  ? { ...x, adj: { ...x.adj, bw } }
                                  : x
                              )
                            );
                          }}
                        />
                        Black &amp; White
                      </label>
                    </div>
                  )}

                  {/* Drawing Tools */}
                  <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-[#2A2E39]">
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={tool}
                        onChange={(e) => setTool(e.target.value as StudioTool)}
                        className="col-span-2 px-2 py-1 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        <option value="brush">Brush</option>
                        <option value="eraser">Eraser</option>
                        <option value="move">Move Layer</option>
                        <option value="clone">Clone (Soft)</option>
                        <option value="srect">Select: Rectangle</option>
                        <option value="sell">Select: Ellipse</option>
                        <option value="lasso">Select: Lasso</option>
                        <option value="text">Place Text</option>
                        <option value="rect">Rectangle Shape</option>
                        <option value="ellipse">Ellipse Shape</option>
                      </select>
                      <input
                        type="color"
                        value={brushColor}
                        onChange={(e) => setBrushColor(e.target.value)}
                        className="w-full h-8 p-0.5 border border-stone-300 dark:border-[#2A2E39] rounded bg-transparent"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span>Size: {brushSize}px</span>
                      <input
                        type="range"
                        min={2}
                        max={120}
                        value={brushSize}
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        className="flex-1 accent-blue-600"
                      />
                    </div>
                    {tool === 'text' && (
                      <input
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder="Annotation text to stamp..."
                        className="w-full px-2.5 py-1 bg-stone-50 dark:bg-[#131722] border border-stone-300 dark:border-[#2A2E39] rounded"
                      />
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          selRef.current = null;
                          setLayerTick((t) => t + 1);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        Select None
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (selRef.current) {
                            selRef.current = { ...selRef.current, inv: !selRef.current.inv };
                            setLayerTick((t) => t + 1);
                          }
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        Invert Sel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selRef.current || activeLayer.adj) return;
                          snapshotLayers();
                          const ctx = activeLayer.canvas.getContext('2d')!;
                          ctx.save();
                          clipSelection(ctx);
                          ctx.fillStyle = brushColor;
                          ctx.fillRect(0, 0, layerDim.W, layerDim.H);
                          ctx.restore();
                          setLayerTick((t) => t + 1);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        Fill Sel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selRef.current || activeLayer.adj) return;
                          snapshotLayers();
                          const ctx = activeLayer.canvas.getContext('2d')!;
                          ctx.save();
                          clipSelection(ctx);
                          ctx.clearRect(0, 0, layerDim.W, layerDim.H);
                          ctx.restore();
                          setLayerTick((t) => t + 1);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        Delete in Sel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clonePickingRef.current = true;
                          setTool('clone');
                          setStatusMsg('Tap image where to copy pixels FROM.');
                        }}
                        className="px-2 py-1 border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded"
                      >
                        Set Clone Source
                      </button>
                    </div>

                    {/* Layer Mask Controls */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          snapshotLayers();
                          const m = makeCanvas(layerDim.W, layerDim.H);
                          const mx = m.getContext('2d')!;
                          mx.fillStyle = '#ffffff';
                          mx.fillRect(0, 0, layerDim.W, layerDim.H);
                          setLayers((prev) =>
                            prev.map((x, j) => (j === activeLayerIdx ? { ...x, mask: m } : x))
                          );
                          setEditMask(true);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        Add Mask
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selRef.current) return;
                          snapshotLayers();
                          const m = makeCanvas(layerDim.W, layerDim.H);
                          const mx = m.getContext('2d')!;
                          mx.save();
                          clipSelection(mx);
                          mx.fillStyle = '#ffffff';
                          mx.fillRect(0, 0, layerDim.W, layerDim.H);
                          mx.restore();
                          setLayers((prev) =>
                            prev.map((x, j) => (j === activeLayerIdx ? { ...x, mask: m } : x))
                          );
                          setEditMask(true);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded"
                      >
                        Mask From Sel
                      </button>
                      <button
                        type="button"
                        disabled={!activeLayer.mask}
                        onClick={() => setEditMask((v) => !v)}
                        className={`px-2 py-1 border rounded disabled:opacity-40 ${
                          editMask && activeLayer.mask
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'border-stone-300 dark:border-[#2A2E39]'
                        }`}
                      >
                        <Check className="w-3 h-3 inline mr-1" />
                        Paint: {editMask && activeLayer.mask ? 'MASK' : 'Layer'}
                      </button>
                      <button
                        type="button"
                        disabled={!activeLayer.mask || Boolean(activeLayer.adj)}
                        onClick={() => {
                          if (!activeLayer.mask || activeLayer.adj) return;
                          snapshotLayers();
                          const ctx = activeLayer.canvas.getContext('2d')!;
                          ctx.globalCompositeOperation = 'destination-in';
                          ctx.drawImage(activeLayer.mask, 0, 0);
                          ctx.globalCompositeOperation = 'source-over';
                          setLayers((prev) =>
                            prev.map((x, j) => (j === activeLayerIdx ? { ...x, mask: null } : x))
                          );
                          setEditMask(false);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                      >
                        Apply Mask
                      </button>
                      <button
                        type="button"
                        disabled={!activeLayer.mask}
                        onClick={() => {
                          snapshotLayers();
                          setLayers((prev) =>
                            prev.map((x, j) => (j === activeLayerIdx ? { ...x, mask: null } : x))
                          );
                          setEditMask(false);
                        }}
                        className="px-2 py-1 border border-stone-300 dark:border-[#2A2E39] rounded disabled:opacity-40"
                      >
                        Remove Mask
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
      )}
    </div>
  );
};

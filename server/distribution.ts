import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { assertSafeExternalUrl } from './ingestion.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const DIST_FILE = path.resolve(DATA_ROOT, 'distribution.json');
const STANDALONE_REACT_HTML_PATH = path.resolve(process.cwd(), 'public', 'SCAVENGER_Standalone_App.html');
const STANDALONE_HTML_PATH = path.resolve(process.cwd(), 'public', 'ASCENT_PANOPTIC_Platform.html');

export interface DistributionAnalytics {
  totalScans: number;
  bySource: Record<string, number>;
  dailyCounts: Record<string, number>;
  lastScanAt: string | null;
}

export interface DistributionConfig {
  releaseVersion: string;
  releaseChannel: 'production-pwa' | 'standalone-apk' | 'hybrid';
  releaseNotes: string;
  permanentBaseUrl: string; // Blank means auto-detect current publicly accessible web-app URL
  redirectMode: 'web-app' | 'custom-url';
  redirectTargetUrl: string; // Used when redirectMode === 'custom-url'
  defaultSourceTag: string;
  trackingEnabled: boolean;
  updatedAt: string;
  analytics: DistributionAnalytics;
}

const DEFAULT_CONFIG: DistributionConfig = {
  releaseVersion: '10.1.0-scavenger',
  releaseChannel: 'hybrid',
  releaseNotes:
    'Unified SCAVENGER platform (SCAV 10 · ASCENT · PANOPTIC) with PWA mobile installability, declarative JSON upgrade studio, and AI builder diagnostics.',
  permanentBaseUrl: '',
  redirectMode: 'web-app',
  redirectTargetUrl: '',
  defaultSourceTag: 'qr-main',
  trackingEnabled: true,
  updatedAt: new Date().toISOString(),
  analytics: {
    totalScans: 0,
    bySource: {},
    dailyCounts: {},
    lastScanAt: null,
  },
};

export function sanitizeSourceTag(raw: unknown): string {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return clean || 'qr-direct';
}

function validateOptionalHttpsUrl(raw: unknown, fieldName: string): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  let parsed: URL;
  try {
    parsed = new URL(val);
  } catch {
    throw new Error(`${fieldName} must be a valid URL.`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${fieldName} must use https:// or http://.`);
  }
  assertSafeExternalUrl(val);
  return parsed.toString().replace(/\/+$/, '');
}

async function ensureDataDir(): Promise<void> {
  if (!DIST_FILE.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Invalid distribution config path.');
  }
  await fs.mkdir(DATA_ROOT, { recursive: true });
}

export async function loadDistributionConfig(): Promise<DistributionConfig> {
  try {
    await ensureDataDir();
    const raw = await fs.readFile(DIST_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DistributionConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      analytics: {
        ...DEFAULT_CONFIG.analytics,
        ...(parsed.analytics || {}),
        bySource: { ...(parsed.analytics?.bySource || {}) },
        dailyCounts: { ...(parsed.analytics?.dailyCounts || {}) },
      },
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export async function saveDistributionConfig(cfg: DistributionConfig): Promise<void> {
  await ensureDataDir();
  const tmp = `${DIST_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  await fs.rename(tmp, DIST_FILE);
}

let cachedHash: { mtimeMs: number; size: number; sha256: string } | null = null;

export async function getStandaloneApkIntegrity(): Promise<{
  available: boolean;
  filename: string;
  sizeBytes: number;
  sha256: string;
}> {
  const candidates = [STANDALONE_REACT_HTML_PATH, STANDALONE_HTML_PATH];
  for (const targetPath of candidates) {
    try {
      const stat = await fs.stat(targetPath);
      if (
        cachedHash &&
        cachedHash.mtimeMs === stat.mtimeMs &&
        cachedHash.size === stat.size
      ) {
        return {
          available: true,
          filename: 'index.html',
          sizeBytes: stat.size,
          sha256: cachedHash.sha256,
        };
      }
      const content = await fs.readFile(targetPath);
      const sha256 = crypto.createHash('sha256').update(content).digest('hex');
      cachedHash = { mtimeMs: stat.mtimeMs, size: stat.size, sha256 };
      return {
        available: true,
        filename: 'index.html',
        sizeBytes: stat.size,
        sha256,
      };
    } catch {
      // Try next candidate
    }
  }
  return {
    available: false,
    filename: 'index.html',
    sizeBytes: 0,
    sha256: '',
  };
}

export async function updateDistributionConfig(patch: {
  releaseVersion?: string;
  releaseChannel?: DistributionConfig['releaseChannel'];
  releaseNotes?: string;
  permanentBaseUrl?: string;
  redirectMode?: DistributionConfig['redirectMode'];
  redirectTargetUrl?: string;
  defaultSourceTag?: string;
  trackingEnabled?: boolean;
}): Promise<DistributionConfig> {
  const cur = await loadDistributionConfig();

  const nextRedirectMode =
    patch.redirectMode === 'custom-url' || patch.redirectMode === 'web-app'
      ? patch.redirectMode
      : cur.redirectMode;

  const permanentBaseUrl =
    patch.permanentBaseUrl !== undefined
      ? validateOptionalHttpsUrl(patch.permanentBaseUrl, 'Permanent Web-App URL')
      : cur.permanentBaseUrl;

  const redirectTargetUrl =
    patch.redirectTargetUrl !== undefined
      ? validateOptionalHttpsUrl(patch.redirectTargetUrl, 'Redirect Destination URL')
      : cur.redirectTargetUrl;

  if (nextRedirectMode === 'custom-url' && !redirectTargetUrl) {
    throw new Error('Provide a valid Redirect Destination URL when using custom-url redirect mode.');
  }

  const next: DistributionConfig = {
    ...cur,
    releaseVersion:
      patch.releaseVersion !== undefined
        ? String(patch.releaseVersion).trim().slice(0, 48) || cur.releaseVersion
        : cur.releaseVersion,
    releaseChannel:
      patch.releaseChannel === 'production-pwa' ||
      patch.releaseChannel === 'standalone-apk' ||
      patch.releaseChannel === 'hybrid'
        ? patch.releaseChannel
        : cur.releaseChannel,
    releaseNotes:
      patch.releaseNotes !== undefined
        ? String(patch.releaseNotes).trim().slice(0, 600)
        : cur.releaseNotes,
    permanentBaseUrl,
    redirectMode: nextRedirectMode,
    redirectTargetUrl,
    defaultSourceTag:
      patch.defaultSourceTag !== undefined
        ? sanitizeSourceTag(patch.defaultSourceTag)
        : cur.defaultSourceTag,
    trackingEnabled:
      typeof patch.trackingEnabled === 'boolean'
        ? patch.trackingEnabled
        : cur.trackingEnabled,
    updatedAt: new Date().toISOString(),
  };

  await saveDistributionConfig(next);
  return next;
}

export async function recordDistributionScan(rawSource: unknown): Promise<{
  recorded: boolean;
  analytics: DistributionAnalytics;
}> {
  const cfg = await loadDistributionConfig();
  if (!cfg.trackingEnabled) {
    return { recorded: false, analytics: cfg.analytics };
  }
  const src = sanitizeSourceTag(rawSource);
  const day = new Date().toISOString().slice(0, 10);

  cfg.analytics.totalScans += 1;
  cfg.analytics.bySource[src] = (cfg.analytics.bySource[src] || 0) + 1;
  cfg.analytics.dailyCounts[day] = (cfg.analytics.dailyCounts[day] || 0) + 1;
  cfg.analytics.lastScanAt = new Date().toISOString();

  // Keep daily bucket history bounded to last 90 days
  const keys = Object.keys(cfg.analytics.dailyCounts).sort();
  while (keys.length > 90) {
    const oldest = keys.shift();
    if (oldest) delete cfg.analytics.dailyCounts[oldest];
  }

  await saveDistributionConfig(cfg);
  return { recorded: true, analytics: cfg.analytics };
}

export async function resetDistributionAnalytics(): Promise<DistributionConfig> {
  const cfg = await loadDistributionConfig();
  cfg.analytics = {
    totalScans: 0,
    bySource: {},
    dailyCounts: {},
    lastScanAt: null,
  };
  await saveDistributionConfig(cfg);
  return cfg;
}

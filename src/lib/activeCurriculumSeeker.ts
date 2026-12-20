import { getMergedGlobalFaculties } from '../data/universityFaculties.ts';
import {
  getSadcCountry,
  getSadcEducationStandard,
  loadSelectedSadcCountryCode,
} from '../data/sadcSchoolCurricula.ts';
import { seekUniversityMaterialsUnified } from './selfLearningEngine.ts';
import {
  getCurriculumCoverageStats,
  runAutonomousCurriculumSync,
} from './autonomousCurriculumEngine.ts';

export const ACTIVE_SEEKER_STORAGE_KEY = 'scav_active_curriculum_seeker_v1';
export const AUTO_SEEK_COOLDOWN_MS = 4 * 60 * 1000; // 4 minutes polite cooldown

export interface SeekerLogEntry {
  at: string;
  targetName: string;
  targetScope: 'faculty' | 'school';
  regionCode: string;
  query: string;
  fetchedCount: number;
  allocatedCount: number;
  error?: string;
}

export interface ActiveSeekerState {
  enabled: boolean;
  lastSeekAt: string | null;
  totalSourcesFetched: number;
  totalCoursesAdded: number;
  roundRobinOffset: number;
  logs: SeekerLogEntry[];
}

const DEFAULT_STATE: ActiveSeekerState = {
  enabled: true,
  lastSeekAt: null,
  totalSourcesFetched: 0,
  totalCoursesAdded: 0,
  roundRobinOffset: 0,
  logs: [],
};

export function loadActiveSeekerState(): ActiveSeekerState {
  try {
    const raw = localStorage.getItem(ACTIVE_SEEKER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<ActiveSeekerState>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      lastSeekAt: parsed.lastSeekAt || null,
      totalSourcesFetched: parsed.totalSourcesFetched || 0,
      totalCoursesAdded: parsed.totalCoursesAdded || 0,
      roundRobinOffset: parsed.roundRobinOffset || 0,
      logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 25) : [],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveActiveSeekerState(state: ActiveSeekerState): void {
  try {
    localStorage.setItem(ACTIVE_SEEKER_STORAGE_KEY, JSON.stringify(state));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('scav-seeker-updated', { detail: state }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function setActiveSeekerEnabled(enabled: boolean): ActiveSeekerState {
  const cur = loadActiveSeekerState();
  cur.enabled = enabled;
  saveActiveSeekerState(cur);
  return cur;
}

interface SeekTarget {
  name: string;
  scope: 'faculty' | 'school';
  query: string;
  level: 'undergraduate' | 'honours' | 'masters' | 'doctoral';
  regionCode: string;
  currentCount: number;
}

/**
 * Picks the next least-populated faculty department or SADC regional school subject
 * so the app continuously builds balanced integrity across both schools and universities.
 */
export function pickNextCurriculumSeekTarget(
  preferredScope: 'faculty' | 'school' | 'balanced',
  offset: number
): SeekTarget {
  const regionCode = loadSelectedSadcCountryCode();
  const region = getSadcCountry(regionCode);
  const standard = getSadcEducationStandard(regionCode);
  const coverage = getCurriculumCoverageStats();

  const facultyCandidates: SeekTarget[] = [];
  for (const fac of getMergedGlobalFaculties()) {
    for (const dept of fac.departments) {
      const cnt = coverage.byDepartmentId[dept.id] || 0;
      facultyCandidates.push({
        name: dept.name,
        scope: 'faculty',
        query: dept.searchQuery || `${dept.name} peer reviewed research`,
        level: dept.recommendedLevel || 'undergraduate',
        regionCode,
        currentCount: cnt,
      });
    }
  }
  facultyCandidates.sort((a, b) => a.currentCount - b.currentCount);

  const schoolCandidates: SeekTarget[] = [];
  const phases: Array<'grade_10_12' | 'grade_7_9' | 'grade_4_6' | 'grade_1_3'> = [
    'grade_10_12',
    'grade_7_9',
    'grade_4_6',
    'grade_1_3',
  ];
  const shortFramework = region.curriculumFramework.split('·')[0].trim();
  for (const phase of phases) {
    for (const subj of region.subjectsByPhase[phase]) {
      const key = subj.name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const cnt = coverage.byDisciplineNorm[key] || 0;
      const cleanSubj = subj.name.replace(/\(.*?\)/g, '').trim();
      schoolCandidates.push({
        name: `${cleanSubj} (${region.phaseLabels[phase].split('(')[0].trim()})`,
        scope: 'school',
        query: `${cleanSubj} ${region.name} ${shortFramework} ${standard.qualificationFramework.split('(')[0].trim()} education`,
        level: 'undergraduate',
        regionCode,
        currentCount: cnt,
      });
    }
  }
  schoolCandidates.sort((a, b) => a.currentCount - b.currentCount);

  let pool: SeekTarget[];
  if (preferredScope === 'school') {
    pool = schoolCandidates;
  } else if (preferredScope === 'faculty') {
    pool = facultyCandidates;
  } else {
    // Alternate school vs faculty so neither side starves
    pool = offset % 2 === 0 ? schoolCandidates : facultyCandidates;
  }

  if (pool.length === 0) {
    return {
      name: 'Research Methodology',
      scope: 'faculty',
      query: 'evidence verification academic research methodology',
      level: 'undergraduate',
      regionCode,
      currentCount: 0,
    };
  }

  // Rotate cleanly across the lowest-populated tier (top 12) so every click covers new ground
  const tier = pool.slice(0, Math.min(12, pool.length));
  return tier[offset % tier.length];
}

let seekInFlight = false;

/**
 * Actively seeks public peer-reviewed / reference material for the next underserved
 * faculty or regional school subject, then reads and allocates every result automatically.
 */
export async function runActiveCurriculumSeekCycle(options?: {
  preferredScope?: 'faculty' | 'school' | 'balanced';
  force?: boolean;
}): Promise<{
  skipped?: boolean;
  entry?: SeekerLogEntry;
  state: ActiveSeekerState;
}> {
  const cur = loadActiveSeekerState();
  if (seekInFlight) {
    return { skipped: true, state: cur };
  }
  if (!options?.force) {
    if (!cur.enabled) return { skipped: true, state: cur };
    if (cur.lastSeekAt && Date.now() - new Date(cur.lastSeekAt).getTime() < AUTO_SEEK_COOLDOWN_MS) {
      return { skipped: true, state: cur };
    }
  }

  seekInFlight = true;
  const target = pickNextCurriculumSeekTarget(
    options?.preferredScope || 'balanced',
    cur.roundRobinOffset
  );

  try {
    const res = await seekUniversityMaterialsUnified({
      query: target.query,
      level: target.level,
      targetLanguage: 'English',
    });

    const syncRes = runAutonomousCurriculumSync({
      papers: res.ingested,
      includeSentFiles: true,
    });

    const entry: SeekerLogEntry = {
      at: new Date().toISOString(),
      targetName: target.name,
      targetScope: target.scope,
      regionCode: target.regionCode,
      query: target.query,
      fetchedCount: res.ingested.length,
      allocatedCount: syncRes.addedCount,
      error: res.ingested.length === 0 && res.errors.length > 0 ? res.errors[0] : undefined,
    };

    const next: ActiveSeekerState = {
      ...cur,
      lastSeekAt: entry.at,
      totalSourcesFetched: cur.totalSourcesFetched + res.ingested.length,
      totalCoursesAdded: cur.totalCoursesAdded + syncRes.addedCount,
      roundRobinOffset: cur.roundRobinOffset + 1,
      logs: [entry, ...cur.logs].slice(0, 25),
    };
    saveActiveSeekerState(next);
    return { entry, state: next };
  } catch (err) {
    const entry: SeekerLogEntry = {
      at: new Date().toISOString(),
      targetName: target.name,
      targetScope: target.scope,
      regionCode: target.regionCode,
      query: target.query,
      fetchedCount: 0,
      allocatedCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
    const next: ActiveSeekerState = {
      ...cur,
      lastSeekAt: entry.at,
      roundRobinOffset: cur.roundRobinOffset + 1,
      logs: [entry, ...cur.logs].slice(0, 25),
    };
    saveActiveSeekerState(next);
    return { entry, state: next };
  } finally {
    seekInFlight = false;
  }
}

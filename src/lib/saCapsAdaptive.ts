import {
  buildSubjectSelectionKey,
  getCapsGradeMeta,
  getCapsSubjectDisplayTitle,
  SA_CAPS_SUBJECT_TEMPLATES,
  type SaCapsGradeKey,
} from '../data/saCapsCatalog.ts';
import type { CapsDifficultyTier } from '../data/saCapsAtpContent.ts';
import {
  isOfficial11LanguageId,
  type BilingualDisplayMode,
  type SaTeachingLanguageId,
} from '../data/saCapsMultilingual.ts';
import {
  classifyResourceForCaps,
  type CapsResourceClassification,
} from './saCapsClassifier.ts';
import { listStoredLibraryFiles } from './libraryStore.ts';
import { loadAdreStudioSnapshot } from './adreDb.ts';

export const SA_CAPS_PROGRESS_STORAGE_KEY = 'scav_sa_caps_progress_v1';

export interface CapsWeekQuizAttempt {
  weekKey: string; // e.g. "T1W3"
  term: 1 | 2 | 3 | 4;
  weekInTerm: number;
  atpTopic: string;
  scorePct: number;
  correctCount: number;
  totalCount: number;
  missedSkillTags: string[];
  answeredAt: string;
}

export interface CapsExerciseDraft {
  weekKey: string;
  tier: CapsDifficultyTier;
  response: string;
  selfChecked: boolean;
  updatedAt: string;
}

export interface CapsLanguageLabEntry {
  languageId: SaTeachingLanguageId;
  readingScorePct?: number;
  writingDraft?: string;
  masteredTermIds: string[];
  updatedAt: string;
}

export interface CapsSubjectProgressRecord {
  subjectKey: string;
  grade: SaCapsGradeKey;
  subjectId: string;
  languageId?: string;
  completedWeeks: Record<string, boolean>;
  quizAttempts: Record<string, CapsWeekQuizAttempt>;
  exerciseDrafts: Record<string, CapsExerciseDraft>;
  studyNotes: Record<string, string>;
  timeSpentSeconds: Record<string, number>;
  languageLabByLang?: Partial<Record<SaTeachingLanguageId, CapsLanguageLabEntry>>;
  manualTierOverride?: CapsDifficultyTier | 'auto';
  lastTerm: 1 | 2 | 3 | 4;
  lastWeekInTerm: number;
  updatedAt: string;
}

export interface CapsProgressStoreState {
  version: 1;
  teachingLanguageId: SaTeachingLanguageId;
  bilingualMode: BilingualDisplayMode;
  activeSelection: {
    grade: SaCapsGradeKey;
    subjectId: string;
    languageId?: string;
    term: 1 | 2 | 3 | 4;
    weekInTerm: number;
  };
  subjects: Record<string, CapsSubjectProgressRecord>;
}

export interface CapsKnowledgeGap {
  skillTag: string;
  occurrences: number;
  lastSeenWeekKey: string;
  lastTopic: string;
  latestScorePct: number;
}

export interface CapsSubjectAnalytics {
  subjectKey: string;
  completedCount: number;
  totalWeeks: number;
  completionPct: number;
  quizzesTaken: number;
  averageQuizPct: number | null;
  masteryPct: number;
  dbeLevelCode: { code: 1 | 2 | 3 | 4 | 5 | 6 | 7; label: string };
  recommendedTier: CapsDifficultyTier;
  tierReason: string;
  knowledgeGaps: CapsKnowledgeGap[];
  lowScoreWeeks: CapsWeekQuizAttempt[];
  nextRecommendedTerm: 1 | 2 | 3 | 4;
  nextRecommendedWeek: number;
  nextActionSummary: string;
}

const DEFAULT_STORE: CapsProgressStoreState = {
  version: 1,
  teachingLanguageId: 'en',
  bilingualMode: 'bilingual',
  activeSelection: {
    grade: 'grade_10',
    subjectId: 'fet_maths',
    languageId: 'en',
    term: 1,
    weekInTerm: 1,
  },
  subjects: {},
};

export function weekTag(term: 1 | 2 | 3 | 4, weekInTerm: number): string {
  return `T${term}W${weekInTerm}`;
}

export function loadCapsProgressStore(): CapsProgressStoreState {
  try {
    const raw = localStorage.getItem(SA_CAPS_PROGRESS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STORE, subjects: {} };
    const parsed = JSON.parse(raw) as Partial<CapsProgressStoreState>;
    const teachingLanguageId = isOfficial11LanguageId(parsed?.teachingLanguageId)
      ? parsed.teachingLanguageId
      : 'en';
    const bilingualMode: BilingualDisplayMode =
      parsed?.bilingualMode === 'target_focus' || parsed?.bilingualMode === 'english_reference'
        ? parsed.bilingualMode
        : 'bilingual';
    return {
      version: 1,
      teachingLanguageId,
      bilingualMode,
      activeSelection: {
        ...DEFAULT_STORE.activeSelection,
        ...(parsed?.activeSelection || {}),
      },
      subjects: parsed?.subjects && typeof parsed.subjects === 'object' ? parsed.subjects : {},
    };
  } catch {
    return { ...DEFAULT_STORE, subjects: {} };
  }
}

export function saveCapsProgressStore(store: CapsProgressStoreState): void {
  try {
    localStorage.setItem(SA_CAPS_PROGRESS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function getOrCreateSubjectRecord(
  store: CapsProgressStoreState,
  grade: SaCapsGradeKey,
  subjectId: string,
  languageId?: string
): CapsSubjectProgressRecord {
  const key = buildSubjectSelectionKey(grade, subjectId, languageId);
  const existing = store.subjects[key];
  if (existing) return existing;
  return {
    subjectKey: key,
    grade,
    subjectId,
    languageId,
    completedWeeks: {},
    quizAttempts: {},
    exerciseDrafts: {},
    studyNotes: {},
    timeSpentSeconds: {},
    manualTierOverride: 'auto',
    lastTerm: 1,
    lastWeekInTerm: 1,
    updatedAt: new Date().toISOString(),
  };
}

export function dbeLevelFromPct(pct: number): { code: 1 | 2 | 3 | 4 | 5 | 6 | 7; label: string } {
  if (pct >= 80) return { code: 7, label: 'Level 7 · Outstanding (80–100%)' };
  if (pct >= 70) return { code: 6, label: 'Level 6 · Meritorious (70–79%)' };
  if (pct >= 60) return { code: 5, label: 'Level 5 · Substantial (60–69%)' };
  if (pct >= 50) return { code: 4, label: 'Level 4 · Adequate (50–59%)' };
  if (pct >= 40) return { code: 3, label: 'Level 3 · Moderate (40–49%)' };
  if (pct >= 30) return { code: 2, label: 'Level 2 · Elementary (30–39%)' };
  return { code: 1, label: 'Level 1 · Not Achieved (0–29%)' };
}

export function computeSubjectAnalytics(
  record: CapsSubjectProgressRecord
): CapsSubjectAnalytics {
  const totalWeeks = 40;
  const completedCount = Object.values(record.completedWeeks).filter(Boolean).length;
  const completionPct = Math.round((completedCount / totalWeeks) * 100);

  const attempts = Object.values(record.quizAttempts);
  const quizzesTaken = attempts.length;
  const averageQuizPct = quizzesTaken
    ? Math.round(attempts.reduce((sum, a) => sum + a.scorePct, 0) / quizzesTaken)
    : null;

  // Mastery blends quiz accuracy (75% weight when available) and completed ATP weeks (25% weight)
  const masteryPct =
    averageQuizPct !== null
      ? Math.round(averageQuizPct * 0.75 + completionPct * 0.25)
      : completionPct;

  const dbeLevelCode = dbeLevelFromPct(averageQuizPct ?? masteryPct);

  // Tally missed skill tags across quizzes
  const gapMap = new Map<string, CapsKnowledgeGap>();
  for (const att of attempts) {
    for (const tag of att.missedSkillTags) {
      const prev = gapMap.get(tag);
      if (prev) {
        prev.occurrences += 1;
        if (att.answeredAt > prev.lastSeenWeekKey) {
          prev.lastSeenWeekKey = att.weekKey;
          prev.lastTopic = att.atpTopic;
          prev.latestScorePct = att.scorePct;
        }
      } else {
        gapMap.set(tag, {
          skillTag: tag,
          occurrences: 1,
          lastSeenWeekKey: att.weekKey,
          lastTopic: att.atpTopic,
          latestScorePct: att.scorePct,
        });
      }
    }
  }
  const knowledgeGaps = Array.from(gapMap.values()).sort(
    (a, b) => b.occurrences - a.occurrences || a.latestScorePct - b.latestScorePct
  );

  const lowScoreWeeks = attempts
    .filter((a) => a.scorePct < 60)
    .sort((a, b) => a.scorePct - b.scorePct);

  // Adaptive difficulty recommendation
  let recommendedTier: CapsDifficultyTier = 'standard';
  let tierReason = 'Starting at CAPS Standard pace based on baseline readiness.';
  if (record.manualTierOverride && record.manualTierOverride !== 'auto') {
    recommendedTier = record.manualTierOverride;
    tierReason = `Learner selected ${recommendedTier} difficulty preference.`;
  } else if (averageQuizPct !== null) {
    if (averageQuizPct < 55 || lowScoreWeeks.length >= 2) {
      recommendedTier = 'scaffolded';
      tierReason = `Recent quiz average (${averageQuizPct}%) indicates Scaffolded Support will rebuild core steps before standard drills.`;
    } else if (averageQuizPct >= 80 && quizzesTaken >= 1) {
      recommendedTier = 'extension';
      tierReason = `Strong quiz average (${averageQuizPct}%) unlocks Extension Challenge problems for Level 6–7 mastery.`;
    } else {
      recommendedTier = 'standard';
      tierReason = `Quiz average (${averageQuizPct}%) aligns well with CAPS Standard practice.`;
    }
  }

  // Recommend next week or gap repair
  let nextRecommendedTerm: 1 | 2 | 3 | 4 = record.lastTerm || 1;
  let nextRecommendedWeek = record.lastWeekInTerm || 1;
  let nextActionSummary = 'Start Term 1, Week 1 to establish your baseline for this subject.';

  if (lowScoreWeeks.length > 0 && (averageQuizPct ?? 100) < 60) {
    const worst = lowScoreWeeks[0];
    nextRecommendedTerm = worst.term;
    nextRecommendedWeek = worst.weekInTerm;
    nextActionSummary = `Revisit Term ${worst.term}, Week ${worst.weekInTerm} ("${worst.atpTopic}") — scored ${worst.scorePct}%; focus on ${worst.missedSkillTags[0] || 'worked examples'} at Scaffolded Support tier.`;
  } else {
    // Find first incomplete week in sequence
    let foundIncomplete = false;
    for (let t = 1 as 1 | 2 | 3 | 4; t <= 4; t = (t + 1) as 1 | 2 | 3 | 4) {
      for (let w = 1; w <= 10; w++) {
        if (!record.completedWeeks[weekTag(t, w)]) {
          nextRecommendedTerm = t;
          nextRecommendedWeek = w;
          foundIncomplete = true;
          break;
        }
      }
      if (foundIncomplete) break;
    }
    if (foundIncomplete) {
      nextActionSummary =
        completedCount === 0
          ? `Ready to begin Term ${nextRecommendedTerm}, Week ${nextRecommendedWeek}.`
          : `Continue to Term ${nextRecommendedTerm}, Week ${nextRecommendedWeek} (${completedCount}/40 ATP weeks completed; ${recommendedTier} tier active).`;
    } else {
      nextRecommendedTerm = 4;
      nextRecommendedWeek = 10;
      nextActionSummary = 'All 40 ATP weeks completed! Focus on Extension Challenge revision and timed exam papers.';
    }
  }

  return {
    subjectKey: record.subjectKey,
    completedCount,
    totalWeeks,
    completionPct,
    quizzesTaken,
    averageQuizPct,
    masteryPct,
    dbeLevelCode,
    recommendedTier,
    tierReason,
    knowledgeGaps,
    lowScoreWeeks,
    nextRecommendedTerm,
    nextRecommendedWeek,
    nextActionSummary,
  };
}

export interface ImportedCapsReferenceMatch {
  id: string;
  name: string;
  source: 'library_db' | 'adre_studio';
  excerpt: string;
  addedAt?: string;
  classification: CapsResourceClassification;
}

/**
 * Surfaces and automatically classifies matching CAPS / ATP / Study Guide files
 * imported into browser Library (IndexedDB) or ADRE Studio by language, grade,
 * subject, and CAPS topic.
 */
export async function findMatchingImportedCapsDocs(params: {
  grade: SaCapsGradeKey;
  subjectId: string;
  languageId?: string;
  teachingLanguageId?: SaTeachingLanguageId;
}): Promise<{
  totalImportedInLibrary: number;
  matches: ImportedCapsReferenceMatch[];
  allClassified: ImportedCapsReferenceMatch[];
}> {
  const gradeMeta = getCapsGradeMeta(params.grade);
  const subject = SA_CAPS_SUBJECT_TEMPLATES.find((s) => s.id === params.subjectId);
  const subjectTitle = subject ? getCapsSubjectDisplayTitle(subject, params.languageId) : params.subjectId;
  const gToken = params.grade === 'grade_r' ? 'grade r' : `grade ${gradeMeta.gradeNumber}`;
  const gShortToken = params.grade === 'grade_r' ? 'gr r' : `gr ${gradeMeta.gradeNumber}`;
  const subjTokens = subjectTitle
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .split(/[\s/&,]+/)
    .filter((w) => w.length >= 4 && w !== 'language' && w !== 'studies' && w !== 'first' && w !== 'second' && w !== 'home' && w !== 'additional');

  const matches: ImportedCapsReferenceMatch[] = [];
  const allClassified: ImportedCapsReferenceMatch[] = [];
  let totalImportedInLibrary = 0;

  try {
    const stored = await listStoredLibraryFiles();
    totalImportedInLibrary += stored.length;
    for (const rec of stored) {
      const text = rec.text || '';
      const classification = classifyResourceForCaps({
        title: rec.name,
        text,
        fallbackGrade: params.grade,
      });
      const entry: ImportedCapsReferenceMatch = {
        id: `lib_${rec.id ?? rec.name}`,
        name: rec.name,
        source: 'library_db',
        excerpt: text ? text.slice(0, 220).replace(/\s+/g, ' ').trim() : 'Binary/PDF file stored in Library.',
        addedAt: rec.addedAt,
        classification,
      };
      allClassified.push(entry);

      const hay = `${rec.name} ${text.slice(0, 600)}`.toLowerCase();
      const hitsSubject =
        classification.detectedSubjectId === params.subjectId ||
        subjTokens.some((t) => hay.includes(t)) ||
        Boolean(subject?.isLanguage && hay.includes(subjectTitle.split(' ')[0].toLowerCase()));
      const hitsGrade =
        classification.detectedGrade === params.grade ||
        hay.includes(gToken) ||
        hay.includes(gShortToken) ||
        hay.includes(`g${gradeMeta.gradeNumber}`);
      const hitsLang =
        !params.teachingLanguageId ||
        classification.detectedLanguageId === params.teachingLanguageId ||
        classification.detectedLanguageId === 'en' ||
        classification.detectedLanguageId === 'unknown';

      if ((hitsSubject && hitsGrade) || (hitsSubject && hitsLang && classification.matchedTopics.length > 0)) {
        matches.push(entry);
      }
    }
  } catch {
    // ignore IndexedDB unavailability
  }

  try {
    const { snapshot } = await loadAdreStudioSnapshot();
    const adreDocs = Array.isArray(snapshot?.documents) ? snapshot.documents : [];
    totalImportedInLibrary += adreDocs.length;
    for (const d of adreDocs) {
      const text = d.extractedText || '';
      const classification = classifyResourceForCaps({
        title: d.name,
        text,
        fallbackGrade: params.grade,
      });
      const entry: ImportedCapsReferenceMatch = {
        id: `adre_${d.id}`,
        name: d.name,
        source: 'adre_studio',
        excerpt: text ? text.slice(0, 220).replace(/\s+/g, ' ').trim() : 'Document ingested in ADRE Studio.',
        addedAt: d.ingestedAt,
        classification,
      };
      allClassified.push(entry);

      const hay = `${d.name} ${text.slice(0, 600)}`.toLowerCase();
      const hitsSubject =
        classification.detectedSubjectId === params.subjectId ||
        subjTokens.some((t) => hay.includes(t));
      const hitsGrade =
        classification.detectedGrade === params.grade ||
        hay.includes(gToken) ||
        hay.includes(gShortToken);
      if (hitsSubject || (hitsGrade && hay.includes('caps'))) {
        matches.push(entry);
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    totalImportedInLibrary,
    matches: matches.slice(0, 12),
    allClassified: allClassified.slice(0, 24),
  };
}

import type { UniversityMaterial } from './api.ts';
import type {
  CloneCourseModule,
  CloneLesson,
  CloneMcqQuestion,
  CloneWrittenQuestion,
  EducationalToolKey,
  StudyLevelKey,
} from '../data/educationAcademy.ts';
import { getMergedGlobalFaculties } from '../data/universityFaculties.ts';
import { GRADE_TO_PHASE, isSadcGradeKey } from '../data/sadcSchoolCurricula.ts';
import type { SourceDoc } from '../types/investigation.ts';
import type { AdreStudioDocument } from '../types/adre.ts';

export const AUTONOMOUS_CURRICULUM_STORAGE_KEY = 'scav_autonomous_curriculum_v1';
export const CLASSIFIER_VERSION = 2;

export type CurriculumSourceKind = 'paper' | 'sent_file' | 'case_doc' | 'adre_pdf';

export interface ReadingAllocationAnalysis {
  classifierVersion: number;
  wordsRead: number;
  confidencePct: number;
  matchedTerms: string[];
  detectedThemes: string[];
  readingExcerpt: string;
  allocationReason: string;
  runnerUpName?: string;
  runnerUpConfidencePct?: number;
  needsReview: boolean;
  readAt: string;
  manuallyAssigned?: boolean;
}

export interface SynthesizedCurriculumItem {
  id: string;
  fingerprint: string;
  targetTool: EducationalToolKey | 'any';
  targetDepartmentId?: string;
  targetDisciplineName: string;
  targetLevels: StudyLevelKey[]; // empty means applies across higher_ed / all non-school
  sourceKind: CurriculumSourceKind;
  sourceLabel: string;
  sourceTitle: string;
  sourceUrl?: string;
  sourceDate?: string;
  createdAt: string;
  readingAnalysis?: ReadingAllocationAnalysis;
  module: CloneCourseModule;
  mcqQuestions: CloneMcqQuestion[];
  writtenQuestions: CloneWrittenQuestion[];
}

export interface AutonomousCurriculumState {
  version: 1;
  classifierVersion: number;
  lastScanAt: string | null;
  seededSentFiles: boolean;
  items: SynthesizedCurriculumItem[];
  flaggedItemIds: string[];
  stats: {
    papersProcessed: number;
    sentFilesSeeded: number;
    caseDocsProcessed: number;
    adrePdfsProcessed: number;
  };
}

interface CandidateProfile {
  tool: EducationalToolKey;
  departmentId?: string;
  disciplineName: string;
  phrases: string[];
  strongTerms: string[];
  supportTerms: string[];
}

const STOP_WORDS = new Set([
  'about', 'above', 'across', 'after', 'again', 'against', 'almost', 'along', 'already',
  'among', 'analysis', 'analyze', 'analyse', 'approach', 'approaches', 'around', 'article',
  'author', 'authors', 'based', 'because', 'before', 'being', 'below', 'between', 'chapter',
  'could', 'course', 'data', 'different', 'document', 'during', 'effect', 'effects', 'either',
  'evidence', 'example', 'factor', 'factors', 'first', 'follow', 'following', 'found', 'further',
  'general', 'given', 'global', 'group', 'groups', 'however', 'important', 'include', 'including',
  'increase', 'information', 'into', 'issue', 'issues', 'journal', 'knowledge', 'large', 'later',
  'level', 'levels', 'local', 'major', 'making', 'management', 'many', 'method', 'methods',
  'model', 'models', 'modern', 'moreover', 'national', 'number', 'often', 'other', 'others',
  'overall', 'paper', 'papers', 'part', 'parts', 'people', 'period', 'place', 'point', 'points',
  'policy', 'policies', 'possible', 'practice', 'present', 'problem', 'process', 'processes',
  'provide', 'public', 'purpose', 'quality', 'question', 'questions', 'rather', 'recent',
  'report', 'research', 'result', 'results', 'review', 'role', 'same', 'science', 'sciences',
  'second', 'section', 'several', 'should', 'shown', 'shows', 'significant', 'since', 'small',
  'social', 'some', 'source', 'sources', 'specific', 'state', 'states', 'studies', 'study',
  'subject', 'such', 'support', 'system', 'systems', 'table', 'terms', 'their', 'there', 'these',
  'thing', 'things', 'third', 'those', 'though', 'three', 'through', 'total', 'toward', 'towards',
  'under', 'understanding', 'university', 'using', 'value', 'values', 'various', 'very', 'where',
  'whether', 'which', 'while', 'within', 'without', 'work', 'works', 'world', 'would', 'years',
]);

const GENERIC_DEPT_WORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'into', 'general', 'applied', 'advanced', 'global',
  'international', 'modern', 'contemporary', 'studies', 'study', 'science', 'sciences',
  'management', 'administration', 'department', 'faculty', 'school', 'college', 'concepts',
  'theory', 'policy', 'practice', 'methods', 'analysis', 'design', 'engineering', 'business',
  'research', 'systems', 'education', 'health', 'law', 'economics',
]);

function isExcludedHandoverFile(title?: string, url?: string): boolean {
  const hay = `${title || ''} ${url || ''}`.toLowerCase();
  return /handover/.test(hay);
}

function normText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashKey(s: string): string {
  const n = normText(s);
  let h = 2166136261;
  for (let i = 0; i < n.length; i++) {
    h ^= n.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h${(h >>> 0).toString(36)}`;
}

function tokenize(text: string): string[] {
  return normText(text)
    .split(' ')
    .filter((w) => w.length >= 2);
}

function buildTokenCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const w of tokenize(text)) {
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return counts;
}

function countPhraseOccurrences(paddedNorm: string, phrase: string): number {
  const p = normText(phrase);
  if (p.length < 4 || !p.includes(' ')) return 0;
  const target = ` ${p} `;
  let count = 0;
  let idx = 0;
  while (idx <= paddedNorm.length) {
    const hit = paddedNorm.indexOf(target, idx);
    if (hit < 0) break;
    count++;
    idx = hit + target.length - 1;
    if (count >= 12) break;
  }
  return count;
}

function extractKeySentences(text: string, maxCount = 4): string[] {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const raw = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 280);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of raw) {
    const k = normText(s).slice(0, 60);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
    if (out.length >= maxCount) break;
  }
  return out;
}

function extractCandidateTerms(text: string, maxTerms = 5): string[] {
  const counts = new Map<string, number>();
  for (const w of tokenize(text)) {
    if (w.length < 5 || STOP_WORDS.has(w) || /^\d+$/.test(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxTerms)
    .map(([word]) => word.charAt(0).toUpperCase() + word.slice(1));
}

function extractMarkdownHeadings(text: string): string {
  const lines = String(text || '').split(/\r?\n/);
  const headings: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,4}\s+/.test(trimmed)) {
      headings.push(trimmed.replace(/^#{1,4}\s+/, ''));
    } else if (
      trimmed.length >= 6 &&
      trimmed.length <= 80 &&
      /^[A-Z0-9][A-Z0-9\s:&,\-/()]{4,}$/.test(trimmed)
    ) {
      headings.push(trimmed);
    }
    if (headings.length >= 20) break;
  }
  return headings.join(' . ');
}

function inferStudyLevelsFromContent(
  title: string,
  body: string,
  sourceKind: CurriculumSourceKind,
  explicitLevel?: string
): StudyLevelKey[] {
  if (explicitLevel === 'honours' || explicitLevel === 'masters' || explicitLevel === 'doctoral') {
    return [explicitLevel, 'continuing'];
  }
  const combined = `${title} ${body}`.toLowerCase();
  const words = tokenize(body);
  const avgWordLen =
    words.length > 0 ? words.reduce((s, w) => s + w.length, 0) / words.length : 5;

  const isSchoolOriented =
    /(grade\s*(1|2|3|4|5|6|7|8|9|10|11|12)|caps|zimsec|bgcse|nssce|msce|primary school|high school|secondary school|matric|o-level|a-level|syllabus|worksheet|learner|pupil)/.test(
      combined
    );
  const isAdvancedResearch =
    /(econometric|regression|panel data|meta-analysis|empirical|p\s*<\s*0\.0|methodology|theoretical framework|longitudinal|hypothesis|statistical significance|peer-reviewed|randomized controlled|doi)/.test(
      combined
    );

  if (isSchoolOriented && !isAdvancedResearch) {
    if (/(grade\s*(1|2|3)\b|phonics|foundation phase|early reading|counting)/.test(combined)) {
      return ['grade_1_3', 'grade_4_6'];
    }
    if (/(grade\s*(4|5|6)\b|intermediate phase|primary school)/.test(combined)) {
      return ['grade_4_6', 'grade_7_9'];
    }
    if (/(grade\s*(7|8|9)\b|junior secondary|senior phase)/.test(combined)) {
      return ['grade_7_9', 'grade_10_12'];
    }
    return ['grade_10_12', 'undergraduate'];
  }

  if (isAdvancedResearch || avgWordLen >= 5.9 || sourceKind === 'paper') {
    return ['undergraduate', 'honours', 'masters', 'continuing'];
  }
  return ['grade_10_12', 'undergraduate', 'continuing'];
}

function buildAllCandidateProfiles(): CandidateProfile[] {
  const profiles: CandidateProfile[] = [];

  // 1. All merged University & College faculties / departments (dynamic, includes custom faculties)
  const faculties = getMergedGlobalFaculties();
  for (const fac of faculties) {
    for (const dept of fac.departments) {
      const phrases: string[] = [];
      const strongSet = new Set<string>();
      const supportSet = new Set<string>();

      const deptNorm = normText(dept.name);
      if (deptNorm.includes(' ')) phrases.push(deptNorm);

      for (const w of tokenize(dept.name)) {
        if (w.length >= 4 && !STOP_WORDS.has(w) && !GENERIC_DEPT_WORDS.has(w)) {
          strongSet.add(w);
        } else if (w.length >= 4 && !STOP_WORDS.has(w)) {
          supportSet.add(w);
        }
      }

      for (const topic of dept.keyTopics || []) {
        const tNorm = normText(topic);
        if (tNorm.includes(' ')) phrases.push(tNorm);
        for (const w of tokenize(topic)) {
          if (w.length >= 4 && !STOP_WORDS.has(w)) {
            supportSet.add(w);
          }
        }
      }

      for (const w of tokenize(dept.description || '')) {
        if (w.length >= 5 && !STOP_WORDS.has(w) && !GENERIC_DEPT_WORDS.has(w)) {
          supportSet.add(w);
        }
      }

      profiles.push({
        tool: 'university_faculties',
        departmentId: dept.id,
        disciplineName: dept.name,
        phrases: Array.from(new Set(phrases)),
        strongTerms: Array.from(strongSet),
        supportTerms: Array.from(supportSet).filter((w) => !strongSet.has(w)),
      });
    }
  }

  // 2. Investigation Academy (only selected when investigative methodology genuinely dominates)
  profiles.push({
    tool: 'scav_investigation_academy',
    disciplineName: 'Investigation Academy',
    phrases: [
      'squeeze through',
      'counter evidence',
      'publication identity',
      'evidence grade',
      'verbatim quote',
      'kill condition',
      'source reliability',
      'primary record',
      'lobbying disclosure',
      'confirmation bias',
      'investigative journalism',
      'fact checking',
      'buu updater',
      'safety gate',
    ],
    strongTerms: [
      'scav', 'panoptic', 'corvus', 'ascent', 'forager', 'falsification', 'falsify',
      'deduplication', 'deduplicate', 'syndicated', 'fara', 'subpoena', 'whistleblower',
      'disproof', 'corroboration', 'provenance', 'adjudicate', 'adjudication',
    ],
    supportTerms: [
      'verbatim', 'citation', 'primary', 'archive', 'chronology', 'hypothesis',
      'contradiction', 'omission', 'bias', 'evidence', 'verification', 'audit',
      'filing', 'disclosure', 'transparency', 'methodology', 'framing',
    ],
  });

  // 3. Core School / ADRE Disciplines (balanced, word-boundary safe, no shortcuts)
  const coreDisciplines: Array<{
    name: string;
    phrases: string[];
    strongTerms: string[];
    supportTerms: string[];
  }> = [
    {
      name: 'Mathematics',
      phrases: ['linear algebra', 'differential equation', 'quadratic equation', 'number theory', 'euclidean geometry', 'probability distribution', 'standard deviation', 'calculus derivative'],
      strongTerms: ['algebra', 'calculus', 'geometry', 'trigonometry', 'theorem', 'polynomial', 'matrix', 'integral', 'derivative', 'equation', 'logarithm', 'probability', 'statistics', 'arithmetic', 'fractions', 'quadratic'],
      supportTerms: ['proof', 'variable', 'function', 'graph', 'vector', 'ratio', 'percentage', 'angle', 'triangle', 'mean', 'median', 'variance', 'number', 'formula'],
    },
    {
      name: 'Science',
      phrases: ['scientific method', 'periodic table', 'chemical reaction', 'cell division', 'newtons law', 'ohms law', 'climate change', 'solar system', 'food chain', 'dna replication'],
      strongTerms: ['biology', 'chemistry', 'physics', 'molecule', 'atom', 'quantum', 'photosynthesis', 'ecosystem', 'genetics', 'chromosome', 'thermodynamics', 'velocity', 'acceleration', 'electricity', 'magnetism', 'evolution', 'acid', 'enzyme'],
      supportTerms: ['experiment', 'cell', 'energy', 'force', 'gravity', 'species', 'organism', 'chemical', 'circuit', 'light', 'wave', 'pressure', 'temperature', 'laboratory', 'hypothesis'],
    },
    {
      name: 'History',
      phrases: ['cold war', 'world war', 'industrial revolution', 'civil rights', 'colonial era', 'primary source', 'apartheid regime', 'liberation struggle', 'treaty of'],
      strongTerms: ['colonialism', 'empire', 'monarchy', 'apartheid', 'revolution', 'treaty', 'century', 'medieval', 'dynasty', 'archaeology', 'independence', 'decolonization', 'slavery', 'federation', 'historiography'],
      supportTerms: ['historical', 'war', 'chronology', 'archive', 'era', 'leaders', 'kingdom', 'rebellion', 'constitution', 'heritage', 'memory', 'source', 'period'],
    },
    {
      name: 'Geography',
      phrases: ['plate tectonics', 'river basin', 'urban settlement', 'population density', 'climate zone', 'map skills', 'gis mapping', 'coastal erosion'],
      strongTerms: ['geomorphology', 'climatology', 'topography', 'cartography', 'watershed', 'latitude', 'longitude', 'continent', 'earthquake', 'volcano', 'deforestation', 'urbanization', 'biome', 'monsoon', 'migration', 'drainage'],
      supportTerms: ['map', 'river', 'climate', 'soil', 'rainfall', 'settlement', 'terrain', 'region', 'landscape', 'erosion', 'glacier', 'ocean', 'resource', 'drought'],
    },
    {
      name: 'Computer Science',
      phrases: ['machine learning', 'artificial intelligence', 'data structure', 'neural network', 'operating system', 'software engineering', 'cyber security', 'computer network', 'object oriented'],
      strongTerms: ['algorithm', 'algorithms', 'programming', 'python', 'javascript', 'typescript', 'compiler', 'database', 'sql', 'encryption', 'cybersecurity', 'blockchain', 'cryptography', 'software', 'coding', 'api', 'server', 'recursion'],
      supportTerms: ['code', 'network', 'binary', 'compute', 'digital', 'protocol', 'architecture', 'variable', 'loop', 'cloud', 'model', 'dataset', 'automation', 'hardware'],
    },
    {
      name: 'Law (general concepts)',
      phrases: ['rule of law', 'constitutional court', 'human rights', 'due process', 'criminal law', 'contract law', 'tort law', 'supreme court', 'separation of powers', 'international law'],
      strongTerms: ['statute', 'legislation', 'jurisdiction', 'plaintiff', 'defendant', 'prosecution', 'verdict', 'arbitration', 'constitutional', 'judiciary', 'litigation', 'liability', 'indictment', 'tribunal', 'breach', 'injunction'],
      supportTerms: ['legal', 'court', 'judge', 'rights', 'contract', 'law', 'clause', 'justice', 'appeal', 'ruling', 'amendment', 'regulation', 'compliance', 'penalty'],
    },
    {
      name: 'Business & Finance',
      phrases: ['balance sheet', 'income statement', 'cash flow', 'supply chain', 'fiscal policy', 'monetary policy', 'gross domestic product', 'financial statement', 'return on investment', 'market share'],
      strongTerms: ['accounting', 'ledger', 'audit', 'auditing', 'revenue', 'ebitda', 'dividend', 'shareholder', 'inflation', 'macroeconomics', 'microeconomics', 'taxation', 'entrepreneurship', 'budgeting', 'valuation', 'solvency', 'liquidity', 'depreciation'],
      supportTerms: ['finance', 'financial', 'profit', 'loss', 'market', 'economy', 'economic', 'trade', 'investment', 'bank', 'banking', 'credit', 'debt', 'capital', 'asset', 'equity', 'budget', 'cost'],
    },
    {
      name: 'Health (general concepts)',
      phrases: ['public health', 'mental health', 'primary care', 'blood pressure', 'immune system', 'clinical trial', 'chronic disease', 'infectious disease', 'nutrition science'],
      strongTerms: ['patient', 'clinical', 'diagnosis', 'symptom', 'vaccine', 'vaccination', 'epidemiology', 'antibiotic', 'physiology', 'anatomy', 'pathology', 'nutrition', 'hypertension', 'diabetes', 'malaria', 'therapy', 'hospital', 'surgeon'],
      supportTerms: ['health', 'medical', 'disease', 'treatment', 'medicine', 'doctor', 'nurse', 'virus', 'bacteria', 'diet', 'wellbeing', 'hygiene', 'prevention', 'risk', 'mortality'],
    },
    {
      name: 'English',
      phrases: ['reading comprehension', 'literary analysis', 'essay writing', 'figure of speech', 'point of view', 'active voice', 'passive voice', 'creative writing'],
      strongTerms: ['grammar', 'punctuation', 'metaphor', 'simile', 'allegory', 'sonnet', 'poetry', 'novel', 'stanza', 'protagonist', 'narrator', 'syntax', 'vocabulary', 'comprehension', 'rhetoric', 'literature'],
      supportTerms: ['essay', 'writing', 'reading', 'story', 'author', 'theme', 'tone', 'paragraph', 'sentence', 'character', 'dialogue', 'speech', 'text', 'summary'],
    },
    {
      name: 'Arts',
      phrases: ['visual arts', 'performing arts', 'colour theory', 'music theory', 'art history', 'graphic design', 'stage production'],
      strongTerms: ['sculpture', 'painting', 'perspective', 'composition', 'harmony', 'melody', 'choreography', 'theatre', 'drama', 'cinema', 'ceramics', 'sketch', 'palette', 'brushwork', 'exhibition'],
      supportTerms: ['art', 'arts', 'music', 'visual', 'film', 'dance', 'studio', 'creative', 'drawing', 'aesthetic', 'rhythm', 'stage', 'gallery', 'craft'],
    },
    {
      name: 'Engineering (concepts)',
      phrases: ['civil engineering', 'mechanical engineering', 'electrical engineering', 'orthographic projection', 'free body diagram', 'tensile strength', 'control system'],
      strongTerms: ['turbine', 'thermodynamic', 'hydraulics', 'structural', 'concrete', 'bridge', 'beam', 'torque', 'prototype', 'cad', 'fabrication', 'voltage', 'resistor', 'capacitor', 'pneumatic'],
      supportTerms: ['engineering', 'structure', 'mechanical', 'electrical', 'load', 'stress', 'strain', 'safety', 'blueprint', 'tolerance', 'gear', 'motor', 'sensor', 'power'],
    },
  ];

  for (const d of coreDisciplines) {
    profiles.push({
      tool: 'andre_tutor',
      disciplineName: d.name,
      phrases: d.phrases,
      strongTerms: d.strongTerms,
      supportTerms: d.supportTerms,
    });
  }

  return profiles;
}

function zoneTermScore(count: number, weight: number): number {
  if (count <= 0) return 0;
  // Sublinear saturation so repeating a word 50 times doesn't overpower diverse subject signals
  return weight * (1 + Math.log2(count));
}

export interface MaterialClassificationResult {
  tool: EducationalToolKey | 'any';
  departmentId?: string;
  disciplineName: string;
  targetLevels: StudyLevelKey[];
  readingAnalysis: ReadingAllocationAnalysis;
}

/**
 * Reads the FULL available text (title, headings, explicit concepts, abstract/opening,
 * and entire body), extracts its themes, scores EVERY candidate field of study
 * simultaneously without hardcoded shortcuts, and explains why the field was chosen.
 */
export function readAndAnalyzeSubjectContent(input: {
  title: string;
  text: string;
  concepts?: Array<{ term: string; definition?: string }>;
  venueOrMeta?: string;
  sourceKind: CurriculumSourceKind;
  explicitLevel?: string;
}): MaterialClassificationResult {
  const title = String(input.title || '').trim();
  const body = String(input.text || '').trim();
  const headings = extractMarkdownHeadings(body);
  const conceptText = (input.concepts || [])
    .map((c) => `${c.term} ${c.definition || ''}`)
    .join(' ');
  const opening = body.slice(0, 1400);
  const metaText = String(input.venueOrMeta || '').trim();

  const fullWords = tokenize(`${title} ${body}`);
  const wordsRead = fullWords.length;

  const titleCounts = buildTokenCounts(`${title} ${headings}`);
  const conceptCounts = buildTokenCounts(`${conceptText} ${metaText}`);
  const openingCounts = buildTokenCounts(opening);
  const bodyCounts = buildTokenCounts(body);

  const paddedTitle = ` ${normText(`${title} ${headings}`)} `;
  const paddedOpening = ` ${normText(`${conceptText} ${opening}`)} `;
  const paddedBody = ` ${normText(body)} `;

  const candidates = buildAllCandidateProfiles();

  type ScoredCandidate = {
    profile: CandidateProfile;
    score: number;
    evidence: Map<string, number>;
    distinctHits: number;
  };

  const scored: ScoredCandidate[] = [];

  for (const profile of candidates) {
    let score = 0;
    const evidence = new Map<string, number>();

    const recordHit = (term: string, delta: number) => {
      if (delta <= 0) return;
      score += delta;
      evidence.set(term, (evidence.get(term) || 0) + delta);
    };

    // Multi-word exact phrases are the strongest semantic indicators
    for (const phrase of profile.phrases) {
      const tHits = countPhraseOccurrences(paddedTitle, phrase);
      const oHits = countPhraseOccurrences(paddedOpening, phrase);
      const bHits = countPhraseOccurrences(paddedBody, phrase);
      if (tHits > 0) recordHit(phrase, zoneTermScore(tHits, 9.5));
      else if (oHits > 0) recordHit(phrase, zoneTermScore(oHits, 6.5));
      else if (bHits > 0) recordHit(phrase, zoneTermScore(bHits, 4.0));
    }

    // Strong domain-identifying single words (word-boundary matched via token maps)
    for (const term of profile.strongTerms) {
      const tHits = titleCounts.get(term) || 0;
      const cHits = conceptCounts.get(term) || 0;
      const oHits = openingCounts.get(term) || 0;
      const bHits = bodyCounts.get(term) || 0;
      if (tHits > 0) recordHit(term, zoneTermScore(tHits, 4.8));
      if (cHits > 0) recordHit(term, zoneTermScore(cHits, 3.8));
      if (oHits > 0) recordHit(term, zoneTermScore(oHits, 2.6));
      if (bHits > 0) recordHit(term, zoneTermScore(bHits, 1.4));
    }

    // Supporting contextual words (require lower weight to avoid hijack by generic terms)
    for (const term of profile.supportTerms) {
      const tHits = titleCounts.get(term) || 0;
      const cHits = conceptCounts.get(term) || 0;
      const oHits = openingCounts.get(term) || 0;
      const bHits = bodyCounts.get(term) || 0;
      if (tHits > 0) recordHit(term, zoneTermScore(tHits, 1.8));
      if (cHits > 0) recordHit(term, zoneTermScore(cHits, 1.4));
      if (oHits > 0) recordHit(term, zoneTermScore(oHits, 1.0));
      if (bHits > 0) recordHit(term, zoneTermScore(bHits, 0.55));
    }

    const distinctHits = evidence.size;
    // Slight diversity bonus: a field matching 5 distinct concepts is more likely
    // the real topic than a field repeating 1 stray word 20 times.
    if (distinctHits >= 3) score += Math.min(6, (distinctHits - 2) * 1.2);

    if (score > 0.5) {
      scored.push({ profile, score, evidence, distinctHits });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const detectedThemes =
    (input.concepts || []).length > 0
      ? (input.concepts || []).slice(0, 5).map((c) => c.term)
      : extractCandidateTerms(`${title} ${headings} ${body}`, 5);

  const keySentences = extractKeySentences(body, 2);
  const readingExcerpt =
    keySentences[0] ||
    (body.length > 0 ? body.slice(0, 220).trim() + (body.length > 220 ? '…' : '') : title);

  const targetLevels = inferStudyLevelsFromContent(
    title,
    body,
    input.sourceKind,
    input.explicitLevel
  );

  const best = scored[0];
  const runnerUp = scored[1];

  // If no strong signal exists in the text, avoid fabricating confidence
  if (!best || best.score < 3.5 || best.distinctHits < 2) {
    const fallbackName = detectedThemes[0]
      ? 'General Studies (Review Allocation)'
      : 'Investigation Academy';
    const readingAnalysis: ReadingAllocationAnalysis = {
      classifierVersion: CLASSIFIER_VERSION,
      wordsRead,
      confidencePct: best ? Math.min(35, Math.round(best.score * 8)) : 12,
      matchedTerms: best
        ? Array.from(best.evidence.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([t]) => t)
        : detectedThemes.slice(0, 4).map((t) => t.toLowerCase()),
      detectedThemes,
      readingExcerpt,
      allocationReason: `Read ${wordsRead.toLocaleString()} words. Content did not show a dominant match for one specific field — held in "${
        best ? best.profile.disciplineName : fallbackName
      }" for review.`,
      runnerUpName: runnerUp?.profile.disciplineName,
      runnerUpConfidencePct: runnerUp ? Math.min(30, Math.round(runnerUp.score * 6)) : undefined,
      needsReview: true,
      readAt: new Date().toISOString(),
    };

    return {
      tool: best?.profile.tool || 'scav_investigation_academy',
      departmentId: best?.profile.departmentId,
      disciplineName: best?.profile.disciplineName || 'Investigation Academy',
      targetLevels,
      readingAnalysis,
    };
  }

  // Calibrate confidence from absolute strength + margin over runner-up
  const ratio = runnerUp ? best.score / (best.score + runnerUp.score) : 0.92;
  const strengthFactor = Math.min(1, best.score / 22);
  const rawConfidence = (ratio * 0.65 + strengthFactor * 0.35) * 100;
  const confidencePct = Math.max(25, Math.min(97, Math.round(rawConfidence)));
  const runnerUpConfidencePct = runnerUp
    ? Math.max(5, Math.min(confidencePct - 1, Math.round((runnerUp.score / best.score) * confidencePct)))
    : undefined;

  const matchedTerms = Array.from(best.evidence.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term]) => term);

  const needsReview = confidencePct < 48 || Boolean(runnerUp && runnerUp.score / best.score > 0.85);

  const reasonParts = [
    `Read ${wordsRead.toLocaleString()} words`,
    `matched ${matchedTerms.slice(0, 4).map((t) => `"${t}"`).join(', ')}`,
    `${confidencePct}% fit for ${best.profile.disciplineName}`,
  ];
  if (runnerUp && runnerUpConfidencePct !== undefined) {
    reasonParts.push(`vs. ${runnerUp.profile.disciplineName} (${runnerUpConfidencePct}%)`);
  }

  return {
    tool: best.profile.tool,
    departmentId: best.profile.departmentId,
    disciplineName: best.profile.disciplineName,
    targetLevels,
    readingAnalysis: {
      classifierVersion: CLASSIFIER_VERSION,
      wordsRead,
      confidencePct,
      matchedTerms,
      detectedThemes,
      readingExcerpt,
      allocationReason: `${reasonParts.join(' · ')}.`,
      runnerUpName: runnerUp?.profile.disciplineName,
      runnerUpConfidencePct,
      needsReview,
      readAt: new Date().toISOString(),
    },
  };
}

/**
 * Backwards-compatible wrapper exposing the content-reading classifier.
 */
export function classifyMaterialDestination(
  title: string,
  text: string
): {
  tool: EducationalToolKey | 'any';
  departmentId?: string;
  disciplineName: string;
  readingAnalysis: ReadingAllocationAnalysis;
} {
  const res = readAndAnalyzeSubjectContent({
    title,
    text,
    sourceKind: 'paper',
  });
  return {
    tool: res.tool,
    departmentId: res.departmentId,
    disciplineName: res.disciplineName,
    readingAnalysis: res.readingAnalysis,
  };
}

/**
 * Real educational lessons, tests & exam questions distilled from non-handover
 * teaching pack files sent into the workspace (`public/corvus-teaching-assembly-upgrade.json`).
 * Handover files are explicitly excluded.
 */
export function buildSentFilesSeedItems(): SynthesizedCurriculumItem[] {
  const now = new Date().toISOString();
  const corvusBody =
    'CORVUS SCAVENGER teaching assembly guide covering neutral research questions, independent source categories, publication identity deduplication, verbatim quote verification, PANOPTIC Squeeze Through causal chain testing, counter-evidence adjudication, kill condition disproof tests, APK packaging, and declarative JSON upgrades.';
  const analysis = readAndAnalyzeSubjectContent({
    title: 'CORVUS Teaching Upgrade — How to Put It All Together',
    text: corvusBody,
    sourceKind: 'sent_file',
  });

  const corvusAssemblyItem: SynthesizedCurriculumItem = {
    id: 'sent_corvus_teaching_assembly',
    fingerprint: 'sent:corvus-teaching-assembly-guide:v1',
    targetTool: 'scav_investigation_academy',
    targetDisciplineName: 'Investigation Academy',
    targetLevels: ['grade_10_12', 'undergraduate', 'honours', 'masters', 'doctoral', 'continuing'],
    sourceKind: 'sent_file',
    sourceLabel: 'Sent File · corvus-teaching-assembly-upgrade.json',
    sourceTitle: 'CORVUS Teaching Upgrade — How to Put It All Together',
    sourceUrl: '/corvus-teaching-assembly-upgrade.json',
    sourceDate: '2026',
    createdAt: now,
    readingAnalysis: {
      ...analysis.readingAnalysis,
      allocationReason:
        'Read corvus-teaching-assembly-upgrade.json · Matched "publication identity", "squeeze through", "verbatim quote", "counter evidence", "kill condition" → Investigation Academy.',
    },
    module: {
      id: 'mod_sent_corvus_assembly',
      code: 'FILE-CORV-101',
      title: 'How to Put CORVUS / SCAVENGER Together',
      credits: 10,
      studyHours: 12,
      description:
        'Hands-on curriculum extracted directly from your uploaded corvus-teaching-assembly-upgrade.json file: APK packaging, JSON upgrades, neutral investigations, multi-engine synthesis, and Regenerative QR.',
      learningOutcomes: [
        'Assemble a neutral multi-source investigation without confirmation bias.',
        'Connect SCAV 10, ASCENT, and PANOPTIC Squeeze Through causal testing.',
        'Package offline builds and install safe JSON upgrades without recompiling.',
      ],
      lessons: [
        {
          id: 'les_sent_corvus_1',
          title: 'Build & Upgrade Workflow (APK + Safe JSON Packs)',
          durationMinutes: 20,
          objective: 'Separate the stable standalone shell from live declarative .json upgrades.',
          keyPoints: [
            'Use index.html (standalone single-file bundle) as the entry file in HTML-to-APK builders.',
            'Import .json upgrade packs inside Upgrade Centre instead of rebuilding the APK for themes, connectors, or lessons.',
            'Upgrade validation ensures .json packs contain zero executable scripts.',
          ],
          summary:
            'Keeping one stable app shell while loading declarative JSON upgrades keeps offline builds safe and flexible.',
          readingRef: 'Sent File: public/corvus-teaching-assembly-upgrade.json (Lessons 1–2)',
        },
        {
          id: 'les_sent_corvus_2',
          title: 'Assemble an Investigation (Question → Sources → Quotes)',
          durationMinutes: 25,
          objective: 'Frame neutral research questions and collect independent source categories.',
          keyPoints: [
            'Isolate each investigation in its own workspace so unrelated cases never pollute narrative clusters.',
            'Avoid loaded terms like "rigged" or "corruptly" in the research question; ask WHAT happened and HOW.',
            'Pair at least 2 independent publication identities across distinct categories (e.g., Primary Record + Academic).',
            'Every relationship claim requires a verbatim 50+ character quote naming both endpoints.',
          ],
          summary:
            'Neutral questions plus independent multi-category sourcing expose omissions while preventing confirmation bias.',
          readingRef: 'Sent File: public/corvus-teaching-assembly-upgrade.json (Lesson 3)',
        },
        {
          id: 'les_sent_corvus_3',
          title: 'Connect SCAV 10, ASCENT & PANOPTIC Squeeze Through',
          durationMinutes: 25,
          objective: 'Trace claims from framing comparison to dated procedural decisions and disproof conditions.',
          keyPoints: [
            'ASCENT compares framing clusters and identifies baseline factual omissions across sources.',
            'PANOPTIC lines up dated milestones: actor → documented request → decision entry date → final outcome.',
            'SCAV 10 separates co-attendance from direct coordination and requires adjudicating every counter-evidence record.',
            'Author at least one specific Kill Condition stating what filing would disprove the hypothesis.',
          ],
          summary:
            'Separating narrative framing, procedural chronology, and verified evidence keeps conclusions defensible.',
          readingRef: 'Sent File: public/corvus-teaching-assembly-upgrade.json (Lesson 4)',
        },
      ],
    },
    mcqQuestions: [
      {
        id: 'mcq_sent_corvus_1',
        question:
          'Four news sites republish the exact same wire press release verbatim. How many independent sources is that for evidence grading?',
        options: [
          'One publication identity — syndicated copies do not multiply independent corroboration.',
          'Four independent sources because they use four different domain names.',
          'Two sources if at least two headlines were rewritten.',
          'Full primary proof (Grade 7/7) automatically.',
        ],
        correctIndex: 0,
        explanation:
          'Source: corvus-teaching-assembly-upgrade.json — CORVUS/SCAVENGER deduplicates publication identities using normalized quotes, DOIs, and text fingerprints so syndicate repetition cannot inflate grades.',
        topicTag: 'Sent File · Deduplication',
        difficulty: 'applied',
        marks: 5,
      },
      {
        id: 'mcq_sent_corvus_2',
        question:
          'In PANOPTIC Squeeze Through analysis, two organizations share an advisor and one benefited after a rule changed. What is established?',
        options: [
          'Only a relationship and a plausible benefit — influence still requires dated request and adoption links.',
          'Direct coordination and causation are automatically proven.',
          'Nothing can ever be investigated further.',
          'Evidence status moves straight to Approved without counter-evidence review.',
        ],
        correctIndex: 0,
        explanation:
          'Source: corvus-teaching-assembly-upgrade.json — Every Squeeze Through link needs its own dated source from actor interest through documented submission and adoption.',
        topicTag: 'Sent File · Squeeze Through',
        difficulty: 'applied',
        marks: 5,
      },
    ],
    writtenQuestions: [
      {
        id: 'wr_sent_corvus_1',
        prompt:
          '[From Sent File: corvus-teaching-assembly-upgrade.json] Design a 4-step workflow showing how you connect FORAGER, ASCENT, PANOPTIC, and SCAV 10 to test a contested policy decision without confirmation bias.',
        marks: 15,
        suggestedMinutes: 10,
        rubricPoints: [
          'Starts with a neutral research question and multi-category independent sourcing.',
          'Deduplicates syndicated press releases into publication identities.',
          'Applies dated Squeeze Through steps rather than inferring influence from benefit alone.',
          'Includes counter-evidence adjudication and an explicit Kill Condition.',
        ],
        modelAnswerOutline:
          'Open a dedicated workspace with a neutral WHAT/HOW question, ingest independent primary + academic/media sources, run ASCENT omission checks, build a dated PANOPTIC Squeeze Through chain, and approve links in SCAV 10 only after adjudicating counter-evidence and defining disproof criteria.',
      },
    ],
  };

  return [corvusAssemblyItem];
}

/**
 * Autonomously synthesizes a Course Module + MCQ Test Questions + Written Exam Question
 * from ANY ingested scholarly paper (`UniversityMaterial`) after reading its content.
 */
export function synthesizeFromUniversityPaper(mat: UniversityMaterial): SynthesizedCurriculumItem | null {
  if (isExcludedHandoverFile(mat.title, mat.url)) return null;
  const fullBody = [
    mat.abstractText || '',
    (mat.extractedConcepts || []).map((c) => `${c.term}: ${c.definition}`).join('. '),
    (mat.practiceQuestions || []).map((p) => `${p.question} ${p.correct || ''}`).join(' '),
  ]
    .filter(Boolean)
    .join('\n');

  const dest = readAndAnalyzeSubjectContent({
    title: mat.title,
    text: fullBody,
    concepts: mat.extractedConcepts,
    venueOrMeta: mat.venue || mat.provider,
    sourceKind: 'paper',
    explicitLevel: mat.level,
  });

  const fp = `paper:${hashKey(mat.sha256 || mat.url || mat.title)}`;
  const id = `auto_paper_${hashKey(mat.id || mat.title)}`;
  const authors = (mat.authors || []).slice(0, 3).join(', ') || mat.provider || 'Scholarly Source';
  const venue = mat.venue || mat.provider || 'Peer-Reviewed Literature';
  const keySentences = extractKeySentences(mat.abstractText || '', 3);
  const concepts = (mat.extractedConcepts || []).slice(0, 4);
  const primaryTerm =
    concepts[0]?.term ||
    dest.readingAnalysis.detectedThemes[0] ||
    mat.title.slice(0, 36);

  const lessons: CloneLesson[] = [
    {
      id: `${id}_l1`,
      title: `Paper Brief: ${mat.title.slice(0, 68)}${mat.title.length > 68 ? '…' : ''}`,
      durationMinutes: 20,
      objective: `Evaluate the core argument, scope, and evidence quality of ${authors} (${mat.year || 'n.d.'}).`,
      keyPoints:
        keySentences.length > 0
          ? keySentences
          : [
              `Published in ${venue} (${mat.year || 'n.d.'}) by ${authors}.`,
              `Core focus terms identified: ${dest.readingAnalysis.detectedThemes.join(', ') || 'foundational methodology'}.`,
              'Check methodology, sample limits, and independent replication before generalizing conclusions.',
            ],
      summary: `Auto-synthesized from ${venue} (${mat.year || 'n.d.'}) — always verify quotations and findings against the full original publication.`,
      readingRef: `${authors} (${mat.year || 'n.d.'}). ${mat.title}. ${venue}${mat.url ? ` · ${mat.url}` : ''}`,
    },
  ];

  if (concepts.length > 0) {
    lessons.push({
      id: `${id}_l2`,
      title: `Extracted Concepts & Definitions (${concepts.length})`,
      durationMinutes: 15,
      objective: `Master the key domain concepts extracted from this paper.`,
      keyPoints: concepts.map((c) => `${c.term}: ${c.definition.slice(0, 180)}`),
      summary: `These definitions connect this paper directly into ${dest.disciplineName} exams and applied analysis.`,
      readingRef: `${mat.title} (${mat.provider || 'Scholarly'})`,
    });
  }

  const mcqQuestions: CloneMcqQuestion[] = [];

  for (const [pIdx, pq] of (mat.practiceQuestions || []).slice(0, 2).entries()) {
    if (pq.question && pq.correct && Array.isArray(pq.distractors) && pq.distractors.length > 0) {
      mcqQuestions.push({
        id: `${id}_pq_${pIdx}`,
        question: pq.question,
        options: [pq.correct, ...pq.distractors.slice(0, 3)],
        correctIndex: 0,
        explanation: pq.explanation || `Grounded in ${mat.title} (${venue}).`,
        topicTag: `Auto · ${primaryTerm}`,
        difficulty: 'applied',
        marks: 5,
      });
    }
  }

  if (mcqQuestions.length === 0) {
    mcqQuestions.push({
      id: `${id}_mcq1`,
      question: `In the ingested paper "${mat.title.slice(0, 75)}${mat.title.length > 75 ? '…' : ''}" (${authors}, ${mat.year || 'n.d.'}), which approach reflects proper scholarly use of its findings?`,
      options: [
        `Treat it as sourced evidence from ${venue}, check its sample/limits, and corroborate against independent studies.`,
        'Assume it is universally proven without reading the methodology or counter-studies.',
        'Copy syndicated summaries of the title as multiple independent citations.',
        'Remove author attribution and treat claims as primary legal records.',
      ],
      correctIndex: 0,
      explanation: `Auto-generated from ${authors} (${mat.year || 'n.d.'}), ${venue}. Independent corroboration and explicit limits are required in scholarly grading.`,
      topicTag: `Auto · ${primaryTerm}`,
      difficulty: 'applied',
      marks: 5,
    });
  }

  if (concepts[0]) {
    mcqQuestions.push({
      id: `${id}_mcq2`,
      question: `Based on "${mat.title.slice(0, 60)}${mat.title.length > 60 ? '…' : ''}", which description best matches "${concepts[0].term}"?`,
      options: [
        concepts[0].definition.slice(0, 160),
        'An unverified headline rumor without supporting source documentation.',
        'A purely random correlation that eliminates the need for evidence.',
        'A marketing slogan unrelated to academic methodology.',
      ],
      correctIndex: 0,
      explanation: `Extracted from ${mat.title} (${venue}): ${concepts[0].definition.slice(0, 200)}`,
      topicTag: `Auto · ${concepts[0].term}`,
      difficulty: 'foundational',
      marks: 5,
    });
  }

  const writtenQuestions: CloneWrittenQuestion[] = [
    {
      id: `${id}_w1`,
      prompt: `[Auto · Paper] Critically assess "${mat.title}" (${authors}, ${mat.year || 'n.d.'}) within ${dest.disciplineName}. Identify its core concept (${primaryTerm}), state one methodological limitation, and propose an independent check or counter-evidence test.`,
      marks: 15,
      suggestedMinutes: 12,
      rubricPoints: [
        `Accurately summarizes the paper's focus (${primaryTerm}) and cites ${venue}.`,
        'Identifies at least one realistic limitation or scope boundary.',
        'Proposes independent primary or peer-reviewed corroboration.',
        'Distinguishes documented findings from inference.',
      ],
      modelAnswerOutline: `Reference ${authors} (${mat.year || 'n.d.'}), summarize its primary claim regarding ${primaryTerm}, evaluate evidence depth (${mat.abstractText ? 'abstract reviewed' : 'citation/title only'}), and note what independent dataset or replication study would strengthen or overturn the claim.`,
    },
  ];

  const primaryLevel: StudyLevelKey =
    dest.targetLevels[0] === 'honours' ||
    dest.targetLevels[0] === 'masters' ||
    dest.targetLevels[0] === 'doctoral'
      ? dest.targetLevels[0]
      : 'undergraduate';

  return {
    id,
    fingerprint: fp,
    targetTool: dest.tool,
    targetDepartmentId: dest.departmentId,
    targetDisciplineName: dest.disciplineName,
    targetLevels: dest.targetLevels,
    sourceKind: 'paper',
    sourceLabel: `Auto · Paper (${mat.provider || venue})`,
    sourceTitle: mat.title,
    sourceUrl: mat.url,
    sourceDate: mat.year,
    createdAt: new Date().toISOString(),
    readingAnalysis: dest.readingAnalysis,
    module: {
      id: `${id}_mod`,
      code: `AUTO-${hashKey(mat.title).slice(1, 5).toUpperCase()}`,
      title: mat.title.slice(0, 72) + (mat.title.length > 72 ? '…' : ''),
      credits: primaryLevel === 'doctoral' ? 15 : 8,
      studyHours: primaryLevel === 'doctoral' ? 25 : 14,
      description: `Autonomously generated study module from ${authors} (${mat.year || 'n.d.'}), ${venue}.`,
      learningOutcomes: [
        `Explain the main focus (${primaryTerm}) of this ${mat.level || 'academic'} source.`,
        'Identify corroborating sources, limitations, and potential counter-evidence.',
      ],
      lessons,
    },
    mcqQuestions,
    writtenQuestions,
  };
}

/**
 * Synthesizes educational material from an active case SourceDoc after reading full text.
 */
export function synthesizeFromCaseDoc(doc: SourceDoc): SynthesizedCurriculumItem | null {
  if (isExcludedHandoverFile(doc.title, doc.url)) return null;
  const text = String(doc.text || '').trim();
  if (text.length < 120) return null;
  const dest = readAndAnalyzeSubjectContent({
    title: doc.title,
    text,
    venueOrMeta: `${doc.category || ''} ${doc.provider || doc.root || ''}`,
    sourceKind: 'case_doc',
  });
  const fp = `casedoc:${hashKey(doc.url || doc.id || doc.title)}`;
  const id = `auto_doc_${hashKey(doc.id || doc.title)}`;
  const sentences = extractKeySentences(text, 3);
  const terms = dest.readingAnalysis.detectedThemes;
  const primaryTerm = terms[0] || doc.category || 'Source Analysis';

  return {
    id,
    fingerprint: fp,
    targetTool: dest.tool,
    targetDepartmentId: dest.departmentId,
    targetDisciplineName: dest.disciplineName,
    targetLevels: dest.targetLevels,
    sourceKind: 'case_doc',
    sourceLabel: `Auto · Case Doc (${doc.provider || doc.category})`,
    sourceTitle: doc.title,
    sourceUrl: doc.url,
    sourceDate: doc.date,
    createdAt: new Date().toISOString(),
    readingAnalysis: dest.readingAnalysis,
    module: {
      id: `${id}_mod`,
      code: `DOC-${hashKey(doc.title).slice(1, 5).toUpperCase()}`,
      title: `Case Study: ${doc.title.slice(0, 62)}${doc.title.length > 62 ? '…' : ''}`,
      credits: 6,
      studyHours: 8,
      description: `Autonomously extracted from workspace source document (${doc.category} · ${doc.provider || doc.root || 'Source'}).`,
      learningOutcomes: [
        `Extract verbatim, checkable claims related to ${primaryTerm}.`,
        'Assess source reliability, depth, and missing counter-evidence.',
      ],
      lessons: [
        {
          id: `${id}_l1`,
          title: doc.title.slice(0, 72),
          durationMinutes: 15,
          objective: `Analyse this ${doc.category} document for checkable facts and source limits.`,
          keyPoints:
            sentences.length > 0
              ? sentences
              : [`Source text length: ${text.length} chars. Terms: ${terms.join(', ')}.`],
          summary: `Verify every claim against the original document (${doc.url || doc.provider || 'local record'}).`,
          readingRef: `${doc.title}${doc.date ? ` (${doc.date})` : ''} · ${doc.url || doc.provider || ''}`,
        },
      ],
    },
    mcqQuestions: [
      {
        id: `${id}_mcq1`,
        question: `When using the workspace document "${doc.title.slice(0, 65)}${doc.title.length > 65 ? '…' : ''}" (${doc.category}) in an analysis, what is required?`,
        options: [
          'Check verbatim quotes, record the publication identity, and seek independent counter-evidence.',
          'Assume the document is infallible because it is stored in the workspace.',
          'Treat co-appearance of two names in the text as proof of coordination.',
          'Skip noting the source date or publisher.',
        ],
        correctIndex: 0,
        explanation: `Grounded in ${doc.title}. Every workspace source requires provenance checking and counter-evidence review.`,
        topicTag: `Case Doc · ${primaryTerm}`,
        difficulty: 'applied',
        marks: 5,
      },
    ],
    writtenQuestions: [
      {
        id: `${id}_w1`,
        prompt: `[Auto · Case Doc] Evaluate "${doc.title}" (${doc.provider || doc.category}). Summarize one verifiable claim involving "${primaryTerm}", identify what additional independent record is needed, and list one alternative explanation.`,
        marks: 10,
        suggestedMinutes: 8,
        rubricPoints: [
          'Cites the document title and category accurately.',
          'Separates documented facts from inference.',
          'Identifies a specific independent corroborating record needed.',
        ],
        modelAnswerOutline: `Quote/reference ${doc.title}, identify ${primaryTerm}, note source depth (${doc.ret || 'unknown'}), and specify what independent primary filing confirms or disproves the claim.`,
      },
    ],
  };
}

/**
 * Synthesizes educational material from an ADRE Studio PDF / uploaded script after reading full text.
 */
export function synthesizeFromAdrePdf(doc: AdreStudioDocument): SynthesizedCurriculumItem | null {
  if (isExcludedHandoverFile(doc.name, undefined)) return null;
  const text = String(doc.extractedText || '').trim();
  if (text.length < 100) return null;
  const dest = readAndAnalyzeSubjectContent({
    title: doc.name,
    text,
    venueOrMeta: doc.format || 'Document',
    sourceKind: 'adre_pdf',
  });
  const fp = `adrepdf:${hashKey(doc.id || doc.name)}`;
  const id = `auto_pdf_${hashKey(doc.id || doc.name)}`;
  const sentences = extractKeySentences(text, 3);
  const terms = dest.readingAnalysis.detectedThemes;

  return {
    id,
    fingerprint: fp,
    targetTool: dest.tool,
    targetDepartmentId: dest.departmentId,
    targetDisciplineName: dest.disciplineName,
    targetLevels: dest.targetLevels,
    sourceKind: 'adre_pdf',
    sourceLabel: `Auto · Uploaded PDF/Script (${doc.format || 'Document'})`,
    sourceTitle: doc.name,
    sourceDate: doc.ingestedAt?.slice(0, 10),
    createdAt: new Date().toISOString(),
    readingAnalysis: dest.readingAnalysis,
    module: {
      id: `${id}_mod`,
      code: `PDF-${hashKey(doc.name).slice(1, 5).toUpperCase()}`,
      title: `Uploaded Material: ${doc.name.slice(0, 56)}${doc.name.length > 56 ? '…' : ''}`,
      credits: 6,
      studyHours: 10,
      description: `Autonomously synthesized from your uploaded ADRE Studio file "${doc.name}" (${doc.pageCount || 1} page(s)).`,
      learningOutcomes: [
        `Interpret the key concepts (${terms.join(', ') || 'core ideas'}) from "${doc.name}".`,
        'Apply source-grounded critique and check against independent literature.',
      ],
      lessons: [
        {
          id: `${id}_l1`,
          title: `Extracted Study Notes: ${doc.name.slice(0, 56)}`,
          durationMinutes: 20,
          objective: `Digest the main educational concepts from your uploaded PDF/script.`,
          keyPoints:
            sentences.length > 0
              ? sentences
              : [`Extracted ${text.length} characters across ${doc.pageCount || 1} page(s).`],
          summary: `Built offline from your uploaded file "${doc.name}".`,
          readingRef: `ADRE Studio Upload: ${doc.name}`,
        },
      ],
    },
    mcqQuestions: [
      {
        id: `${id}_mcq1`,
        question: `Which study practice applies best when learning from your uploaded document "${doc.name.slice(0, 60)}"?`,
        options: [
          `Identify the core terms (${terms.join(', ') || 'key concepts'}), verify claims with external sources, and test understanding via recall.`,
          'Memorize isolated lines without checking context or attribution.',
          'Discard the original file reference after copying notes.',
          'Treat every narrative claim as statistically proven fact.',
        ],
        correctIndex: 0,
        explanation: `Source-grounded study connects your uploaded PDF "${doc.name}" with verification and active recall.`,
        topicTag: `Uploaded PDF · ${terms[0] || 'Study'}`,
        difficulty: 'foundational',
        marks: 5,
      },
    ],
    writtenQuestions: [
      {
        id: `${id}_w1`,
        prompt: `[Auto · Uploaded PDF] Summarize the central educational argument of "${doc.name}" and explain how its key concept (${terms[0] || 'main theme'}) applies in practice.`,
        marks: 10,
        suggestedMinutes: 8,
        rubricPoints: [
          'Summarizes the uploaded file accurately.',
          'Connects key concepts to a real-world example.',
          'Notes one question or gap requiring further reading.',
        ],
        modelAnswerOutline: `Outline the core message of "${doc.name}", define ${terms[0] || 'the main concept'}, and link it to practical application and follow-up verification.`,
      },
    ],
  };
}

/**
 * Re-reads an existing stored item's full lesson content and re-allocates it
 * using the latest v2 content-reading classifier.
 */
function reclassifyItemInPlace(item: SynthesizedCurriculumItem): SynthesizedCurriculumItem {
  if (item.sourceKind === 'sent_file' || item.readingAnalysis?.manuallyAssigned) {
    return item;
  }
  const reconstructedText = [
    item.module.description || '',
    ...(item.module.learningOutcomes || []),
    ...item.module.lessons.flatMap((l) => [l.title, l.objective, l.summary, ...l.keyPoints]),
  ]
    .filter(Boolean)
    .join('\n');

  const res = readAndAnalyzeSubjectContent({
    title: item.sourceTitle || item.module.title,
    text: reconstructedText,
    sourceKind: item.sourceKind,
  });

  return {
    ...item,
    targetTool: res.tool,
    targetDepartmentId: res.departmentId,
    targetDisciplineName: res.disciplineName,
    targetLevels: res.targetLevels,
    readingAnalysis: res.readingAnalysis,
  };
}

export function loadAutonomousCurriculum(): AutonomousCurriculumState {
  const empty: AutonomousCurriculumState = {
    version: 1,
    classifierVersion: CLASSIFIER_VERSION,
    lastScanAt: null,
    seededSentFiles: false,
    items: [],
    flaggedItemIds: [],
    stats: {
      papersProcessed: 0,
      sentFilesSeeded: 0,
      caseDocsProcessed: 0,
      adrePdfsProcessed: 0,
    },
  };
  try {
    const raw = localStorage.getItem(AUTONOMOUS_CURRICULUM_STORAGE_KEY);
    if (!raw) {
      const seeds = buildSentFilesSeedItems();
      const seeded: AutonomousCurriculumState = {
        ...empty,
        seededSentFiles: true,
        lastScanAt: new Date().toISOString(),
        items: seeds,
        stats: { ...empty.stats, sentFilesSeeded: seeds.length },
      };
      saveAutonomousCurriculum(seeded, false);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<AutonomousCurriculumState>;
    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const filteredItems = rawItems.filter(
      (it) => !isExcludedHandoverFile(it?.sourceTitle || it?.sourceLabel, it?.sourceUrl)
    );
    const purgedCount = rawItems.length - filteredItems.length;

    const needsReclassify = (parsed.classifierVersion || 1) < CLASSIFIER_VERSION;
    const upgradedItems = needsReclassify
      ? filteredItems.map((it) => reclassifyItemInPlace(it))
      : filteredItems;

    const state: AutonomousCurriculumState = {
      version: 1,
      classifierVersion: CLASSIFIER_VERSION,
      lastScanAt: parsed.lastScanAt || null,
      seededSentFiles: Boolean(parsed.seededSentFiles),
      items: upgradedItems,
      flaggedItemIds: Array.isArray(parsed.flaggedItemIds) ? parsed.flaggedItemIds : [],
      stats: {
        papersProcessed: parsed.stats?.papersProcessed || 0,
        sentFilesSeeded: parsed.stats?.sentFilesSeeded || 0,
        caseDocsProcessed: parsed.stats?.caseDocsProcessed || 0,
        adrePdfsProcessed: parsed.stats?.adrePdfsProcessed || 0,
      },
    };
    if (purgedCount > 0 || needsReclassify) {
      saveAutonomousCurriculum(state, false);
    }
    if (!state.seededSentFiles) {
      const seeds = buildSentFilesSeedItems();
      const fps = new Set(state.items.map((x) => x.fingerprint));
      for (const s of seeds) {
        if (!fps.has(s.fingerprint)) state.items.unshift(s);
      }
      state.seededSentFiles = true;
      state.stats.sentFilesSeeded = seeds.length;
      saveAutonomousCurriculum(state, false);
    }
    return state;
  } catch {
    return empty;
  }
}

export function saveAutonomousCurriculum(state: AutonomousCurriculumState, dispatch = true): void {
  try {
    localStorage.setItem(AUTONOMOUS_CURRICULUM_STORAGE_KEY, JSON.stringify(state));
    if (dispatch && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('scav-curriculum-updated', { detail: state }));
    }
  } catch {
    // ignore quota errors
  }
}

export function flagCurriculumItem(itemId: string): AutonomousCurriculumState {
  const cur = loadAutonomousCurriculum();
  if (!cur.flaggedItemIds.includes(itemId)) {
    cur.flaggedItemIds.push(itemId);
    saveAutonomousCurriculum(cur, true);
  }
  return cur;
}

export function unflagAllCurriculumItems(): AutonomousCurriculumState {
  const cur = loadAutonomousCurriculum();
  cur.flaggedItemIds = [];
  saveAutonomousCurriculum(cur, true);
  return cur;
}

/**
 * Allows the user to manually re-allocate a synthesized item to any chosen field of study.
 */
export function reallocateCurriculumItem(
  itemId: string,
  destination: {
    tool: EducationalToolKey;
    departmentId?: string;
    disciplineName: string;
  }
): AutonomousCurriculumState {
  const cur = loadAutonomousCurriculum();
  const idx = cur.items.findIndex((it) => it.id === itemId);
  if (idx >= 0) {
    const existing = cur.items[idx];
    cur.items[idx] = {
      ...existing,
      targetTool: destination.tool,
      targetDepartmentId: destination.departmentId,
      targetDisciplineName: destination.disciplineName,
      readingAnalysis: {
        ...(existing.readingAnalysis || {
          classifierVersion: CLASSIFIER_VERSION,
          wordsRead: 0,
          confidencePct: 100,
          matchedTerms: [],
          detectedThemes: [],
          readingExcerpt: '',
          allocationReason: '',
          needsReview: false,
          readAt: new Date().toISOString(),
        }),
        confidencePct: 100,
        needsReview: false,
        manuallyAssigned: true,
        allocationReason: `Manually assigned to ${destination.disciplineName}.`,
      },
    };
    saveAutonomousCurriculum(cur, true);
  }
  return cur;
}

/**
 * Forces a fresh content re-read & re-allocation of all non-manual items in storage.
 */
export function reclassifyAllStoredItems(): AutonomousCurriculumState {
  const cur = loadAutonomousCurriculum();
  cur.items = cur.items.map((it) => reclassifyItemInPlace(it));
  cur.classifierVersion = CLASSIFIER_VERSION;
  cur.lastScanAt = new Date().toISOString();
  saveAutonomousCurriculum(cur, true);
  return cur;
}

/**
 * Autonomously reads and ingests any combination of scholarly papers, case docs, ADRE PDFs,
 * and sent-file educational materials without duplicates.
 */
export function runAutonomousCurriculumSync(input: {
  papers?: UniversityMaterial[];
  caseDocs?: SourceDoc[];
  adreDocs?: AdreStudioDocument[];
  includeSentFiles?: boolean;
}): { addedCount: number; state: AutonomousCurriculumState } {
  const cur = loadAutonomousCurriculum();
  const seen = new Set(cur.items.map((x) => x.fingerprint));
  let addedCount = 0;

  if (input.includeSentFiles !== false && !cur.seededSentFiles) {
    for (const s of buildSentFilesSeedItems()) {
      if (!seen.has(s.fingerprint)) {
        cur.items.unshift(s);
        seen.add(s.fingerprint);
        addedCount++;
      }
    }
    cur.seededSentFiles = true;
  }

  for (const paper of input.papers || []) {
    if (!paper?.title) continue;
    const item = synthesizeFromUniversityPaper(paper);
    if (item && !seen.has(item.fingerprint)) {
      cur.items.unshift(item);
      seen.add(item.fingerprint);
      cur.stats.papersProcessed++;
      addedCount++;
    }
  }

  for (const doc of input.caseDocs || []) {
    if (!doc?.title) continue;
    const item = synthesizeFromCaseDoc(doc);
    if (item && !seen.has(item.fingerprint)) {
      cur.items.unshift(item);
      seen.add(item.fingerprint);
      cur.stats.caseDocsProcessed++;
      addedCount++;
    }
  }

  for (const ad of input.adreDocs || []) {
    if (!ad?.name) continue;
    const item = synthesizeFromAdrePdf(ad);
    if (item && !seen.has(item.fingerprint)) {
      cur.items.unshift(item);
      seen.add(item.fingerprint);
      cur.stats.adrePdfsProcessed++;
      addedCount++;
    }
  }

  // Keep storage bounded & crisp (latest 150 synthesized items)
  cur.items = cur.items.slice(0, 150);
  cur.classifierVersion = CLASSIFIER_VERSION;
  cur.lastScanAt = new Date().toISOString();
  if (addedCount > 0 || input.papers?.length || input.caseDocs?.length || input.adreDocs?.length) {
    saveAutonomousCurriculum(cur, addedCount > 0);
  }
  return { addedCount, state: cur };
}

/**
 * Returns all unflagged synthesized items matching a specific track
 * (department, school subject, or Investigation Academy level).
 */
export function getSynthesizedItemsForTrack(params: {
  tool: EducationalToolKey;
  level: StudyLevelKey;
  departmentId?: string;
  disciplineName: string;
}): SynthesizedCurriculumItem[] {
  const state = loadAutonomousCurriculum();
  const flagged = new Set(state.flaggedItemIds);
  const discNorm = normText(params.disciplineName);

  const matchesLevel = (targets: StudyLevelKey[]) => {
    if (targets.length === 0) return true;
    if (targets.includes(params.level)) return true;
    if (isSadcGradeKey(params.level) && targets.includes(GRADE_TO_PHASE[params.level])) {
      return true;
    }
    return false;
  };

  return state.items.filter((item) => {
    if (flagged.has(item.id)) return false;

    if (params.departmentId && item.targetDepartmentId === params.departmentId) {
      return (
        matchesLevel(item.targetLevels) ||
        (!params.level.startsWith('grade_') && item.sourceKind === 'paper')
      );
    }

    if (
      params.tool === 'scav_investigation_academy' &&
      item.targetTool === 'scav_investigation_academy'
    ) {
      return matchesLevel(item.targetLevels);
    }

    if (normText(item.targetDisciplineName) === discNorm) {
      return matchesLevel(item.targetLevels);
    }

    return false;
  });
}

/**
 * Directly scans an uploaded or pasted document, reads its full text, discerns
 * its true field of study without shortcuts, builds a 2-lesson course module +
 * 3 MCQ test questions + 1 written exam rubric question, and saves it straight
 * into the matched field/department/subject. Handover files are strictly excluded.
 */
export function scanAndAllocateUploadedDocument(input: {
  fileName: string;
  text: string;
  format?: string;
  pageCount?: number;
}): {
  excludedReason?: string;
  item: SynthesizedCurriculumItem | null;
  state: AutonomousCurriculumState;
} {
  const cur = loadAutonomousCurriculum();
  if (isExcludedHandoverFile(input.fileName, undefined)) {
    return {
      excludedReason: 'Handover files are excluded by workspace policy.',
      item: null,
      state: cur,
    };
  }
  const cleanText = String(input.text || '').trim();
  if (cleanText.length < 40) {
    return {
      excludedReason: 'Not enough readable text found in this file (minimum 40 characters).',
      item: null,
      state: cur,
    };
  }

  const dest = readAndAnalyzeSubjectContent({
    title: input.fileName,
    text: cleanText,
    venueOrMeta: `${input.format || 'Document'}`,
    sourceKind: 'adre_pdf',
  });

  const fp = `scan:${hashKey(input.fileName + ':' + cleanText.slice(0, 400))}`;
  const existing = cur.items.find((x) => x.fingerprint === fp);
  if (existing) {
    return { item: existing, state: cur };
  }

  const id = `auto_scan_${hashKey(fp)}`;
  const sentences = extractKeySentences(cleanText, 4);
  const terms = dest.readingAnalysis.detectedThemes;
  const primaryTerm = terms[0] || dest.disciplineName;
  const secondaryTerm = terms[1] || dest.readingAnalysis.matchedTerms[0] || 'Evidence';
  const formatLabel = input.format || 'TXT';
  const pagesLabel = input.pageCount && input.pageCount > 1 ? ` · ${input.pageCount} pages` : '';

  const item: SynthesizedCurriculumItem = {
    id,
    fingerprint: fp,
    targetTool: dest.tool,
    targetDepartmentId: dest.departmentId,
    targetDisciplineName: dest.disciplineName,
    targetLevels: dest.targetLevels,
    sourceKind: 'adre_pdf',
    sourceLabel: `Scanned Doc · ${formatLabel} (${dest.readingAnalysis.confidencePct}% match)`,
    sourceTitle: input.fileName,
    sourceDate: new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
    readingAnalysis: dest.readingAnalysis,
    module: {
      id: `${id}_mod`,
      code: `SCAN-${hashKey(input.fileName).slice(1, 5).toUpperCase()}`,
      title: `Scanned: ${input.fileName.slice(0, 60)}${input.fileName.length > 60 ? '…' : ''}`,
      credits: 8,
      studyHours: 10,
      description: `Scanned and allocated automatically after reading ${dest.readingAnalysis.wordsRead.toLocaleString()} words${pagesLabel}. ${dest.readingAnalysis.allocationReason}`,
      learningOutcomes: [
        `Explain the core focus (${primaryTerm}) identified inside "${input.fileName}".`,
        `Connect key evidence terms (${dest.readingAnalysis.matchedTerms.slice(0, 4).join(', ') || secondaryTerm}) to ${dest.disciplineName}.`,
        'Distinguish documented statements from inference and identify independent checks.',
      ],
      lessons: [
        {
          id: `${id}_l1`,
          title: `1. Core Content Brief (${dest.readingAnalysis.wordsRead.toLocaleString()} words read)`,
          durationMinutes: 18,
          objective: `Understand the central facts and structure read from "${input.fileName}".`,
          keyPoints:
            sentences.length > 0
              ? sentences
              : [`Core themes detected: ${terms.join(', ') || dest.disciplineName}.`],
          summary: dest.readingAnalysis.readingExcerpt || `Extracted directly from "${input.fileName}".`,
          readingRef: `Scanned Document: ${input.fileName} (${formatLabel}${pagesLabel})`,
        },
        {
          id: `${id}_l2`,
          title: `2. Critical Appraisal & ${dest.disciplineName} Application`,
          durationMinutes: 15,
          objective: `Test how "${input.fileName}" fits inside ${dest.disciplineName} standards.`,
          keyPoints: [
            `Detected themes: ${terms.join(', ') || primaryTerm}.`,
            `Allocation confidence: ${dest.readingAnalysis.confidencePct}%${dest.readingAnalysis.runnerUpName ? ` (runner-up: ${dest.readingAnalysis.runnerUpName})` : ''}.`,
            'Always corroborate single-document claims against independent primary or peer-reviewed sources.',
          ],
          summary: `Verify every claim against the original document before citing it in exams or reports.`,
          readingRef: `Allocation Basis: ${dest.readingAnalysis.allocationReason}`,
        },
      ],
    },
    mcqQuestions: [
      {
        id: `${id}_mcq1`,
        question: `After reading "${input.fileName.slice(0, 62)}", which field of study best matches its primary content?`,
        options: [
          dest.disciplineName,
          dest.readingAnalysis.runnerUpName && dest.readingAnalysis.runnerUpName !== dest.disciplineName
            ? `Unrelated entertainment trivia (not ${dest.disciplineName})`
            : 'Unrelated celebrity gossip',
          'Random unverified rumour log',
          'No subject area can ever be read from text',
        ],
        correctIndex: 0,
        explanation: dest.readingAnalysis.allocationReason,
        topicTag: `Scanned · ${primaryTerm}`,
        difficulty: 'foundational',
        marks: 5,
      },
      {
        id: `${id}_mcq2`,
        question: `Which scholarly practice applies when turning "${input.fileName.slice(0, 58)}" into exam or research evidence?`,
        options: [
          `Trace key terms (${dest.readingAnalysis.matchedTerms.slice(0, 3).join(', ') || primaryTerm}), preserve exact attribution, and check independent counter-evidence.`,
          'Strip the filename and treat every sentence as infallible.',
          'Assume two names appearing in the same file proves coordination.',
          'Duplicate the text under new titles to fake corroboration.',
        ],
        correctIndex: 0,
        explanation: `Source integrity requires attribution, exact wording checks, and independent corroboration.`,
        topicTag: `Scanned · Evidence Check`,
        difficulty: 'applied',
        marks: 5,
      },
      {
        id: `${id}_mcq3`,
        question: `Which concept group was directly extracted by scanning "${input.fileName.slice(0, 56)}"?`,
        options: [
          terms.slice(0, 3).join(', ') || primaryTerm,
          'Unrelated recipes and weather folklore',
          'Encrypted blank noise',
          'None — the scanner skipped reading the file body',
        ],
        correctIndex: 0,
        explanation: `Content scan read ${dest.readingAnalysis.wordsRead.toLocaleString()} words and extracted: ${terms.join(', ') || primaryTerm}.`,
        topicTag: `Scanned · Themes`,
        difficulty: 'applied',
        marks: 5,
      },
    ],
    writtenQuestions: [
      {
        id: `${id}_w1`,
        prompt: `[Scanned Doc] Critically evaluate "${input.fileName}" within ${dest.disciplineName}. Summarize one core claim involving "${primaryTerm}", explain how it relates to "${secondaryTerm}", and state what independent source would verify or challenge it.`,
        marks: 15,
        suggestedMinutes: 10,
        rubricPoints: [
          `Accurately grounds the answer in "${input.fileName}".`,
          `Connects "${primaryTerm}" cleanly to ${dest.disciplineName} concepts.`,
          'Identifies a specific independent corroborating record or counter-test.',
        ],
        modelAnswerOutline: `Summarize the excerpt read from "${input.fileName}", tie ${primaryTerm} and ${secondaryTerm} to ${dest.disciplineName}, and specify what external primary or peer-reviewed check verifies the argument.`,
      },
    ],
  };

  cur.items.unshift(item);
  cur.items = cur.items.slice(0, 150);
  cur.stats.adrePdfsProcessed++;
  cur.lastScanAt = new Date().toISOString();
  saveAutonomousCurriculum(cur, true);
  return { item, state: cur };
}

export interface CurriculumCoverageStats {
  totalSynthesized: number;
  byDepartmentId: Record<string, number>;
  byDisciplineNorm: Record<string, number>;
  recentItems: SynthesizedCurriculumItem[];
  needsReviewCount: number;
}

export function getCurriculumCoverageStats(): CurriculumCoverageStats {
  const cur = loadAutonomousCurriculum();
  const flagged = new Set(cur.flaggedItemIds);
  const byDepartmentId: Record<string, number> = {};
  const byDisciplineNorm: Record<string, number> = {};
  let needsReviewCount = 0;

  const active = cur.items.filter((i) => !flagged.has(i.id));
  for (const item of active) {
    if (item.targetDepartmentId) {
      byDepartmentId[item.targetDepartmentId] = (byDepartmentId[item.targetDepartmentId] || 0) + 1;
    }
    const key = normText(item.targetDisciplineName);
    byDisciplineNorm[key] = (byDisciplineNorm[key] || 0) + 1;
    if (item.readingAnalysis?.needsReview) needsReviewCount++;
  }

  return {
    totalSynthesized: active.length,
    byDepartmentId,
    byDisciplineNorm,
    recentItems: active.slice(0, 12),
    needsReviewCount,
  };
}


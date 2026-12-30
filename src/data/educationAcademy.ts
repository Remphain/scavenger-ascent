import type { AcademicLevel } from '../lib/api.ts';
import type { DepartmentDiscipline, FacultyCategory } from './universityFaculties.ts';
import { getMergedGlobalFaculties } from './universityFaculties.ts';
import { getSynthesizedItemsForTrack } from '../lib/autonomousCurriculumEngine.ts';
import {
  GRADE_TO_PHASE,
  getAnnualSubjectHours,
  getGradeNumber,
  getSadcCountry,
  getSadcEducationStandard,
  isSadcGradeKey,
  loadSelectedSadcCountryCode,
  type SadcGradeKey,
  type SadcSubjectCategory,
  type SchoolPhaseKey,
} from './sadcSchoolCurricula.ts';
import { buildTermWeeklyLessons } from './schoolLessonPlans.ts';

export type StudyLevelKey =
  | 'grade_r'
  | 'grade_1'
  | 'grade_2'
  | 'grade_3'
  | 'grade_4'
  | 'grade_5'
  | 'grade_6'
  | 'grade_7'
  | 'grade_8'
  | 'grade_9'
  | 'grade_10'
  | 'grade_11'
  | 'grade_12'
  | 'grade_1_3'
  | 'grade_4_6'
  | 'grade_7_9'
  | 'grade_10_12'
  | 'undergraduate'
  | 'honours'
  | 'masters'
  | 'doctoral'
  | 'continuing';

export type EducationalToolKey =
  | 'university_faculties'
  | 'andre_tutor'
  | 'scav_investigation_academy';

export interface StudyLevelMeta {
  key: StudyLevelKey;
  label: string;
  shortLabel: string;
  group: 'school' | 'higher_ed' | 'lifelong';
  typicalAgeOrStage: string;
  creditEquivalent: string;
  examDurationMinutes: number;
  passMarkPct: number;
  distinctionMarkPct: number;
  assessmentRatio: string;
  overview: string;
  adreLevelLabel: string;
}

export interface CloneLessonQuickCheck {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CloneLesson {
  id: string;
  title: string;
  durationMinutes: number;
  objective: string;
  keyPoints: string[];
  summary: string;
  readingRef?: string;
  weekNumber?: number;
  classLabel?: string;
  periodsSummary?: string;
  workedExample?: string;
  classActivity?: string;
  homeworkTask?: string;
  countryRequirement?: string;
  countryCode?: string;
  interactiveSteps?: string[];
  quickCheck?: CloneLessonQuickCheck;
}

export interface CloneCourseModule {
  id: string;
  code: string;
  title: string;
  credits: number;
  studyHours: number;
  description: string;
  learningOutcomes: string[];
  lessons: CloneLesson[];
  autoItemId?: string;
  sourceKind?: 'paper' | 'sent_file' | 'case_doc' | 'adre_pdf';
  sourceLabel?: string;
  sourceUrl?: string;
  readingAnalysis?: {
    wordsRead: number;
    confidencePct: number;
    matchedTerms: string[];
    detectedThemes: string[];
    readingExcerpt: string;
    allocationReason: string;
    runnerUpName?: string;
    runnerUpConfidencePct?: number;
    needsReview: boolean;
    manuallyAssigned?: boolean;
  };
}

export interface CloneMcqQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicTag: string;
  difficulty: 'foundational' | 'applied' | 'advanced';
  marks: number;
  autoItemId?: string;
  sourceKind?: 'paper' | 'sent_file' | 'case_doc' | 'adre_pdf';
  sourceLabel?: string;
  sourceUrl?: string;
}

export interface CloneWrittenQuestion {
  id: string;
  prompt: string;
  marks: number;
  suggestedMinutes: number;
  rubricPoints: string[];
  modelAnswerOutline: string;
  autoItemId?: string;
  sourceKind?: 'paper' | 'sent_file' | 'case_doc' | 'adre_pdf';
  sourceLabel?: string;
  sourceUrl?: string;
}

export interface CloneTest {
  id: string;
  title: string;
  durationMinutes: number;
  passMarkPct: number;
  instructions: string;
  questions: CloneMcqQuestion[];
}

export interface CloneExamination {
  id: string;
  code: string;
  title: string;
  durationMinutes: number;
  totalMarks: number;
  passMarkPct: number;
  distinctionMarkPct: number;
  instructions: string;
  sectionAWeightPct: number;
  sectionBWeightPct: number;
  sectionA: CloneMcqQuestion[];
  sectionB: CloneWrittenQuestion[];
}

export interface ProfessionRequirementItem {
  id: string;
  category: 'entry' | 'academic' | 'practical' | 'licensing' | 'ethics';
  title: string;
  detail: string;
  mandatory: boolean;
}

export interface ProfessionRequirements {
  targetTitle: string;
  summary: string;
  disclaimer: string;
  entryPrerequisites: string[];
  requiredSubjectsOrFoundations: string[];
  typicalDuration: string;
  notionalHours: number;
  practicalRequirement: string;
  examAndModerationFormat: string;
  regulatoryBodiesExamples: string[];
  careerPathways: string[];
  checklist: ProfessionRequirementItem[];
}

export interface AcademyCloneTrack {
  id: string;
  toolOrigin: EducationalToolKey;
  level: StudyLevelKey;
  disciplineId: string;
  disciplineName: string;
  facultyName: string;
  badge?: string;
  programTitle: string;
  subtitle: string;
  cloneNotice: string;
  totalCredits: number;
  totalStudyHours: number;
  modules: CloneCourseModule[];
  tests: CloneTest[];
  examination: CloneExamination;
  professionRequirements: ProfessionRequirements;
  regionalCountryCode?: string;
  regionalFrameworkLabel?: string;
  regionalGradingScale?: string;
  annualHoursTarget?: number;
  weeklyHoursTarget?: number;
  weeksPerYear?: number;
}

export interface AcademyTestAttempt {
  id: string;
  trackId: string;
  testId: string;
  testTitle: string;
  level: StudyLevelKey;
  disciplineName: string;
  scorePct: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  takenAt: string;
}

export interface AcademyExamAttempt {
  id: string;
  trackId: string;
  examId: string;
  examTitle: string;
  level: StudyLevelKey;
  disciplineName: string;
  sectionAPct: number;
  sectionBPct: number;
  finalPct: number;
  gradeBand: 'Distinction' | 'Merit' | 'Pass' | 'Needs Review';
  passed: boolean;
  timeUsedSeconds: number;
  takenAt: string;
}

export interface AcademyProgressState {
  completedLessons: Record<string, string[]>; // trackId -> lessonId[]
  checkedRequirements: Record<string, string[]>; // trackId -> reqId[]
  testAttempts: AcademyTestAttempt[];
  examAttempts: AcademyExamAttempt[];
}

export const ACADEMY_PROGRESS_STORAGE_KEY = 'scav_academy_clone_progress_v1';

export const PRACTICE_CLONE_DISCLAIMER =
  'Mimic / Practice Clone: These courses, tests, timed examinations, and profession requirement checklists are simulated educational tools for practice and readiness planning. They do not confer accredited degrees, official grades, or professional licences.';

export const STUDY_LEVELS: StudyLevelMeta[] = [
  {
    key: 'grade_1_3',
    label: 'Grades 1–3 · Foundation Phase',
    shortLabel: 'Gr 1–3',
    group: 'school',
    typicalAgeOrStage: 'Ages ~6–9 · Early School',
    creditEquivalent: 'Foundation Outcomes',
    examDurationMinutes: 20,
    passMarkPct: 50,
    distinctionMarkPct: 80,
    assessmentRatio: '80% Continuous Observation & Tasks · 20% Short Check',
    overview: 'Core reading, number sense, everyday science awareness, and safe study habits.',
    adreLevelLabel: 'Grade 1-3',
  },
  {
    key: 'grade_4_6',
    label: 'Grades 4–6 · Intermediate Phase',
    shortLabel: 'Gr 4–6',
    group: 'school',
    typicalAgeOrStage: 'Ages ~9–12 · Primary School',
    creditEquivalent: 'Intermediate Outcomes',
    examDurationMinutes: 30,
    passMarkPct: 50,
    distinctionMarkPct: 80,
    assessmentRatio: '65% School-Based Assessment · 35% Term Test',
    overview: 'Structured comprehension, fractions & decimals, scientific method basics, and project writing.',
    adreLevelLabel: 'Grade 4-6',
  },
  {
    key: 'grade_7_9',
    label: 'Grades 7–9 · Senior Phase',
    shortLabel: 'Gr 7–9',
    group: 'school',
    typicalAgeOrStage: 'Ages ~12–15 · Lower Secondary',
    creditEquivalent: 'Senior Phase Outcomes',
    examDurationMinutes: 40,
    passMarkPct: 50,
    distinctionMarkPct: 80,
    assessmentRatio: '40% Coursework & Practicals · 60% Controlled Exam',
    overview: 'Algebra foundations, structured arguments, source comparison, and career subject exploration.',
    adreLevelLabel: 'Grade 7-9',
  },
  {
    key: 'grade_10_12',
    label: 'Grades 10–12 · FET Phase',
    shortLabel: 'Gr 10–12',
    group: 'school',
    typicalAgeOrStage: 'Ages ~15–18 · Upper Secondary',
    creditEquivalent: 'Senior Certificate Benchmark',
    examDurationMinutes: 50,
    passMarkPct: 50,
    distinctionMarkPct: 80,
    assessmentRatio: '25% Continuous Assessment · 75% Final Mock Exam',
    overview: 'Functions, quadratics, financial maths, scientific reasoning, and tertiary admission readiness.',
    adreLevelLabel: 'Grade 10-12',
  },
  {
    key: 'undergraduate',
    label: 'Undergraduate (Diploma / Bachelor)',
    shortLabel: 'Undergrad',
    group: 'higher_ed',
    typicalAgeOrStage: 'Year 1–3/4 · College & University',
    creditEquivalent: '120–360 Simulated Credits',
    examDurationMinutes: 45,
    passMarkPct: 50,
    distinctionMarkPct: 75,
    assessmentRatio: '40% Assignments & Tests · 60% Examination',
    overview: 'Foundational discipline theory, applied case studies, ethical standards, and workplace entry skills.',
    adreLevelLabel: 'University / College',
  },
  {
    key: 'honours',
    label: 'Honours / Postgraduate Diploma',
    shortLabel: 'Honours',
    group: 'higher_ed',
    typicalAgeOrStage: 'Post-Bachelor Specialist Year',
    creditEquivalent: '120 Simulated Credits',
    examDurationMinutes: 50,
    passMarkPct: 50,
    distinctionMarkPct: 75,
    assessmentRatio: '50% Research & Seminars · 50% Specialist Exam',
    overview: 'Critical literature synthesis, quantitative/qualitative methods, and applied research projects.',
    adreLevelLabel: 'University / College',
  },
  {
    key: 'masters',
    label: "Master's Degree",
    shortLabel: "Master's",
    group: 'higher_ed',
    typicalAgeOrStage: 'Advanced Graduate / Executive',
    creditEquivalent: '180 Simulated Credits',
    examDurationMinutes: 60,
    passMarkPct: 55,
    distinctionMarkPct: 75,
    assessmentRatio: '50% Capstone / Dissertation · 50% Case & Written Exam',
    overview: 'Executive decision modeling, independent research design, governance leadership, and policy critique.',
    adreLevelLabel: 'University / College',
  },
  {
    key: 'doctoral',
    label: 'Doctoral / PhD',
    shortLabel: 'Doctoral',
    group: 'higher_ed',
    typicalAgeOrStage: 'Terminal Research Degree',
    creditEquivalent: '360 Simulated Credits',
    examDurationMinutes: 60,
    passMarkPct: 60,
    distinctionMarkPct: 80,
    assessmentRatio: '70% Original Thesis / Defence · 30% Qualifying Exam',
    overview: 'Original theoretical contribution, rigorous peer-review defence, and methodological innovation.',
    adreLevelLabel: 'University / College',
  },
  {
    key: 'continuing',
    label: 'Continuing Learning / CPD',
    shortLabel: 'CPD / Lifelong',
    group: 'lifelong',
    typicalAgeOrStage: 'Practitioner Upskilling',
    creditEquivalent: '30–60 CPD Practice Units',
    examDurationMinutes: 35,
    passMarkPct: 60,
    distinctionMarkPct: 85,
    assessmentRatio: '50% Applied Workplace Task · 50% Competency Check',
    overview: 'Targeted micro-credentials, compliance refreshers, and cross-disciplinary workplace mastery.',
    adreLevelLabel: 'Continuing learning',
  },
];

export const ADRE_DISCIPLINE_OPTIONS = [
  'Mathematics',
  'English',
  'Science',
  'Social Sciences',
  'History',
  'Geography',
  'Languages',
  'Business & Finance',
  'Law (general concepts)',
  'Engineering (concepts)',
  'Health (general concepts)',
  'Arts',
  'Computer Science',
  'Sport Business Management',
] as const;

export function normalizeToSchoolPhase(level: StudyLevelKey): SchoolPhaseKey {
  if (isSadcGradeKey(level)) return GRADE_TO_PHASE[level];
  if (
    level === 'grade_1_3' ||
    level === 'grade_4_6' ||
    level === 'grade_7_9' ||
    level === 'grade_10_12'
  ) {
    return level;
  }
  return 'grade_10_12';
}

export const GRADE_STUDY_LEVELS: StudyLevelMeta[] = (
  [
    ['grade_r', 0, 'Ages ~5–6 · Grade R (Reception)', 15, 50, 80, '100% Continuous Observation & Informal Play-Based Check'],
    ['grade_1', 1, 'Ages ~6–7 · Early Primary', 15, 50, 80, '80% Continuous Observation · 20% Short Check'],
    ['grade_2', 2, 'Ages ~7–8 · Early Primary', 20, 50, 80, '80% Continuous Observation · 20% Short Check'],
    ['grade_3', 3, 'Ages ~8–9 · End of Foundation', 25, 50, 80, '75% Continuous Assessment · 25% Term Check'],
    ['grade_4', 4, 'Ages ~9–10 · Upper Primary Entry', 30, 50, 80, '65% School-Based Assessment · 35% Term Test'],
    ['grade_5', 5, 'Ages ~10–11 · Upper Primary', 30, 50, 80, '65% School-Based Assessment · 35% Term Test'],
    ['grade_6', 6, 'Ages ~11–12 · Primary Exit', 35, 50, 80, '60% School-Based Assessment · 40% Controlled Test'],
    ['grade_7', 7, 'Ages ~12–13 · Lower Secondary Entry', 40, 50, 80, '40% Coursework & Practicals · 60% Controlled Exam'],
    ['grade_8', 8, 'Ages ~13–14 · Lower Secondary', 40, 50, 80, '40% Coursework & Practicals · 60% Controlled Exam'],
    ['grade_9', 9, 'Ages ~14–15 · Senior Phase Exit', 45, 50, 80, '40% Coursework & Practicals · 60% Controlled Exam'],
    ['grade_10', 10, 'Ages ~15–16 · Upper Secondary Year 1', 50, 50, 80, '25% Continuous Assessment (SBA) · 75% Final Mock Exam'],
    ['grade_11', 11, 'Ages ~16–17 · Upper Secondary Year 2', 55, 50, 80, '25% Continuous Assessment (SBA) · 75% Final Mock Exam'],
    ['grade_12', 12, 'Ages ~17–18 · Exit Examination Year', 60, 50, 80, '25% Continuous Assessment (SBA) · 75% Final Mock Exam'],
  ] as const
).map(([key, num, stage, examMins, passPct, distPct, ratio]) => {
  const display = num === 0 ? 'Grade R' : `Grade ${num}`;
  const shortDisplay = num === 0 ? 'Gr R' : `Gr ${num}`;
  return {
    key: key as SadcGradeKey,
    label: display,
    shortLabel: shortDisplay,
    group: 'school' as const,
    typicalAgeOrStage: stage,
    creditEquivalent: `Full-Year ${display} Hours`,
    examDurationMinutes: examMins,
    passMarkPct: passPct,
    distinctionMarkPct: distPct,
    assessmentRatio: ratio,
    overview: `Full 4-term annual curriculum track structured for ${display} across 40 teaching weeks.`,
    adreLevelLabel: display,
  };
});

export function getStudyLevelMeta(key: StudyLevelKey): StudyLevelMeta {
  return (
    STUDY_LEVELS.find((l) => l.key === key) ||
    GRADE_STUDY_LEVELS.find((l) => l.key === key) ||
    STUDY_LEVELS[4]
  );
}

export function mapAcademicLevelToStudyLevel(lvl: AcademicLevel): StudyLevelKey {
  if (lvl === 'undergraduate' || lvl === 'honours' || lvl === 'masters' || lvl === 'doctoral') {
    return lvl;
  }
  return 'undergraduate';
}

export function mapAdreLevelToStudyLevel(label: string): StudyLevelKey {
  const n = label.toLowerCase();
  if (/grade\s*r(?![a-z])/.test(n)) return 'grade_r';
  const single = /grade\s*(\d{1,2})(?!\s*[-–])/.exec(n);
  if (single) {
    const g = Number(single[1]);
    if (g >= 1 && g <= 12) return `grade_${g}` as SadcGradeKey;
  }
  if (n.includes('1-3') || n.includes('1–3')) return 'grade_1_3';
  if (n.includes('4-6') || n.includes('4–6')) return 'grade_4_6';
  if (n.includes('7-9') || n.includes('7–9')) return 'grade_7_9';
  if (n.includes('10-12') || n.includes('10–12')) return 'grade_10_12';
  if (n.includes('continuing')) return 'continuing';
  return 'undergraduate';
}

export function computeGradeBand(
  pct: number,
  passMarkPct: number,
  distinctionMarkPct: number
): AcademyExamAttempt['gradeBand'] {
  if (pct >= distinctionMarkPct) return 'Distinction';
  if (pct >= Math.min(distinctionMarkPct - 10, passMarkPct + 15)) return 'Merit';
  if (pct >= passMarkPct) return 'Pass';
  return 'Needs Review';
}

export function loadAcademyProgress(): AcademyProgressState {
  try {
    const raw = localStorage.getItem(ACADEMY_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return { completedLessons: {}, checkedRequirements: {}, testAttempts: [], examAttempts: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      completedLessons: parsed?.completedLessons && typeof parsed.completedLessons === 'object' ? parsed.completedLessons : {},
      checkedRequirements:
        parsed?.checkedRequirements && typeof parsed.checkedRequirements === 'object' ? parsed.checkedRequirements : {},
      testAttempts: Array.isArray(parsed?.testAttempts) ? parsed.testAttempts : [],
      examAttempts: Array.isArray(parsed?.examAttempts) ? parsed.examAttempts : [],
    };
  } catch {
    return { completedLessons: {}, checkedRequirements: {}, testAttempts: [], examAttempts: [] };
  }
}

export function saveAcademyProgress(state: AcademyProgressState): void {
  try {
    localStorage.setItem(ACADEMY_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function levelPrefix(level: StudyLevelKey): string {
  const g = getGradeNumber(level);
  if (g !== null) return g === 0 ? 'GR' : `G${g}`;
  switch (level) {
    case 'grade_1_3':
      return 'FND';
    case 'grade_4_6':
      return 'INT';
    case 'grade_7_9':
      return 'SNR';
    case 'grade_10_12':
      return 'FET';
    case 'undergraduate':
      return 'UG';
    case 'honours':
      return 'HONS';
    case 'masters':
      return 'M';
    case 'doctoral':
      return 'PHD';
    case 'continuing':
      return 'CPD';
    default:
      return 'SCH';
  }
}

function levelDegreeTitle(level: StudyLevelKey, discipline: string): string {
  const g = getGradeNumber(level);
  if (g !== null) {
    return `${g === 0 ? 'Grade R' : `Grade ${g}`} Full-Year Study Track: ${discipline}`;
  }
  switch (level) {
    case 'grade_1_3':
      return `Foundation Phase Study Pack: ${discipline} (Grades 1–3)`;
    case 'grade_4_6':
      return `Intermediate Phase Study Pack: ${discipline} (Grades 4–6)`;
    case 'grade_7_9':
      return `Senior Phase Study Pack: ${discipline} (Grades 7–9)`;
    case 'grade_10_12':
      return `FET Phase Mock Certificate Track: ${discipline} (Grades 10–12)`;
    case 'undergraduate':
      return `Mimic Bachelor / Diploma Programme: ${discipline}`;
    case 'honours':
      return `Mimic Honours / PGDip Programme: ${discipline}`;
    case 'masters':
      return `Mimic Master's Degree Programme: ${discipline}`;
    case 'doctoral':
      return `Mimic Doctoral / PhD Research Track: ${discipline}`;
    case 'continuing':
      return `Mimic CPD Professional Certificate: ${discipline}`;
    default:
      return `Study Track: ${discipline}`;
  }
}

function creditScaleForLevel(level: StudyLevelKey): { modCredits: number; studyHours: number } {
  const g = getGradeNumber(level);
  if (g !== null) {
    if (g <= 3) return { modCredits: 6, studyHours: 60 };
    if (g <= 6) return { modCredits: 5, studyHours: 45 };
    if (g <= 9) return { modCredits: 4, studyHours: 35 };
    return { modCredits: 5, studyHours: g === 12 ? 40 : 45 };
  }
  switch (level) {
    case 'grade_1_3':
      return { modCredits: 6, studyHours: 60 };
    case 'grade_4_6':
      return { modCredits: 5, studyHours: 45 };
    case 'grade_7_9':
      return { modCredits: 4, studyHours: 35 };
    case 'grade_10_12':
      return { modCredits: 5, studyHours: 45 };
    case 'undergraduate':
      return { modCredits: 15, studyHours: 45 };
    case 'honours':
      return { modCredits: 20, studyHours: 60 };
    case 'masters':
      return { modCredits: 30, studyHours: 90 };
    case 'doctoral':
      return { modCredits: 45, studyHours: 140 };
    case 'continuing':
      return { modCredits: 10, studyHours: 25 };
    default:
      return { modCredits: 10, studyHours: 30 };
  }
}

function buildProfessionRequirementsForDomain(
  level: StudyLevelKey,
  disciplineName: string,
  domain: FacultyCategory['domain'] | 'school'
): ProfessionRequirements {
  const isSchool = level.startsWith('grade_');
  const slug = `${level}_${disciplineName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

  if (disciplineName.toLowerCase().includes('sport business')) {
    const entryByLevel: Record<StudyLevelKey, string[]> = {
      grade_r: ['Playful curiosity about teamwork, taking turns fairly, and counting objects or game points to 10.'],
      grade_1: ['Early curiosity about teamwork, fairness, and counting points in games.'],
      grade_2: ['Simple addition, reading short rules, and fair-play habits.'],
      grade_3: ['Grouping, basic money concepts, and cooperative team activities.'],
      grade_4: ['Basic arithmetic, reading comprehension, and understanding club rules.'],
      grade_5: ['Fractions, budgeting play money, and writing short club summaries.'],
      grade_6: ['Percentages, simple schedules, and group planning skills.'],
      grade_7: ['Introductory commercial maths, persuasive writing, and teamwork projects.'],
      grade_8: ['EMS fundamentals, basic profit/loss calculations, and presentations.'],
      grade_9: ['Accounting basics, leadership roles, and career subject exploration.'],
      grade_10: [
        'Compulsory languages, Mathematics or Mathematical Literacy, and Life Orientation.',
        'Recommended electives: Business Studies, Economics, or Accounting.',
      ],
      grade_11: [
        'Strong progress in Grade 10 languages, Maths/Maths Lit, and commerce electives.',
        'Structured SBA assignments covering budgeting and market analysis.',
      ],
      grade_12: [
        'Exit-year readiness across languages, Maths/Maths Lit, and commerce/economics.',
        'Full mock examination preparation aligned to regional tertiary admission.',
      ],
      grade_1_3: ['Early curiosity about teamwork, fairness, and counting points in games.'],
      grade_4_6: ['Basic arithmetic, reading comprehension, and understanding club rules.'],
      grade_7_9: ['Introductory commercial maths, persuasive writing, and teamwork projects.'],
      grade_10_12: [
        'Compulsory languages, Mathematics or Mathematical Literacy, and Life Orientation.',
        'Recommended electives: Business Studies, Economics, or Accounting.',
      ],
      undergraduate: [
        'Secondary completion certificate (e.g. NSC Bachelor pass or international equivalent).',
        'Foundational proficiency in mathematics/numeracy, English/academic literacy, and business concepts.',
      ],
      honours: [
        'Completed Undergraduate degree in Sport Management, Business, Economics, or related field.',
        'Minimum average benchmark (typically 60%–65%) in final-year major modules.',
      ],
      masters: [
        "Relevant Honours or 4-year Bachelor's degree (or RPL executive sports industry experience).",
        'Motivation statement, research proposal outline, and quantitative readiness.',
      ],
      doctoral: [
        "Relevant Master's degree with research component (typically 65%–70%+ average).",
        'Approved doctoral research proposal demonstrating original contribution to sports economics or governance.',
      ],
      continuing: [
        'Active practitioner role, club administration involvement, or prior business/sports certificate.',
        'Digital literacy and ability to apply governance checklists to workplace cases.',
      ],
    };

    return {
      targetTitle:
        level === 'doctoral'
          ? 'Principal Sports Economist / Professor of Sport Governance'
          : level === 'masters'
            ? 'Director of Commercial Strategy / League Finance Executive'
            : level === 'honours'
              ? 'Senior Sports Sponsorship & Analytics Specialist'
              : level === 'continuing'
                ? 'Certified Club Compliance & Operations Officer'
                : isSchool
                  ? 'Future Sport Business & Management Pathway'
                  : 'Sport Business Analyst / Commercial Partnerships Coordinator',
      summary:
        'Illustrative pathway requirements combining commercial governance, financial fair play compliance, media rights valuation, venue operations, and ethical integrity in global sport.',
      disclaimer:
        'Illustrative benchmark only. Actual degree accreditation, agent licences, and university admission criteria vary by country and governing body.',
      entryPrerequisites: entryByLevel[level],
      requiredSubjectsOrFoundations: [
        'Financial Accounting & Budget Control',
        'Commercial Contracts & Sports Law Fundamentals',
        'Media Rights, Marketing & Sponsorship Valuation',
        'Data Literacy & Roster/Audience Analytics',
      ],
      typicalDuration:
        level === 'undergraduate'
          ? '3–4 Years Full-Time (Simulated)'
          : level === 'honours'
            ? '1 Year Full-Time (Simulated)'
            : level === 'masters'
              ? '1–2 Years Full-Time (Simulated)'
              : level === 'doctoral'
                ? '3–4 Years Research (Simulated)'
                : level === 'continuing'
                  ? '4–12 Weeks Modular CPD'
                  : '1 Academic Phase (Simulated)',
      notionalHours:
        level === 'doctoral' ? 1800 : level === 'masters' ? 900 : level === 'honours' ? 600 : level === 'undergraduate' ? 1200 : 120,
      practicalRequirement: isSchool
        ? 'Complete a mock club budget sheet and community event plan.'
        : level === 'continuing'
          ? 'Submit a workplace sponsorship ROI or compliance risk audit.'
          : 'Work-integrated placement or capstone audit covering a sports federation, club commercial unit, or venue P3 financing model.',
      examAndModerationFormat:
        'Section A objective competency test plus Section B applied financial/governance case memorandum graded against structured rubric criteria.',
      regulatoryBodiesExamples: [
        'UEFA / FIFA Licensing & Financial Sustainability Frameworks (reference)',
        'Court of Arbitration for Sport (CAS) Jurisprudence (reference)',
        'World Anti-Doping Agency (WADA) Compliance Standards (reference)',
        'National Sport Management Associations & Higher-Ed Quality Councils',
      ],
      careerPathways: [
        'Commercial Partnerships & Sponsorship Manager',
        'Broadcast & DTC Media Rights Analyst',
        'Club Finance & Compliance Officer (FFP / Salary Cap)',
        'Stadium & Mega-Event Operations Director',
        'Athlete Brand / NIL Representation & Contract Advisor',
        'Front-Office Sports Analytics Lead',
      ],
      checklist: [
        {
          id: `${slug}_req_entry`,
          category: 'entry',
          title: 'Meet academic entry prerequisite for this study level',
          detail: entryByLevel[level][0],
          mandatory: true,
        },
        {
          id: `${slug}_req_finance`,
          category: 'academic',
          title: 'Demonstrate competency in league revenue, FFP, and salary cap economics',
          detail: 'Pass the Sport Business Management topic test and explain club solvency vs parity models.',
          mandatory: true,
        },
        {
          id: `${slug}_req_exam`,
          category: 'academic',
          title: 'Pass the timed Sport Business Management mock examination',
          detail: `Achieve at least ${getStudyLevelMeta(level).passMarkPct}% across Section A and Section B.`,
          mandatory: true,
        },
        {
          id: `${slug}_req_prac`,
          category: 'practical',
          title: 'Complete a commercial / venue / sponsorship case audit',
          detail: 'Produce a documented valuation or P3 financing outline with stated assumptions.',
          mandatory: true,
        },
        {
          id: `${slug}_req_ethics`,
          category: 'ethics',
          title: 'Verify integrity, anti-doping & conflict-of-interest awareness',
          detail: 'Document safeguards separating sponsorship influence from sporting integrity decisions.',
          mandatory: true,
        },
        {
          id: `${slug}_req_license`,
          category: 'licensing',
          title: 'Review local agent/federation licensing rules before practising',
          detail: 'Confirm governing-body registration rules applicable in your jurisdiction.',
          mandatory: false,
        },
      ],
    };
  }

  const domainBodies: Record<FacultyCategory['domain'] | 'school', string[]> = {
    business_sports: ['Chartered Institute / Accounting Board (regional)', 'National Higher-Ed Business Accreditation Council'],
    law_policy: ['National Bar / Law Society (regional)', 'Legal Practice Council & International Arbitration Tribunals'],
    health_medicine: ['Health Professions Council (regional)', 'Medical / Nursing Regulatory Board & Clinical Ethics Board'],
    stem: ['Engineering Council / Professional Engineers Board', 'Computing & Data Governance Societies'],
    humanities: ['National Language & Translation Boards', 'Archives, Media & Press Ethics Councils'],
    social_sciences: ['Social Research & Policy Associations', 'Statistical & Behavioural Science Councils'],
    applied_arts: ['Architectural / Urban Planning Regulatory Councils', 'Built Environment Registration Boards'],
    school: ['National Department of Basic Education Curriculum Framework', 'School Assessment & Moderation Body'],
  };

  const domainCareers: Record<FacultyCategory['domain'] | 'school', string[]> = {
    business_sports: [`${disciplineName} Analyst`, 'Operations & Strategy Manager', 'Financial Compliance Specialist'],
    law_policy: ['Legal Research Associate', 'Compliance & Regulatory Advisor', 'Policy & Arbitration Specialist'],
    health_medicine: [`${disciplineName} Clinical Researcher`, 'Public Health / Rehab Specialist', 'Healthcare Governance Officer'],
    stem: [`${disciplineName} Engineer / Specialist`, 'Applied Systems Architect', 'Technical R&D Lead'],
    humanities: [`${disciplineName} Researcher`, 'Editor / Communications Strategist', 'Archival & Cultural Specialist'],
    social_sciences: [`${disciplineName} Policy Analyst`, 'Quantitative / Qualitative Researcher', 'Institutional Advisor'],
    applied_arts: [`${disciplineName} Designer / Planner`, 'Project Lead', 'Sustainable Infrastructure Consultant'],
    school: ['Progression to next school phase', 'Stronger foundational literacy & numeracy', 'Preparedness for elective subject choices'],
  };

  const entryNote = isSchool
    ? `Successful progression from the prior school phase or equivalent placement readiness for ${getStudyLevelMeta(level).label}.`
    : level === 'undergraduate'
      ? `Secondary school completion with admission pass and foundational readiness in ${disciplineName}.`
      : level === 'honours'
        ? `Completed Undergraduate degree in ${disciplineName} or cognate discipline.`
        : level === 'masters'
          ? `Completed Honours / 4-year Bachelor's degree in ${disciplineName} with research readiness.`
          : level === 'doctoral'
            ? `Completed Master's degree in ${disciplineName} plus an approved original research proposal.`
            : `Existing workplace involvement or prior foundational study in ${disciplineName}.`;

  return {
    targetTitle: isSchool
      ? `${getStudyLevelMeta(level).shortLabel} Readiness — ${disciplineName}`
      : level === 'doctoral'
        ? `Principal Researcher / Specialist — ${disciplineName}`
        : level === 'masters'
          ? `Senior Practitioner / Lead — ${disciplineName}`
          : level === 'honours'
            ? `Associate Specialist — ${disciplineName}`
            : level === 'continuing'
              ? `CPD Competency Holder — ${disciplineName}`
              : `Graduate / Entry-Level Practitioner — ${disciplineName}`,
    summary: `Simulated qualification and profession-readiness framework for ${disciplineName} at the ${getStudyLevelMeta(level).label} level.`,
    disclaimer:
      'Illustrative guidance only. Confirm exact statutory admission, board exam, and licensing prerequisites with your local university or regulatory authority.',
    entryPrerequisites: [
      entryNote,
      'Verified academic integrity commitment and primary-source citation discipline.',
    ],
    requiredSubjectsOrFoundations: [
      `Core theoretical foundations of ${disciplineName}`,
      'Quantitative reasoning or structured evidentiary evaluation',
      'Academic writing, source attribution, and critical reflection',
      'Applied ethics and professional standards',
    ],
    typicalDuration:
      isSchool
        ? '1 School Phase (Simulated)'
        : level === 'undergraduate'
          ? '3–4 Years Full-Time (Simulated)'
          : level === 'honours'
            ? '1 Year Full-Time (Simulated)'
            : level === 'masters'
              ? '1–2 Years Full-Time (Simulated)'
              : level === 'doctoral'
                ? '3–4 Years Research (Simulated)'
                : '4–12 Weeks Modular CPD',
    notionalHours:
      level === 'doctoral' ? 1800 : level === 'masters' ? 900 : level === 'honours' ? 600 : level === 'undergraduate' ? 1200 : isSchool ? 160 : 100,
    practicalRequirement: isSchool
      ? `Complete one guided project or workbook summary demonstrating ${disciplineName} fundamentals.`
      : `Complete documented casework, lab/studio output, or supervised research project relevant to ${disciplineName}.`,
    examAndModerationFormat: getStudyLevelMeta(level).assessmentRatio,
    regulatoryBodiesExamples: domainBodies[domain],
    careerPathways: domainCareers[domain],
    checklist: [
      {
        id: `${slug}_req_entry`,
        category: 'entry',
        title: 'Confirm prior phase or degree entry prerequisite',
        detail: entryNote,
        mandatory: true,
      },
      {
        id: `${slug}_req_modules`,
        category: 'academic',
        title: `Complete all mimic course lessons in ${disciplineName}`,
        detail: 'Work through each lesson module and verify learning outcomes.',
        mandatory: true,
      },
      {
        id: `${slug}_req_test`,
        category: 'academic',
        title: 'Pass the topic mastery test',
        detail: `Score at least ${getStudyLevelMeta(level).passMarkPct}% on the graded multiple-choice check.`,
        mandatory: true,
      },
      {
        id: `${slug}_req_exam`,
        category: 'academic',
        title: 'Pass the timed full examination',
        detail: `Achieve at least ${getStudyLevelMeta(level).passMarkPct}% combined across Section A and Section B.`,
        mandatory: true,
      },
      {
        id: `${slug}_req_ethics`,
        category: 'ethics',
        title: 'Acknowledge evidence integrity and professional ethics rules',
        detail: 'Cite original sources accurately and distinguish documented facts from speculation.',
        mandatory: true,
      },
      {
        id: `${slug}_req_body`,
        category: 'licensing',
        title: 'Verify official regional accreditation / licensing body requirements',
        detail: `Check official rules with relevant bodies (e.g. ${domainBodies[domain][0]}).`,
        mandatory: false,
      },
    ],
  };
}

function buildSportBusinessTrack(level: StudyLevelKey): AcademyCloneTrack {
  const meta = getStudyLevelMeta(level);
  const pre = levelPrefix(level);
  const { modCredits, studyHours } = creditScaleForLevel(level);
  const trackId = `clone_${level}_dept_sport_business_management`;

  const modules: CloneCourseModule[] = [
    {
      id: `${trackId}_m1`,
      code: `${pre}-SBM-101`,
      title: 'Sports Governance, League Architecture & Financial Fair Play',
      credits: modCredits,
      studyHours,
      description:
        'Examines how domestic leagues, international federations, Financial Fair Play (FFP), and salary cap structures govern competitive balance and club solvency.',
      learningOutcomes: [
        'Compare European revenue-linked FFP frameworks with North American egalitarian salary caps.',
        'Evaluate multi-club ownership (MCO) risks to sporting integrity and conflict-of-interest rules.',
        'Assess centralised vs individual broadcast revenue distribution models.',
      ],
      lessons: [
        {
          id: `${trackId}_m1_l1`,
          title: 'Open vs Closed League Systems',
          durationMinutes: 20,
          objective: 'Differentiate promotion/relegation pyramids from franchised closed leagues.',
          keyPoints: [
            'Open pyramids incentivise investment across tiers but heighten club insolvency exposure.',
            'Closed leagues stabilise franchise equity valuations and support predictable revenue sharing.',
            'Centralised league governance balances commercial growth against sporting uncertainty.',
          ],
          summary:
            'League structure determines club risk appetite, debt tolerance, media bargaining power, and long-term investor valuations.',
          readingRef: 'Journal of Sport Management (2024) — Global Governance & FFP',
        },
        {
          id: `${trackId}_m1_l2`,
          title: 'Financial Fair Play (FFP) vs Salary Caps',
          durationMinutes: 25,
          objective: 'Model payroll ceilings and revenue-indexed cost control regulations.',
          keyPoints: [
            'FFP ties allowable spending to each club own commercial and matchday revenue.',
            'Salary caps impose a common maximum payroll across all teams to promote parity.',
            'Luxury taxes redistribute excess spending from large-market teams to smaller clubs.',
          ],
          summary:
            'Both mechanisms aim to prevent reckless overspending, yet FFP can preserve legacy revenue gaps while salary caps compress payroll inequality.',
        },
        {
          id: `${trackId}_m1_l3`,
          title: 'Multi-Club Ownership & Regulatory Compliance',
          durationMinutes: 20,
          objective: 'Identify integrity conflicts when holding companies own multiple clubs.',
          keyPoints: [
            'Transfer pricing between sister clubs can distort FFP compliance reporting.',
            'Blind-trust structures and ownership thresholds are used when clubs enter the same tournament.',
            'Transparent beneficial-ownership disclosures protect stakeholder confidence.',
          ],
          summary:
            'Effective sports governance requires verifiable ownership transparency and arm-length transfer valuation rules.',
        },
      ],
    },
    {
      id: `${trackId}_m2`,
      code: `${pre}-SBM-202`,
      title: 'Media Rights, DTC Streaming & Sponsorship Economics',
      credits: modCredits,
      studyHours,
      description:
        'Covers broadcast rights auctions, over-the-top direct-to-consumer streaming economics, private equity carve-outs, sponsorship ROI, and athlete NIL deals.',
      learningOutcomes: [
        'Analyse why live sports command defensive media-rights valuation multiples.',
        'Break down athlete Name, Image, and Likeness (NIL) and sponsorship pricing drivers.',
        'Evaluate churn risk and subscriber acquisition cost in DTC sports streaming.',
      ],
      lessons: [
        {
          id: `${trackId}_m2_l1`,
          title: 'Broadcast Auctions & DTC Streaming Transition',
          durationMinutes: 25,
          objective: 'Evaluate the shift from linear cable bundles to digital subscription streaming.',
          keyPoints: [
            'Live sport remains appointment-based viewing with strong advertising recall.',
            'Linear TV historically provided broad reach plus stable bundled fees.',
            'DTC platforms capture first-party fan data but face higher marketing and churn costs.',
          ],
          summary:
            'Modern leagues often combine legacy broadcast partners with targeted DTC streaming tiers to maximise total reach and recurring revenue.',
          readingRef: 'European Sport Management Quarterly (2024) — Media Rights Valuation',
        },
        {
          id: `${trackId}_m2_l2`,
          title: 'Sponsorship Valuation & NIL Economics',
          durationMinutes: 20,
          objective: 'Calculate value drivers behind commercial partnerships and athlete endorsements.',
          keyPoints: [
            'Sponsors buy verified audience engagement and conversion, not passive follower totals.',
            'Brand-fit authenticity reduces campaign waste and reputational risk.',
            'NIL collectives pool donor and corporate support, requiring transparent compliance rules.',
          ],
          summary:
            'Sponsorship and NIL agreements are priced on measurable fan engagement, commercial conversion, and risk-adjusted brand alignment.',
          readingRef: 'Sport Marketing Quarterly (2023) — NIL Economics & Monetization',
        },
      ],
    },
    {
      id: `${trackId}_m3`,
      code: `${pre}-SBM-303`,
      title: 'Venue Finance, P3 Districts & Front-Office Analytics',
      credits: modCredits,
      studyHours,
      description:
        'Examines stadium financing models (P3, TIF, PSLs), 365-day mixed-use entertainment precincts, and front-office analytical decision science.',
      learningOutcomes: [
        'Distinguish standalone matchday stadiums from year-round mixed-use districts.',
        'Explain public-private partnership (P3), TIF, and PSL financing instruments.',
        'Apply roster efficiency and workload/injury risk metrics to budget allocation.',
      ],
      lessons: [
        {
          id: `${trackId}_m3_l1`,
          title: '365-Day Entertainment Districts & Public-Private Finance',
          durationMinutes: 25,
          objective: 'Compare capital financing structures for modern stadiums and arenas.',
          keyPoints: [
            'Standalone stadiums often sit empty most days of the year.',
            'Mixed-use precincts generate retail, hospitality, hotel, and office revenue year-round.',
            'Tax Increment Financing (TIF) and Personal Seat Licenses (PSLs) share upfront capital risk.',
          ],
          summary:
            'Modern sports real estate uses the venue as an anchor tenant to fund continuous 365-day commercial cash flow.',
          readingRef: 'Journal of Sports Economics (2024) — Stadium & Arena Finance',
        },
        {
          id: `${trackId}_m3_l2`,
          title: 'Sports Analytics & Payroll Efficiency',
          durationMinutes: 20,
          objective: 'Translate performance metrics into front-office contract decisions.',
          keyPoints: [
            'Expected Threat (xT) and Wins Above Replacement (WAR) quantify marginal value.',
            'Biometric workload monitoring supports earlier injury-risk intervention.',
            'Linear optimization models allocate payroll under salary caps to lift win probability.',
          ],
          summary:
            'Objective analytics mitigate scouting bias and improve performance per unit of payroll spent.',
          readingRef: 'MIT Sloan Sports Analytics Review (2023) — Roster Optimization',
        },
      ],
    },
  ];

  const mcqBank: CloneMcqQuestion[] = [
    {
      id: `${trackId}_q1`,
      question:
        'How do North American salary caps differ economically from European Financial Fair Play (FFP) regulations?',
      options: [
        'Salary caps impose a common payroll ceiling across clubs, whereas FFP indexes spending to each club own revenue.',
        'FFP bans all corporate sponsorships while salary caps outlaw broadcast rights.',
        'Salary caps only govern amateur university teams whereas FFP governs Olympic committees.',
        'FFP guarantees equal broadcast payouts while salary caps mandate debt financing.',
      ],
      correctIndex: 0,
      explanation:
        'Salary caps promote egalitarian payroll parity across a league, while FFP requires clubs to spend within their own revenue generation.',
      topicTag: 'Governance & FFP',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_q2`,
      question:
        'Why do institutional private equity funds pursue minority stakes in league media and commercial subsidiaries?',
      options: [
        'Sports clubs are exempt from all accounting audits.',
        'Live sports deliver resilient, appointment-based viewership and multi-year contractual cash flows.',
        'Private equity funds gain veto power over match referees.',
        'Streaming subscribers can never cancel sports subscriptions.',
      ],
      correctIndex: 1,
      explanation:
        'Live sporting events remain a premier defensive subscriber asset backed by predictable multi-year rights agreements.',
      topicTag: 'Media Rights',
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_q3`,
      question:
        'What commercial factor most strongly drives athlete Name, Image, and Likeness (NIL) valuation?',
      options: [
        'Measured fan engagement rate, market reach, and authentic brand conversion capability.',
        'Fixed government stipend schedules tied to GPA alone.',
        'Mandatory quotas imposed by international stadium architects.',
        'Total number of yellow cards or fouls per season.',
      ],
      correctIndex: 0,
      explanation:
        'NIL sponsors price active audience engagement, conversion metrics, and authentic brand alignment above passive follower counts.',
      topicTag: 'NIL & Sponsorship',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_q4`,
      question:
        'Why have modern franchises shifted from standalone stadiums to mixed-use entertainment districts?',
      options: [
        'Because municipal laws prohibit matches inside standalone arenas.',
        'To generate 365-day hospitality, retail, and real estate revenue beyond matchday ticket sales.',
        'Because broadcasters forbid televised coverage of outdoor events.',
        'To remove the need for any debt or equity financing.',
      ],
      correctIndex: 1,
      explanation:
        'Mixed-use precincts operate year-round to amortize high capital construction costs outside scheduled fixture days.',
      topicTag: 'Venue Finance',
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_q5`,
      question:
        'What is the core strategic goal of front-office sports analytics under a hard budget constraint?',
      options: [
        'Replacing coaching staff with automated bots on the touchline.',
        'Maximising win probability and payroll efficiency by identifying undervalued talent and managing injury risk.',
        'Fixing match odds in partnership with wagering platforms.',
        'Eliminating video review and scouting departments entirely.',
      ],
      correctIndex: 1,
      explanation:
        'Quantitative models combine expected contribution metrics, contract cost, and biometric recovery data to raise performance per dollar.',
      topicTag: 'Sports Analytics',
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_q6`,
      question:
        'Which integrity risk is most directly linked to Multi-Club Ownership (MCO) inside FFP-regulated leagues?',
      options: [
        'Unrelated-party ticket pricing inflating stadium attendance.',
        'Non-arm-length transfer fees between sister clubs potentially distorting financial sustainability reporting.',
        'Too many youth academies operating in rural regions.',
        'Loss of stadium lighting efficiency during evening matches.',
      ],
      correctIndex: 1,
      explanation:
        'Transactions between commonly controlled clubs must be audited for fair market value to protect sporting integrity and FFP accuracy.',
      topicTag: 'Governance & FFP',
      difficulty: 'advanced',
      marks: 5,
    },
  ];

  const writtenQuestions: CloneWrittenQuestion[] = [
    {
      id: `${trackId}_w1`,
      prompt:
        'Compare a European revenue-linked sustainability framework (e.g. FFP) against a hard salary cap. Recommend a balanced governance design for a developing professional league and justify trade-offs.',
      marks: 20,
      suggestedMinutes: 15,
      rubricPoints: [
        'Accurately defines both FFP (revenue-indexed spending) and hard salary cap (common payroll limit).',
        'Identifies at least one solvency advantage and one competitive-balance risk for each model.',
        'Proposes a coherent hybrid mechanism (e.g. soft cap + luxury tax redistribution + solvency audits).',
        'References independent verification or transparency safeguards.',
      ],
      modelAnswerOutline:
        'Define FFP as spending limited to earned club revenue to curb insolvency, while salary caps fix a league-wide ceiling to promote parity. Highlight that FFP can lock in historic commercial gaps and salary caps can dampen star retention in global labour markets. Recommend a solvency-verified soft cap with equalised central broadcast revenue and a luxury tax distributed to lower-revenue clubs.',
    },
    {
      id: `${trackId}_w2`,
      prompt:
        'Design a 365-day commercial revenue plan for a mid-size stadium undergoing a public-private partnership (P3) redevelopment. Address financing tools, DTC fan engagement, and community risks.',
      marks: 20,
      suggestedMinutes: 15,
      rubricPoints: [
        'Explains at least two financing tools (e.g. P3, TIF, PSL, naming rights).',
        'Identifies year-round non-matchday revenue streams (hospitality, concerts, retail, conferencing).',
        'Integrates sponsorship ROI / DTC fan data strategy.',
        'Addresses municipal subsidy risk or public accountability metrics.',
      ],
      modelAnswerOutline:
        'Anchor the redevelopment with mixed-use retail, hotel, and conference assets so cash flows occur daily rather than only on fixture dates. Combine private equity/debt with naming rights, Personal Seat Licenses (PSLs), and transparent Tax Increment Financing (TIF) tied to verified property-value uplift. Protect taxpayers with audited economic-impact covenants and community access windows.',
    },
  ];

  const totalCredits = modules.reduce((s, m) => s + m.credits, 0);
  const totalStudyHours = modules.reduce((s, m) => s + m.studyHours, 0);

  return {
    id: trackId,
    toolOrigin: 'university_faculties',
    level,
    disciplineId: 'dept_sport_business_management',
    disciplineName: 'Sport Business Management',
    facultyName: 'Faculty of Business, Commerce & Management',
    badge: 'Flagship Clone Track',
    programTitle: levelDegreeTitle(level, 'Sport Business Management'),
    subtitle: `${meta.label} · ${meta.creditEquivalent} · Full mimic syllabus, topic tests, timed examination & career readiness.`,
    cloneNotice: PRACTICE_CLONE_DISCLAIMER,
    totalCredits,
    totalStudyHours,
    modules,
    tests: [
      {
        id: `${trackId}_test_1`,
        title: 'Test 1: Governance, Media Rights & NIL Economics',
        durationMinutes: 12,
        passMarkPct: meta.passMarkPct,
        instructions: 'Select the best answer for each question. Immediate scoring and explanations are provided on submission.',
        questions: mcqBank.slice(0, 4),
      },
      {
        id: `${trackId}_test_2`,
        title: 'Test 2: Venue Finance, Analytics & MCO Integrity',
        durationMinutes: 10,
        passMarkPct: meta.passMarkPct,
        instructions: 'Focused competency test on P3 stadium finance, roster analytics, and multi-club ownership.',
        questions: mcqBank.slice(3, 6),
      },
    ],
    examination: {
      id: `${trackId}_exam`,
      code: `${pre}-SBM-EXAM-01`,
      title: `${meta.shortLabel} Sport Business Management Mock Final Examination`,
      durationMinutes: meta.examDurationMinutes,
      totalMarks: 70,
      passMarkPct: meta.passMarkPct,
      distinctionMarkPct: meta.distinctionMarkPct,
      instructions:
        'Section A is auto-graded (multiple choice). Section B is structured long-form; write your response, then self-assess honestly against the marking rubric points.',
      sectionAWeightPct: 45,
      sectionBWeightPct: 55,
      sectionA: mcqBank,
      sectionB: writtenQuestions,
    },
    professionRequirements: buildProfessionRequirementsForDomain(level, 'Sport Business Management', 'business_sports'),
  };
}

function inferSubjectCategory(name: string): SadcSubjectCategory {
  const n = name.toLowerCase();
  if (n.includes('math') || n.includes('matem') || n.includes('calcul')) return 'Core';
  if (n.includes('language') || n.includes('english') || n.includes('afrikaans') || n.includes('français') || n.includes('português') || n.includes('kiswahili') || n.includes('literature')) return 'Language';
  if (n.includes('science') || n.includes('physic') || n.includes('chem') || n.includes('biolog') || n.includes('computer') || n.includes('ict') || n.includes('svt')) return 'STEM';
  if (n.includes('account') || n.includes('business') || n.includes('econom') || n.includes('ems') || n.includes('commerce') || n.includes('tourism')) return 'Commerce';
  if (n.includes('tech') || n.includes('engineer') || n.includes('agri') || n.includes('design') || n.includes('hospitality') || n.includes('drawing')) return 'Technical / Practical';
  if (n.includes('life ') || n.includes('civic') || n.includes('heritage') || n.includes('moral') || n.includes('pedagog')) return 'Life & Heritage';
  return 'Humanities';
}

function buildGradeProgressionNote(gradeNum: number | null, phaseKey: SchoolPhaseKey): string {
  if (gradeNum === 0) return 'Grade R reception readiness: learning through structured play, concrete objects, songs, stories, and oral observation.';
  if (gradeNum === 1) return 'Grade 1 entry focus: concrete examples, oral confidence, and foundational habits.';
  if (gradeNum === 2) return 'Grade 2 consolidation: independent practice, guided reading, and pattern fluency.';
  if (gradeNum === 3) return 'Grade 3 phase exit: multi-step reasoning, clear sentences, and smooth transition to Intermediate.';
  if (gradeNum === 4) return 'Grade 4 transition: moving to structured subject textbooks, summaries, and fair tests.';
  if (gradeNum === 5) return 'Grade 5 core growth: multi-step problem solving, neat working, and source reading.';
  if (gradeNum === 6) return 'Grade 6 primary exit: independent projects, timed comprehension, and Senior Phase readiness.';
  if (gradeNum === 7) return 'Grade 7 secondary transition: analytical note-taking, formal terminology, and evidence checks.';
  if (gradeNum === 8) return 'Grade 8 development: deeper theory, comparative analysis, and controlled test stamina.';
  if (gradeNum === 9) return 'Grade 9 senior exit: subject-choice mastery, structured essays, and exam command words.';
  if (gradeNum === 10) return 'Grade 10 foundation: establishing the full exit-qualification syllabus base and SBA discipline.';
  if (gradeNum === 11) return 'Grade 11 analytical depth: complex problem sets, research tasks, and exam-level synthesis.';
  if (gradeNum === 12) return 'Grade 12 exit-exam synthesis: full past-style papers, mark-scheme precision, and timed mastery.';
  if (phaseKey === 'grade_1_3') return 'Foundation Phase progression across Grades R–3.';
  if (phaseKey === 'grade_4_6') return 'Intermediate Phase progression across Grades 4–6.';
  if (phaseKey === 'grade_7_9') return 'Senior Phase progression across Grades 7–9.';
  return 'FET / Upper Secondary progression across Grades 10–12.';
}

function buildSchoolTrack(
  level: StudyLevelKey,
  disciplineName: string,
  countryCodeOverride?: string
): AcademyCloneTrack {
  const meta = getStudyLevelMeta(level);
  const pre = levelPrefix(level);
  const activeCode = countryCodeOverride || loadSelectedSadcCountryCode();
  const region = getSadcCountry(activeCode);
  const standard = getSadcEducationStandard(activeCode);
  const discSlug = disciplineName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const trackId = `clone_${activeCode.toLowerCase()}_${level}_${discSlug}`;
  const isMaths = disciplineName.toLowerCase().includes('math') || disciplineName.toLowerCase().includes('matem') || disciplineName.toLowerCase().includes('calcul');
  const isSci =
    disciplineName.toLowerCase().includes('science') ||
    disciplineName.toLowerCase().includes('physic') ||
    disciplineName.toLowerCase().includes('chem') ||
    disciplineName.toLowerCase().includes('biolog');

  const phaseKey: SchoolPhaseKey = normalizeToSchoolPhase(level);
  const gradeNum = getGradeNumber(level);
  const regionalPhaseLabel = region.phaseLabels[phaseKey];
  const displayLevelLabel = gradeNum !== null
    ? `${gradeNum === 0 ? 'Grade R' : `Grade ${gradeNum}`} (${regionalPhaseLabel.split('(')[0].trim()})`
    : regionalPhaseLabel;

  const matchedSubject = region.subjectsByPhase[phaseKey].find(
    (s) => s.name.toLowerCase() === disciplineName.toLowerCase()
  );
  const hoursSpec = getAnnualSubjectHours(
    gradeNum !== null ? ((gradeNum === 0 ? 'grade_r' : `grade_${gradeNum}`) as SadcGradeKey) : phaseKey,
    {
      name: disciplineName,
      category: matchedSubject?.category || inferSubjectCategory(disciplineName),
    },
    activeCode
  );
  const { annualHours, weeklyHours, weeksPerYear, termHours } = hoursSpec;
  const termCredits = Math.max(2, Math.round(termHours / 10));
  const resolvedCategory = matchedSubject?.category || inferSubjectCategory(disciplineName);
  const progressionNote = buildGradeProgressionNote(gradeNum, phaseKey);
  const termLabel = (idx: number) => `Term ${idx + 1} (Weeks ${idx * 10 + 1}–${(idx + 1) * 10})`;

  const phaseCoreTopics: Record<SchoolPhaseKey, string[]> = {
    grade_1_3: [
      `Term 1 · Foundational vocabulary, reading fluency & baseline checks`,
      `Term 2 · Number sense, grouping, everyday patterns & guided work`,
      `Term 3 · Observing, explaining, oral recall & practical tasks`,
      `Term 4 · ${region.name} Continuous Assessment Review & Year-End Readiness`,
    ],
    grade_4_6: [
      `Term 1 · Core concepts, main ideas & structured summaries`,
      `Term 2 · Applied practice, fractions/data tables & mid-year SBA`,
      `Term 3 · Fair tests, cause-and-effect, projects & written explanations`,
      `Term 4 · ${region.name} (${region.curriculumFramework.split('·')[0].trim()}) Term Review & Final Check`,
    ],
    grade_7_9: [
      `Term 1 · Concept foundations, source comparison & structured notes`,
      `Term 2 · Linear relationships, ratios, problem sets & mid-year exam`,
      `Term 3 · Competing explanations, investigations & practical portfolio`,
      `Term 4 · ${region.name} (${region.examBody.split('/')[0].trim()}) Progression & Controlled Exam Prep`,
    ],
    grade_10_12: [
      `Term 1 · Core syllabus theory, analytical modelling & SBA Task 1`,
      `Term 2 · Applied literacy, data interpretation, mid-year mock & feedback`,
      `Term 3 · Command words, extended investigations & Trial / Pre-Exam synthesis`,
      `Term 4 · ${region.exitQualification} Full Paper Revision & Rubric Alignment`,
    ],
  };

  const topics = phaseCoreTopics[phaseKey];

  const modules: CloneCourseModule[] = topics.map((topic, idx) => ({
    id: `${trackId}_m${idx + 1}`,
    code: `${activeCode}-${pre}-${discSlug.slice(0, 3).toUpperCase()}-T${idx + 1}`,
    title: `${disciplineName} — ${topic}`,
    credits: termCredits,
    studyHours: termHours,
    description:
      idx === 3
        ? `${termLabel(idx)} · ${termHours}h (${weeklyHours}h/wk). ${progressionNote} Aligned to ${region.name}'s ${region.curriculumFramework} (${standard.qualificationFramework}). ${standard.standardNote}`
        : `${termLabel(idx)} · ${termHours}h (${weeklyHours}h/wk of ${annualHours}h annual target). ${progressionNote}`,
    learningOutcomes:
      idx === 3
        ? [
            `Complete the ${annualHours}h annual curriculum plan (${weeklyHours}h/wk × ${weeksPerYear} weeks).`,
            `Apply the ${region.name} grading scale: ${standard.gradingScale}.`,
            `Balance ${standard.assessmentSplit.courseworkPct}% continuous coursework with ${standard.assessmentSplit.examPct}% exam readiness.`,
            `Meet the exit expectation toward ${region.exitQualification}.`,
          ]
        : [
            `Complete ${termHours} instructional & study hours for ${termLabel(idx)} in ${displayLevelLabel}.`,
            `Recall and apply core ${disciplineName} concepts accurately across guided and independent exercises.`,
            'Complete a practical/portfolio activity and timed revision check with step-by-step reasoning.',
          ],
    lessons: buildTermWeeklyLessons({
      trackId,
      termIdx: idx,
      termHours,
      annualHours,
      weeklyHours,
      weeksPerYear,
      disciplineName,
      category: resolvedCategory,
      phaseKey,
      gradeNum,
      region,
      standard,
      progressionNote,
    }),
  }));

  const foundationsQuestions: CloneMcqQuestion[] =
    phaseKey === 'grade_10_12'
      ? [
          {
            id: `${trackId}_q1`,
            question: isMaths
              ? 'For the straight line y equals 3 x plus 2, what is the gradient?'
              : 'Which statement accurately describes correlation and causation?',
            options: isMaths
              ? ['3', '2', '5', 'Negative 3']
              : [
                  'Correlation shows two variables move together, but does not by itself prove causation.',
                  'Correlation always proves one variable caused the other.',
                  'Causation means two events happened in the same year.',
                  'Data tables never have alternative explanations.',
                ],
            correctIndex: 0,
            explanation: isMaths
              ? 'The number multiplying x is the gradient (slope), which is 3.'
              : 'Always ask what other factor or coincidence could explain an observed pattern.',
            topicTag: 'Core Concept',
            difficulty: 'foundational',
            marks: 5,
          },
          {
            id: `${trackId}_q2`,
            question: 'What does the exam command word "explain" ask you to do?',
            options: [
              'Give reasons and show why something happens.',
              'Write a single word with no reasoning.',
              'List dates only.',
              'Copy the question back verbatim.',
            ],
            correctIndex: 0,
            explanation: '"Explain" asks for cause, mechanism, or reasoning — not merely naming a fact.',
            topicTag: 'Exam Skills',
            difficulty: 'foundational',
            marks: 5,
          },
          {
            id: `${trackId}_q3`,
            question:
              'An amount of 1000 grows at 10 percent compound interest per year for 2 years. What is the final value?',
            options: ['1210', '1200', '1100', '1020'],
            correctIndex: 0,
            explanation: 'Year 1 reaches 1100. Year 2 adds 10 percent of 1100 (110), giving 1210.',
            topicTag: 'Financial Literacy',
            difficulty: 'applied',
            marks: 5,
          },
          {
            id: `${trackId}_q4`,
            question: 'Which study method produces the strongest exam recall?',
            options: [
              'Active self-testing spaced over several days across mixed problem types.',
              'Highlighting every sentence the night before the exam.',
              'Re-reading notes once without checking answers.',
              'Memorising only the easiest chapter.',
            ],
            correctIndex: 0,
            explanation: 'Retrieval practice and spaced repetition build durable understanding.',
            topicTag: 'Study Strategy',
            difficulty: 'applied',
            marks: 5,
          },
        ]
      : [
          {
            id: `${trackId}_q1`,
            question: `In ${disciplineName} (${regionalPhaseLabel}), what should you do FIRST when solving a new question?`,
            options: [
              'Read carefully to find what is given and what the question asks.',
              'Guess the longest option immediately.',
              'Skip straight to the final line without reading.',
              'Assume the answer is always the same as the last question.',
            ],
            correctIndex: 0,
            explanation: 'Identifying the given information and the exact question avoids careless mistakes.',
            topicTag: 'Foundations',
            difficulty: 'foundational',
            marks: 5,
          },
          {
            id: `${trackId}_q2`,
            question: 'What is the difference between a verified fact and a claim?',
            options: [
              'A claim is a statement someone says is true; a verified fact is supported by checkable evidence.',
              'A claim is always false and a fact is always an opinion.',
              'They mean the exact same thing.',
              'Only long paragraphs can be claims.',
            ],
            correctIndex: 0,
            explanation: 'Checking the source and evidence shows whether a claim holds up.',
            topicTag: 'Evidence & Thinking',
            difficulty: 'foundational',
            marks: 5,
          },
          {
            id: `${trackId}_q3`,
            question: `Which habit helps you improve fastest in ${disciplineName}?`,
            options: [
              'Practise short problems from memory, check mistakes, and try again tomorrow.',
              'Hide mistakes and never ask questions.',
              'Wait until the night before a test to open the book.',
              'Copy answers without understanding the steps.',
            ],
            correctIndex: 0,
            explanation: 'Correcting mistakes calmly and practising regularly builds mastery.',
            topicTag: 'Study Habits',
            difficulty: 'foundational',
            marks: 5,
          },
          {
            id: `${trackId}_q4`,
            question: 'When a workbook asks you to "compare" two examples, what must your answer include?',
            options: [
              'Both how the examples are similar and how they are different.',
              'Only the title of the first example.',
              'A guess without reading either example.',
              'A single number with no label.',
            ],
            correctIndex: 0,
            explanation: 'Comparing always requires examining similarities and differences.',
            topicTag: 'Command Words',
            difficulty: 'applied',
            marks: 5,
          },
        ];

  const regionalQuestions: CloneMcqQuestion[] = [
    {
      id: `${trackId}_rq1`,
      question: `Under ${region.name}'s ${region.curriculumFramework}, which assessment split guides this practice track?`,
      options: [
        `${standard.assessmentSplit.courseworkPct}% continuous coursework/SBA and ${standard.assessmentSplit.examPct}% final examination.`,
        '100% attendance with no written tests or exams.',
        'Random grades assigned without rubrics.',
        'Only oral rumours without submitted work.',
      ],
      correctIndex: 0,
      explanation: `${region.name} (${region.examBody}) practice mapping uses ${standard.assessmentSplit.courseworkPct}% SBA / ${standard.assessmentSplit.examPct}% exam.`,
      topicTag: `${region.name} Standard`,
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_rq2`,
      question: `Which exit qualification does the ${region.name} upper-secondary curriculum prepare learners toward?`,
      options: [
        region.exitQualification,
        'An unrelated foreign driving permit.',
        'No qualification or formal assessment pathway.',
        'A social media follower badge.',
      ],
      correctIndex: 0,
      explanation: `${region.name}'s curriculum (${standard.qualificationFramework}) prepares learners toward ${region.exitQualification}.`,
      topicTag: 'Qualification Pathway',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_rq3`,
      question: `When answering a ${disciplineName} question referencing a local ${region.name} case study, what earns stronger rubric credit?`,
      options: [
        'Linking the core concept accurately to specific facts from the source text and showing step-by-step reasoning.',
        'Using vague slogans with zero factual connection.',
        'Ignoring the question prompt and writing off-topic.',
        'Copying headings without explaining their meaning.',
      ],
      correctIndex: 0,
      explanation: 'Clear concept application grounded in source facts scores consistently across SADC moderation rubrics.',
      topicTag: 'Applied Rubric',
      difficulty: 'applied',
      marks: 5,
    },
  ];

  const masteryQuestions: CloneMcqQuestion[] = [
    {
      id: `${trackId}_mq1`,
      question: `Before submitting a ${disciplineName} assessment in ${regionalPhaseLabel}, which self-check catches the most avoidable marks?`,
      options: [
        'Re-read each command word, verify units/labels/steps, and confirm every claim matches the source.',
        'Leave half the questions blank so checking is faster.',
        'Change correct answers randomly without reasoning.',
        'Skip checking spelling of key technical terms.',
      ],
      correctIndex: 0,
      explanation: 'Structured self-review catches missing units, incomplete reasoning, and misread command words.',
      topicTag: 'Exam Mastery',
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_mq2`,
      question: `If two sources in a ${disciplineName} project disagree on a figure or date, what is the strongest academic action?`,
      options: [
        'Note the disagreement explicitly, compare source reliability/dates, and check a primary record.',
        'Silently pick whichever number feels nicer.',
        'Average the two numbers blindly even if one is outdated.',
        'Delete both sources and make up an estimate.',
      ],
      correctIndex: 0,
      explanation: 'Acknowledging contradictions and checking primary provenance is core to high-band academic reasoning.',
      topicTag: 'Source Integrity',
      difficulty: 'advanced',
      marks: 5,
    },
    {
      id: `${trackId}_mq3`,
      question: `What distinguishes a Distinction-band (${standard.assessmentSplit.distinctionMarkPct}%+) response from a bare pass (${standard.assessmentSplit.passMarkPct}%)?`,
      options: [
        'Accurate concepts, clear justification, linked evidence, and awareness of limits or counter-examples.',
        'Simply writing the longest paragraph with repeated sentences.',
        'Using complicated words incorrectly.',
        'Leaving out steps so the marker must guess your method.',
      ],
      correctIndex: 0,
      explanation: `High-band answers in ${standard.gradingScale} demonstrate precision, justification, and critical clarity.`,
      topicTag: 'Grading Standards',
      difficulty: 'advanced',
      marks: 5,
    },
  ];

  const written: CloneWrittenQuestion[] = [
    {
      id: `${trackId}_w1`,
      prompt: `In your own words, explain one key idea you studied in ${disciplineName} at the ${regionalPhaseLabel} level and give one realistic ${region.name} or everyday example.`,
      marks: 15,
      suggestedMinutes: 10,
      rubricPoints: [
        'States the core idea clearly and accurately.',
        'Connects the idea to a realistic, concrete example.',
        'Uses complete sentences and checks spelling/clarity.',
      ],
      modelAnswerOutline: `Define the concept simply first, explain how it works or why it matters in ${disciplineName}, and finish with one clear everyday example grounded in ${region.name} or your community.`,
    },
    {
      id: `${trackId}_w2`,
      prompt: `Describe one common misconception in ${disciplineName} and show how checking evidence or working step-by-step corrects it.`,
      marks: 10,
      suggestedMinutes: 8,
      rubricPoints: [
        'Identifies a realistic misconception or mistake.',
        'Shows the accurate method or evidence check.',
        'Explains briefly why the corrected answer holds up.',
      ],
      modelAnswerOutline: `Name the typical error, contrast it with the correct reasoning step by step, and explain what quick check catches it in an exam.`,
    },
  ];

  const combinedExamMcq = [...foundationsQuestions, ...regionalQuestions.slice(0, 2), ...masteryQuestions.slice(0, 2)];
  const totalCredits = modules.reduce((s, m) => s + m.credits, 0);
  const totalStudyHours = modules.reduce((s, m) => s + m.studyHours, 0);

  return {
    id: trackId,
    toolOrigin: 'andre_tutor',
    level,
    disciplineId: discSlug,
    disciplineName,
    facultyName: `${region.name} · ${displayLevelLabel}`,
    badge: `${activeCode} · ${annualHours}h/yr (${weeklyHours}h/wk)`,
    programTitle: `${displayLevelLabel} · ${disciplineName}`,
    subtitle: `${region.name} (${region.examBody}) · ${annualHours}h/year (${weeklyHours}h/wk × ${weeksPerYear} wks) · ${standard.gradingScale}`,
    cloneNotice: `${PRACTICE_CLONE_DISCLAIMER} Regional mapping follows ${region.name}'s ${region.curriculumFramework}.`,
    totalCredits,
    totalStudyHours,
    annualHoursTarget: annualHours,
    weeklyHoursTarget: weeklyHours,
    weeksPerYear,
    modules,
    tests: [
      {
        id: `${trackId}_test_1`,
        title: `Term 1 Test · ${disciplineName} Core Foundations`,
        durationMinutes: Math.max(15, Math.round(meta.examDurationMinutes * 0.5)),
        passMarkPct: standard.assessmentSplit.passMarkPct,
        instructions: `Core concept check for ${displayLevelLabel} aligned to ${region.name} (${standard.assessmentSplit.passMarkPct}% pass benchmark).`,
        questions: foundationsQuestions,
      },
      {
        id: `${trackId}_test_2`,
        title: `Term 2 Test · ${region.name} Standard & Applied Practice`,
        durationMinutes: Math.max(15, Math.round(meta.examDurationMinutes * 0.5)),
        passMarkPct: standard.assessmentSplit.passMarkPct,
        instructions: `Covers ${region.curriculumFramework} expectations, assessment split, and applied rubric skills.`,
        questions: regionalQuestions,
      },
      {
        id: `${trackId}_test_3`,
        title: `Term 3 Test · Pre-Exam Mastery & Verification`,
        durationMinutes: Math.max(20, Math.round(meta.examDurationMinutes * 0.6)),
        passMarkPct: standard.assessmentSplit.passMarkPct,
        instructions: `Tests exam command words, handling contradicting sources, and ${standard.assessmentSplit.distinctionMarkPct}%+ distinction habits.`,
        questions: masteryQuestions,
      },
      {
        id: `${trackId}_test_4`,
        title: `Term 4 Readiness Check · Full-Year Synthesis`,
        durationMinutes: Math.max(20, Math.round(meta.examDurationMinutes * 0.7)),
        passMarkPct: standard.assessmentSplit.passMarkPct,
        instructions: `End-of-year synthesis check confirming readiness across all ${annualHours} annual hours before sitting the mock exam.`,
        questions: [...foundationsQuestions.slice(0, 2), ...regionalQuestions.slice(0, 1), ...masteryQuestions.slice(0, 2)],
      },
    ],
    examination: {
      id: `${trackId}_exam`,
      code: `${activeCode}-${pre}-${discSlug.slice(0, 3).toUpperCase()}-EXAM`,
      title: `${region.name} ${displayLevelLabel} ${disciplineName} Practice Examination`,
      durationMinutes: meta.examDurationMinutes,
      totalMarks: combinedExamMcq.reduce((s, q) => s + q.marks, 0) + written.reduce((s, w) => s + w.marks, 0),
      passMarkPct: standard.assessmentSplit.passMarkPct,
      distinctionMarkPct: standard.assessmentSplit.distinctionMarkPct,
      instructions: `Aligned to ${region.examBody} (${standard.assessmentSplit.courseworkPct}% SBA / ${standard.assessmentSplit.examPct}% Exam). Complete Section A (auto-graded) and Section B (rubric self-assessment).`,
      sectionAWeightPct: 50,
      sectionBWeightPct: 50,
      sectionA: combinedExamMcq,
      sectionB: written,
    },
    professionRequirements: buildProfessionRequirementsForDomain(level, disciplineName, 'school'),
    regionalCountryCode: activeCode,
    regionalFrameworkLabel: `${region.name} · ${region.curriculumFramework}`,
    regionalGradingScale: standard.gradingScale,
  };
}

function mergeAutonomousIntoTrack(
  track: AcademyCloneTrack,
  departmentId?: string
): AcademyCloneTrack {
  try {
    const extras = getSynthesizedItemsForTrack({
      tool: track.toolOrigin,
      level: track.level,
      departmentId,
      disciplineName: track.disciplineName,
    });
    if (extras.length === 0) return track;

    const existingModIds = new Set(track.modules.map((m) => m.id));
    const modules = [...track.modules];
    const extraMcqs: CloneMcqQuestion[] = [];
    const extraWritten: CloneWrittenQuestion[] = [];

    for (const item of extras) {
      if (!existingModIds.has(item.module.id)) {
        existingModIds.add(item.module.id);
        modules.push({
          ...item.module,
          autoItemId: item.id,
          sourceKind: item.sourceKind,
          sourceLabel: item.sourceLabel,
          sourceUrl: item.sourceUrl,
          readingAnalysis: item.readingAnalysis,
        });
      }
      for (const q of item.mcqQuestions) {
        extraMcqs.push({
          ...q,
          autoItemId: item.id,
          sourceKind: item.sourceKind,
          sourceLabel: item.sourceLabel,
          sourceUrl: item.sourceUrl,
        });
      }
      for (const w of item.writtenQuestions) {
        extraWritten.push({
          ...w,
          autoItemId: item.id,
          sourceKind: item.sourceKind,
          sourceLabel: item.sourceLabel,
          sourceUrl: item.sourceUrl,
        });
      }
    }

    const baseTest = track.tests[0];
    const tests = baseTest
      ? [
          {
            ...baseTest,
            questions: [
              ...baseTest.questions,
              ...extraMcqs.filter((q) => !baseTest.questions.some((b) => b.id === q.id)),
            ],
          },
          ...track.tests.slice(1),
        ]
      : track.tests;

    const sectionA = [
      ...track.examination.sectionA,
      ...extraMcqs.filter((q) => !track.examination.sectionA.some((b) => b.id === q.id)),
    ];
    const sectionB = [
      ...track.examination.sectionB,
      ...extraWritten.filter((w) => !track.examination.sectionB.some((b) => b.id === w.id)),
    ];
    const totalMarks =
      sectionA.reduce((s, q) => s + q.marks, 0) + sectionB.reduce((s, w) => s + w.marks, 0);

    return {
      ...track,
      totalCredits: modules.reduce((s, m) => s + m.credits, 0),
      totalStudyHours: modules.reduce((s, m) => s + m.studyHours, 0),
      modules,
      tests,
      examination: {
        ...track.examination,
        sectionA,
        sectionB,
        totalMarks,
      },
    };
  } catch {
    return track;
  }
}

export function buildCloneTrackForDepartment(
  dept: DepartmentDiscipline,
  level: StudyLevelKey,
  domain: FacultyCategory['domain'] = 'business_sports',
  toolOrigin: EducationalToolKey = 'university_faculties'
): AcademyCloneTrack {
  if (dept.id === 'dept_sport_business_management' && !level.startsWith('grade_')) {
    return mergeAutonomousIntoTrack(buildSportBusinessTrack(level), dept.id);
  }
  if (level.startsWith('grade_')) {
    return mergeAutonomousIntoTrack(buildSchoolTrack(level, dept.name), dept.id);
  }

  const meta = getStudyLevelMeta(level);
  const pre = levelPrefix(level);
  const { modCredits, studyHours } = creditScaleForLevel(level);
  const codeBase = dept.name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'DISC';
  const trackId = `clone_${level}_${dept.id}`;
  const topics =
    dept.keyTopics && dept.keyTopics.length >= 4
      ? dept.keyTopics.slice(0, 4)
      : [
          ...(dept.keyTopics || [
            `Foundations & Theory of ${dept.name}`,
            `Applied Methods & Evidence Evaluation in ${dept.name}`,
            `Governance, Ethics & Practice in ${dept.name}`,
          ]),
          `Research Integrity, Counter-Evidence & Regional Context in ${dept.name}`,
        ].slice(0, 4);

  const activeRegionCode = loadSelectedSadcCountryCode();
  const activeRegion = getSadcCountry(activeRegionCode);
  const activeRegionStd = getSadcEducationStandard(activeRegionCode);

  const modules: CloneCourseModule[] = topics.map((topic, idx) => ({
    id: `${trackId}_m${idx + 1}`,
    code: `${pre}-${codeBase}-${(idx + 1) * 100 + 1}`,
    title: topic,
    credits: modCredits,
    studyHours,
    description:
      idx === 0
        ? dept.description
        : idx === 3
          ? `Capstone research-integrity module aligning ${dept.name} with ${activeRegionStd.qualificationFramework} and independent peer-reviewed verification.`
          : `Core ${meta.shortLabel} module examining ${topic} with primary-source rigour and applied decision criteria.`,
    learningOutcomes: [
      `Define the core terminology, scope, and assumptions of ${topic}.`,
      `Evaluate competing interpretations or empirical evidence within ${dept.name}.`,
      `Produce a defensible ${level === 'doctoral' ? 'original theoretical' : level === 'masters' ? 'executive' : 'structured'} analysis.`,
    ],
    lessons: [
      {
        id: `${trackId}_m${idx + 1}_l1`,
        title: `Principles & Frameworks: ${topic}`,
        durationMinutes: level === 'doctoral' ? 40 : 25,
        objective: `Map the foundational principles and primary evidence sources in ${topic}.`,
        keyPoints: [
          `Primary records and peer-reviewed studies anchor claims inside ${dept.name}.`,
          `Always distinguish documented observations from inference or competing hypotheses.`,
          `Identify the boundary conditions where a model or framework fails to apply.`,
          ...(idx === 3
            ? [`Regional standard context: ${activeRegion.name} (${activeRegionStd.qualificationFramework}).`]
            : []),
        ],
        summary: `Strong performance in ${topic} depends on precise definitions, verified sources, and explicit assumptions.`,
      },
      {
        id: `${trackId}_m${idx + 1}_l2`,
        title: `Applied Case Workshop & Verification`,
        durationMinutes: level === 'doctoral' ? 35 : 20,
        objective: `Practise structured evaluation of a real-world ${dept.name} scenario.`,
        keyPoints: [
          'Document chronology, actors, constraints, and measurable outcomes.',
          'Seek counter-evidence and alternative explanations before concluding.',
          'Align recommendations with ethical and regulatory standards.',
        ],
        summary: `Case application connects theory in ${dept.name} to defensible professional judgment.`,
      },
    ],
  }));

  const mcq: CloneMcqQuestion[] = [
    {
      id: `${trackId}_q1`,
      question: `At the ${meta.shortLabel} level in ${dept.name}, which standard best supports a factual claim?`,
      options: [
        'Primary records or independent peer-reviewed sources checked against counter-evidence.',
        'Repeated copies of the same unattributed press release.',
        'Plausible intent assumed from co-appearance alone.',
        'A single undated headline without supporting text.',
      ],
      correctIndex: 0,
      explanation: 'Independent primary and peer-reviewed sources evaluated alongside counter-evidence give reliable justification.',
      topicTag: topics[0],
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_q2`,
      question: `When evaluating "${topics[0]}" in ${dept.name}, what makes an analysis defensible?`,
      options: [
        'Explicitly stated assumptions, scope limits, and evidence that would falsify the conclusion.',
        'Omitting any contradictory findings to keep the narrative simple.',
        'Treating correlation as automatic proof of causation.',
        'Relying exclusively on authority rather than verifiable data.',
      ],
      correctIndex: 0,
      explanation: 'Falsifiability, clear boundaries, and transparent assumptions are hallmarks of rigorous academic work.',
      topicTag: topics[0],
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_q3`,
      question: `Which practice is essential to ethical professional conduct in ${dept.name}?`,
      options: [
        'Disclosing conflicts of interest, respecting source provenance, and distinguishing fact from inference.',
        'Presenting synthetic illustrations as original photographs.',
        'Modifying raw records to fit a preferred conclusion.',
        'Skipping peer review or independent verification.',
      ],
      correctIndex: 0,
      explanation: 'Transparency, provenance integrity, and conflict-of-interest disclosure underpin professional trust.',
      topicTag: 'Ethics & Standards',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_q4`,
      question: `How does ${meta.label} work differ most from earlier introductory study?`,
      options: [
        `Greater demand for critical synthesis, independent evidence testing, and structured defence (${meta.assessmentRatio}).`,
        'Removing all citations and relying on memory alone.',
        'Accepting the first search result without verification.',
        'Avoiding practical or analytical problem solving.',
      ],
      correctIndex: 0,
      explanation: `Progression to ${meta.shortLabel} raises expectations for independent critical reasoning and formal moderation.`,
      topicTag: 'Level Competency',
      difficulty: level === 'doctoral' || level === 'masters' ? 'advanced' : 'applied',
      marks: 5,
    },
  ];

  const methodsMcq: CloneMcqQuestion[] = [
    {
      id: `${trackId}_mq1`,
      question: `Three websites publish the exact same syndicated summary of a ${dept.name} report. How many independent sources do you have?`,
      options: [
        'One publication identity — syndicated copies do not multiply independent corroboration.',
        'Three independent sources because the URLs differ.',
        'Six sources if printed twice.',
        'Automatic full proof with zero counter-checks needed.',
      ],
      correctIndex: 0,
      explanation: 'Always identify the original publication identity before counting independent corroborating sources.',
      topicTag: 'Deduplication',
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_mq2`,
      question: `In ${dept.name} literature review, which record carries the strongest source depth?`,
      options: [
        'Full peer-reviewed paper or primary record verified directly against raw text/data.',
        'An anonymous headline snippet without publisher or date.',
        'An undated opinion blog repeating a rumour.',
        'A truncated search engine preview.',
      ],
      correctIndex: 0,
      explanation: 'Source depth scales from headline → snippet → abstract → full verified text / primary record.',
      topicTag: 'Source Depth',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_mq3`,
      question: `Why must a ${meta.shortLabel} study in ${dept.name} define a disproof / kill condition?`,
      options: [
        'To specify transparently what observable evidence would overturn the working hypothesis.',
        'To prevent anyone from ever reviewing the findings.',
        'To guarantee the hypothesis is automatically correct.',
        'To replace citations with personal opinion.',
      ],
      correctIndex: 0,
      explanation: 'Explicit falsification criteria protect academic integrity and prevent confirmation bias.',
      topicTag: 'Falsification',
      difficulty: 'advanced',
      marks: 5,
    },
  ];

  const appliedMcq: CloneMcqQuestion[] = [
    {
      id: `${trackId}_aq1`,
      question: `When adapting a global ${dept.name} framework to a regional context (${activeRegion.name}), what should you check first?`,
      options: [
        'Local statutes, institutional capacity, data availability, and empirical fit to the region.',
        'Assume foreign parameters apply identically with zero adjustment.',
        'Ignore local stakeholders and regulatory bodies.',
        'Remove all quantitative evidence to save time.',
      ],
      correctIndex: 0,
      explanation: 'Regional validity requires checking institutional, regulatory, and empirical differences before applying models.',
      topicTag: 'Regional Validity',
      difficulty: 'applied',
      marks: 5,
    },
    {
      id: `${trackId}_aq2`,
      question: `A colleague proposes a recommendation for "${topics[1] || dept.name}" citing only one supporting case and ignoring two counter-cases. What is the correct review action?`,
      options: [
        'Hold approval until the counter-evidence is documented, weighed, and addressed explicitly.',
        'Approve immediately because the wording sounds confident.',
        'Delete the two counter-cases from the archive.',
        'Rename the single case to sound like multiple studies.',
      ],
      correctIndex: 0,
      explanation: 'Adjudicating counter-evidence explicitly is mandatory before approving substantive claims.',
      topicTag: 'Counter-Evidence',
      difficulty: 'advanced',
      marks: 5,
    },
    {
      id: `${trackId}_aq3`,
      question: `Which deliverable best demonstrates applied mastery of "${topics[2] || dept.name}"?`,
      options: [
        'A cited briefing separating documented facts from assumptions, with measurable outcomes and ethical checks.',
        'An unsourced slide deck filled with slogans.',
        'A copy-pasted Wikipedia introduction.',
        'A list of buzzwords with no evaluation rubric.',
      ],
      correctIndex: 0,
      explanation: 'Applied mastery pairs verified evidence with transparent assumptions, metrics, and ethics.',
      topicTag: 'Applied Practice',
      difficulty: 'applied',
      marks: 5,
    },
  ];

  const written: CloneWrittenQuestion[] = [
    {
      id: `${trackId}_w1`,
      prompt: `Critically evaluate a central problem in "${topics[0]}" (${dept.name}). State the key evidence required, one alternative explanation, and what would disprove your main hypothesis.`,
      marks: 20,
      suggestedMinutes: 15,
      rubricPoints: [
        'Defines the core problem and scope accurately.',
        'Identifies primary or peer-reviewed evidence needed to test claims.',
        'Steel-mans at least one alternative non-coordinated explanation.',
        'States an explicit disproof / falsification condition.',
      ],
      modelAnswerOutline: `Frame the ${dept.name} problem neutrally, cite the verifiable record types required, compare competing mechanisms honestly, and declare what specific finding would overturn your conclusion.`,
    },
    {
      id: `${trackId}_w2`,
      prompt: `Outline a professional compliance and implementation plan for "${topics[1] || dept.name}" appropriate for the ${meta.shortLabel} level.`,
      marks: 15,
      suggestedMinutes: 12,
      rubricPoints: [
        'Matches scope and depth to the chosen study level.',
        'Includes measurable success indicators and risk controls.',
        'Integrates relevant ethical and regulatory obligations.',
      ],
      modelAnswerOutline: `Define objectives, resources, milestones, independent verification checkpoints, risk mitigation, and ethical governance rules aligned with ${dept.name}.`,
    },
  ];

  const totalCredits = modules.reduce((s, m) => s + m.credits, 0);
  const totalStudyHours = modules.reduce((s, m) => s + m.studyHours, 0);

  return mergeAutonomousIntoTrack(
    {
      id: trackId,
      toolOrigin,
      level,
      disciplineId: dept.id,
      disciplineName: dept.name,
      facultyName: dept.facultyName,
      badge: dept.badge || `${meta.shortLabel} Clone Track`,
      programTitle: levelDegreeTitle(level, dept.name),
      subtitle: `${meta.label} · ${meta.creditEquivalent} · 4 modules, 3 tests, timed exam & progression requirements.`,
      cloneNotice: PRACTICE_CLONE_DISCLAIMER,
      totalCredits,
      totalStudyHours,
      modules,
      tests: [
        {
          id: `${trackId}_test_1`,
          title: `Test 1 · ${dept.name} Foundations (${meta.shortLabel})`,
          durationMinutes: 12,
          passMarkPct: meta.passMarkPct,
          instructions: 'Core theory, ethics, and academic claim evaluation. Instant explanations included.',
          questions: mcq,
        },
        {
          id: `${trackId}_test_2`,
          title: `Test 2 · Methodology & Evidence Verification`,
          durationMinutes: 10,
          passMarkPct: meta.passMarkPct,
          instructions: 'Tests deduplication, source depth, and falsification discipline.',
          questions: methodsMcq,
        },
        {
          id: `${trackId}_test_3`,
          title: `Test 3 · Applied & Regional Standards`,
          durationMinutes: 12,
          passMarkPct: meta.passMarkPct,
          instructions: `Tests applying ${dept.name} rigorously within ${activeRegion.name} / regional contexts.`,
          questions: appliedMcq,
        },
      ],
      examination: {
        id: `${trackId}_exam`,
        code: `${pre}-${codeBase}-EXAM`,
        title: `${meta.shortLabel} ${dept.name} Mock Final Examination`,
        durationMinutes: meta.examDurationMinutes,
        totalMarks:
          [...mcq, ...methodsMcq.slice(0, 2)].reduce((s, q) => s + q.marks, 0) +
          written.reduce((s, w) => s + w.marks, 0),
        passMarkPct: meta.passMarkPct,
        distinctionMarkPct: meta.distinctionMarkPct,
        instructions:
          'Section A is auto-graded (multiple choice). Section B is structured written response scored honestly against the rubric memo.',
        sectionAWeightPct: 40,
        sectionBWeightPct: 60,
        sectionA: [...mcq, ...methodsMcq.slice(0, 2)],
        sectionB: written,
      },
      professionRequirements: buildProfessionRequirementsForDomain(level, dept.name, domain),
      regionalCountryCode: activeRegionCode,
      regionalFrameworkLabel: `${activeRegion.name} · ${activeRegionStd.qualificationFramework}`,
      regionalGradingScale: activeRegionStd.gradingScale,
    },
    dept.id
  );
}

export function buildCloneTrackForAdreDiscipline(
  disciplineName: string,
  level: StudyLevelKey,
  countryCodeOverride?: string
): AcademyCloneTrack {
  if (level.startsWith('grade_')) {
    return mergeAutonomousIntoTrack(
      buildSchoolTrack(level, disciplineName, countryCodeOverride),
      disciplineName.toLowerCase().includes('sport business')
        ? 'dept_sport_business_management'
        : undefined
    );
  }
  if (disciplineName.toLowerCase().includes('sport business')) {
    return mergeAutonomousIntoTrack(
      buildSportBusinessTrack(level),
      'dept_sport_business_management'
    );
  }

  // Try matching an existing university faculty department first for richer topics
  const faculties = getMergedGlobalFaculties();
  const q = disciplineName.toLowerCase();
  for (const fac of faculties) {
    const dept = fac.departments.find(
      (d) =>
        d.name.toLowerCase().includes(q.split(' ')[0]) ||
        d.description.toLowerCase().includes(q.split(' ')[0])
    );
    if (dept) {
      return buildCloneTrackForDepartment(
        { ...dept, name: disciplineName, id: `adre_${disciplineName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}` },
        level,
        fac.domain,
        'andre_tutor'
      );
    }
  }

  const fakeDept: DepartmentDiscipline = {
    id: `adre_${disciplineName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name: disciplineName,
    facultyId: 'adre_core',
    facultyName: 'ADRE Academic Tutor Track',
    collegeName: 'Adaptive Study Curriculum',
    description: `Structured curriculum covering core theory, problem solving, evidence standards, and ethics in ${disciplineName}.`,
    keyTopics: [
      `Core Foundations of ${disciplineName}`,
      `Applied Analysis & Problem Solving in ${disciplineName}`,
      `Ethics, Verification & Professional Practice`,
    ],
    searchQuery: disciplineName,
    recommendedLevel:
      level === 'honours' || level === 'masters' || level === 'doctoral' ? level : 'undergraduate',
  };

  return buildCloneTrackForDepartment(fakeDept, level, 'social_sciences', 'andre_tutor');
}

export function buildInvestigationAcademyTrack(level: StudyLevelKey): AcademyCloneTrack {
  const meta = getStudyLevelMeta(level);
  const pre = levelPrefix(level);
  const { modCredits, studyHours } = creditScaleForLevel(level);
  const trackId = `clone_${level}_scav_investigation_academy`;

  const modules: CloneCourseModule[] = [
    {
      id: `${trackId}_m1`,
      code: `${pre}-SCAV-101`,
      title: 'Evidence Grading, Provenance & Deduplication',
      credits: modCredits,
      studyHours,
      description: 'Core SCAV 8 / SCAV 10 discipline for verifying quotes, identifying independent publication identities, and grading evidence 1–7.',
      learningOutcomes: [
        'Verify verbatim quotes against original supplied documents.',
        'Deduplicate syndicated press releases into a single publication identity.',
        'Apply the mechanical 1–7 evidence grade formula honestly.',
      ],
      lessons: [
        {
          id: `${trackId}_m1_l1`,
          title: 'Publication Identity vs Website Host',
          durationMinutes: 15,
          objective: 'Stop counting republished wire copies as independent corroboration.',
          keyPoints: [
            'Four websites reposting the same wire release equal ONE independent publication identity.',
            'Always trace back to DOI, primary filing, or canonical URL.',
            'Co-appearance in a document does not prove a directional relationship.',
          ],
          summary: 'True corroboration requires distinct original publication identities.',
        },
        {
          id: `${trackId}_m1_l2`,
          title: 'The Squeeze Through Causal Test',
          durationMinutes: 20,
          objective: 'Document every link in an alleged influence chain without speculation.',
          keyPoints: [
            'Link 1: actor and documented stated interest.',
            'Link 2: documented contact, request, or lobbying filing.',
            'Link 3: date entering decision process and final policy text comparison.',
          ],
          summary: 'Plausible benefit or similar wording alone is not evidence of influence.',
        },
      ],
    },
    {
      id: `${trackId}_m2`,
      code: `${pre}-SCAV-202`,
      title: 'Counter-Evidence, Falsification & Unbiased Reporting',
      credits: modCredits,
      studyHours,
      description: 'Apply WIT structural challenge rules, alternative explanations, and explicit kill conditions before publishing conclusions.',
      learningOutcomes: [
        'Write falsifiable kill conditions that would disprove a working hypothesis.',
        'Adjudicate counter-evidence transparently before approving any relationship.',
        'Distinguish documented fact, inference, and speculation in final reports.',
      ],
      lessons: [
        {
          id: `${trackId}_m2_l1`,
          title: 'Writing Honest Kill Conditions',
          durationMinutes: 15,
          objective: 'Define what verifiable evidence would overturn your hypothesis.',
          keyPoints: [
            'Every hypothesis must declare what primary record would disprove it.',
            'Steel-man the strongest non-coordinated alternative explanation.',
            'Label synthetic illustrations clearly as non-evidence.',
          ],
          summary: 'Rigorous investigation tests its own assumptions hardest.',
        },
      ],
    },
  ];

  const mcq: CloneMcqQuestion[] = [
    {
      id: `${trackId}_q1`,
      question: 'Four news sites republish the exact same wire press release. How many independent sources is that?',
      options: ['1 independent publication identity', '4 independent sources', '8 sources', '2 sources per headline'],
      correctIndex: 0,
      explanation: 'Syndicated reprints share one underlying publication identity and must not inflate evidence grades.',
      topicTag: 'Deduplication',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_q2`,
      question: 'When is a synthetic or AI-generated image permitted to be cited as factual proof of a real-world event?',
      options: [
        'Never — synthetic visuals must always be labeled non-evidence.',
        'Whenever it looks realistic enough.',
        'Only if placed inside a final report appendix.',
        'When the original photograph is unavailable.',
      ],
      correctIndex: 0,
      explanation: 'Evidence integrity strictly separates synthetic illustrations from verified primary photographs.',
      topicTag: 'Integrity',
      difficulty: 'foundational',
      marks: 5,
    },
    {
      id: `${trackId}_q3`,
      question: 'What is required before approving a proposed relationship edge in the evidence ledger?',
      options: [
        'Supporting verbatim quote with both endpoints AND explicit adjudication of counter-evidence.',
        'Shared membership or attendance at the same event.',
        'A plausible beneficiary assumption.',
        'An automated AI confidence score alone.',
      ],
      correctIndex: 0,
      explanation: 'Human review verifies verbatim quotes, endpoints, and counter-evidence adjudication.',
      topicTag: 'Verification Rules',
      difficulty: 'applied',
      marks: 5,
    },
  ];

  const written: CloneWrittenQuestion[] = [
    {
      id: `${trackId}_w1`,
      prompt: 'State one research hypothesis, list two primary record types needed to test it, and write one clear kill condition that would disprove it.',
      marks: 15,
      suggestedMinutes: 10,
      rubricPoints: [
        'Hypothesis is neutral and non-accusatory.',
        'Cites concrete primary records (e.g. regulatory filings, statutes, transcripts).',
        'States an explicit, checkable disproof condition.',
      ],
      modelAnswerOutline: 'Frame neutrally (WHO/WHAT/WHEN/HOW), specify primary documentary sources, and name the exact finding that would falsify the link.',
    },
  ];

  return mergeAutonomousIntoTrack({
    id: trackId,
    toolOrigin: 'scav_investigation_academy',
    level,
    disciplineId: 'scav_investigation_academy',
    disciplineName: 'SCAVENGER Evidence & Research Methods',
    facultyName: 'SCAVENGER / PANOPTIC / WIT Academy',
    badge: 'App Tool Clone Track',
    programTitle: levelDegreeTitle(level, 'Evidence Verification & Research Methods'),
    subtitle: `${meta.label} · ${meta.creditEquivalent} · Practice courses, tests, mock exam & researcher requirements.`,
    cloneNotice: PRACTICE_CLONE_DISCLAIMER,
    totalCredits: modules.reduce((s, m) => s + m.credits, 0),
    totalStudyHours: modules.reduce((s, m) => s + m.studyHours, 0),
    modules,
    tests: [
      {
        id: `${trackId}_test_1`,
        title: 'Evidence Integrity & Squeeze Through Test',
        durationMinutes: 8,
        passMarkPct: meta.passMarkPct,
        instructions: 'Core competency check on provenance, deduplication, and non-evidence rules.',
        questions: mcq,
      },
    ],
    examination: {
      id: `${trackId}_exam`,
      code: `${pre}-SCAV-EXAM`,
      title: `${meta.shortLabel} Evidence & Research Methods Mock Exam`,
      durationMinutes: Math.max(20, meta.examDurationMinutes - 10),
      totalMarks: 30,
      passMarkPct: meta.passMarkPct,
      distinctionMarkPct: meta.distinctionMarkPct,
      instructions: 'Complete Section A and draft a neutral hypothesis + kill condition in Section B.',
      sectionAWeightPct: 50,
      sectionBWeightPct: 50,
      sectionA: mcq,
      sectionB: written,
    },
    professionRequirements: buildProfessionRequirementsForDomain(
      level,
      'Evidence Verification & Investigative Research',
      'humanities'
    ),
  });
}

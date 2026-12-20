import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Flag,
  GraduationCap,
  HelpCircle,
  History,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  flagCurriculumItem,
  reallocateCurriculumItem,
  reclassifyAllStoredItems,
  runAutonomousCurriculumSync,
} from '../lib/autonomousCurriculumEngine.ts';
import { loadLocalEvolutionState } from '../lib/selfLearningEngine.ts';
import { formatRegionalGradeBand } from '../data/sadcSchoolCurricula.ts';
import { loadAdreStudioSnapshot } from '../lib/adreDb.ts';
import {
  ADRE_DISCIPLINE_OPTIONS,
  GRADE_STUDY_LEVELS,
  PRACTICE_CLONE_DISCLAIMER,
  STUDY_LEVELS,
  buildCloneTrackForAdreDiscipline,
  buildCloneTrackForDepartment,
  buildInvestigationAcademyTrack,
  computeGradeBand,
  getStudyLevelMeta,
  loadAcademyProgress,
  saveAcademyProgress,
  type AcademyCloneTrack,
  type AcademyExamAttempt,
  type AcademyProgressState,
  type AcademyTestAttempt,
  type CloneExamination,
  type CloneTest,
  type EducationalToolKey,
  type StudyLevelKey,
} from '../data/educationAcademy.ts';
import { getMergedGlobalFaculties } from '../data/universityFaculties.ts';
import { InteractiveClassSession } from './InteractiveClassSession.tsx';

function formatStudyDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export type AcademyInnerTab = 'courses' | 'tests' | 'exams' | 'profession';

export interface AcademyCloneWorkbenchProps {
  defaultTool?: EducationalToolKey;
  defaultLevel?: StudyLevelKey;
  defaultDepartmentId?: string;
  defaultDisciplineName?: string;
  countryCode?: string;
  levelGroupFilter?: 'all' | 'school' | 'higher_ed' | 'lifelong';
  lockedTool?: boolean;
  lockedDiscipline?: boolean;
  compact?: boolean;
  initialInnerTab?: AcademyInnerTab;
  title?: string;
  subtitle?: string;
  onAskTutor?: (prompt: string) => void;
  onRecordAuditNote?: (note: string) => void;
}

const TOOL_LABELS: Record<EducationalToolKey, { label: string; short: string; desc: string }> = {
  university_faculties: {
    label: 'University & College Faculties',
    short: 'University / School',
    desc: 'All 12 global faculties, 80+ departments, custom faculties & school tracks',
  },
  andre_tutor: {
    label: 'ADRE · Andre Tutor',
    short: 'Andre Tutor',
    desc: 'All ADRE disciplines & school-to-continuing study levels',
  },
  scav_investigation_academy: {
    label: 'SCAVENGER Investigation Academy',
    short: 'Investigation Academy',
    desc: 'SCAV evidence grading, provenance, chronology & WIT falsification',
  },
};

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AcademyCloneWorkbench: React.FC<AcademyCloneWorkbenchProps> = ({
  defaultTool = 'university_faculties',
  defaultLevel = 'undergraduate',
  defaultDepartmentId = '',
  defaultDisciplineName = 'Mathematics',
  countryCode,
  levelGroupFilter = 'all',
  lockedTool = false,
  lockedDiscipline = false,
  compact = false,
  initialInnerTab = 'courses',
  title,
  subtitle,
  onAskTutor,
  onRecordAuditNote,
}) => {
  const allowedLevels = useMemo(() => {
    if (levelGroupFilter === 'school') {
      return [...GRADE_STUDY_LEVELS, ...STUDY_LEVELS.filter((l) => l.group === 'school')];
    }
    if (levelGroupFilter === 'all') {
      return [...GRADE_STUDY_LEVELS, ...STUDY_LEVELS];
    }
    return STUDY_LEVELS.filter((l) => l.group === levelGroupFilter);
  }, [levelGroupFilter]);

  const coerceLevel = (lvl: StudyLevelKey): StudyLevelKey => {
    if (allowedLevels.some((l) => l.key === lvl)) return lvl;
    return allowedLevels[allowedLevels.length - 1]?.key || 'undergraduate';
  };

  const [tool, setTool] = useState<EducationalToolKey>(defaultTool);
  const [level, setLevel] = useState<StudyLevelKey>(() => coerceLevel(defaultLevel));
  const [departmentId, setDepartmentId] = useState<string>(defaultDepartmentId);
  const [disciplineName, setDisciplineName] = useState<string>(defaultDisciplineName);
  const [innerTab, setInnerTab] = useState<AcademyInnerTab>(initialInnerTab);

  // Sync external prop updates cleanly
  useEffect(() => {
    setTool(defaultTool);
  }, [defaultTool]);

  useEffect(() => {
    setLevel(coerceLevel(defaultLevel));
  }, [defaultLevel, levelGroupFilter]);

  useEffect(() => {
    if (defaultDepartmentId) setDepartmentId(defaultDepartmentId);
  }, [defaultDepartmentId]);

  useEffect(() => {
    if (defaultDisciplineName) setDisciplineName(defaultDisciplineName);
  }, [defaultDisciplineName]);

  // Persisted progress
  const [progress, setProgress] = useState<AcademyProgressState>(() => loadAcademyProgress());

  const updateProgress = (updater: (prev: AcademyProgressState) => AcademyProgressState) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveAcademyProgress(next);
      return next;
    });
  };

  const faculties = useMemo(() => getMergedGlobalFaculties(), []);

  const allDepartments = useMemo(() => {
    return faculties.flatMap((fac) =>
      fac.departments.map((dept) => ({
        dept,
        domain: fac.domain,
        facultyTitle: fac.name,
      }))
    );
  }, [faculties]);

  // Live refresh when autonomous curriculum synthesizes new papers/files
  const [curriculumVersion, setCurriculumVersion] = useState(0);
  const [isScanningSources, setIsScanningSources] = useState(false);
  const [scanBanner, setScanBanner] = useState<string | null>(null);

  useEffect(() => {
    const onCurriculumUpdated = () => setCurriculumVersion((v) => v + 1);
    window.addEventListener('scav-curriculum-updated', onCurriculumUpdated);
    return () => window.removeEventListener('scav-curriculum-updated', onCurriculumUpdated);
  }, []);

  const handleScanSourcesNow = async () => {
    setIsScanningSources(true);
    setScanBanner(null);
    try {
      const evo = loadLocalEvolutionState();
      let adreDocs: any[] = [];
      try {
        const snap = await loadAdreStudioSnapshot();
        adreDocs = (snap.snapshot?.documents || []).filter(
          (d) => d.status === 'ready' && d.extractedText && d.extractedText.trim().length > 100
        );
      } catch {}
      const res = runAutonomousCurriculumSync({
        papers: evo.universityLibrary,
        adreDocs,
        includeSentFiles: true,
      });
      setCurriculumVersion((v) => v + 1);
      setScanBanner(
        res.addedCount > 0
          ? `Read and allocated ${res.addedCount} new course/test/exam package(s) from your papers & uploaded files (handover files excluded).`
          : `All ${res.state.items.length} available source packages are already read and synced (handover files excluded).`
      );
    } finally {
      setIsScanningSources(false);
    }
  };

  const handleRereadAndReallocateAll = () => {
    const res = reclassifyAllStoredItems();
    setCurriculumVersion((v) => v + 1);
    setScanBanner(
      `Re-read full content of ${res.items.length} synthesized source package(s) and updated field-of-study allocations.`
    );
  };

  const activeTrack: AcademyCloneTrack = useMemo(() => {
    if (tool === 'scav_investigation_academy') {
      return buildInvestigationAcademyTrack(level);
    }
    if (tool === 'andre_tutor' || levelGroupFilter === 'school') {
      if (tool === 'andre_tutor') {
        return buildCloneTrackForAdreDiscipline(disciplineName, level);
      }
      // For School tab under Learn: use ADRE/school subject selector cleanly unless matching a dept
      const match = allDepartments.find((x) => x.dept.id === departmentId);
      if (match) {
        return buildCloneTrackForDepartment(match.dept, level, match.domain, 'university_faculties');
      }
      return buildCloneTrackForAdreDiscipline(disciplineName, level, countryCode);
    }
    const found =
      allDepartments.find((x) => x.dept.id === departmentId) ||
      allDepartments[0];
    if (found) {
      return buildCloneTrackForDepartment(found.dept, level, found.domain, 'university_faculties');
    }
    return buildInvestigationAcademyTrack(level);
  }, [tool, level, departmentId, disciplineName, countryCode, allDepartments, levelGroupFilter, curriculumVersion]);

  const autoModulesCount = activeTrack.modules.filter((m) => Boolean(m.autoItemId)).length;

  const levelMeta = getStudyLevelMeta(level);

  // Module expand / active lesson state
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  useEffect(() => {
    const firstMod = activeTrack.modules[0];
    if (firstMod) {
      setExpandedModules({ [firstMod.id]: true });
      setActiveLessonId(firstMod.lessons[0]?.id || null);
    } else {
      setActiveLessonId(null);
    }
  }, [activeTrack.id]);

  // Tests runner state
  const [selectedTestIdx, setSelectedTestIdx] = useState(0);
  const [testAnswers, setTestAnswers] = useState<Record<string, number>>({});
  const [testSubmitted, setTestSubmitted] = useState<AcademyTestAttempt | null>(null);

  useEffect(() => {
    setSelectedTestIdx(0);
    setTestAnswers({});
    setTestSubmitted(null);
  }, [activeTrack.id]);

  const activeTest: CloneTest | undefined = activeTrack.tests[selectedTestIdx] || activeTrack.tests[0];

  // Timed Exam runner state
  const exam: CloneExamination = activeTrack.examination;
  const [examStarted, setExamStarted] = useState(false);
  const [examPaused, setExamPaused] = useState(false);
  const [examSecondsLeft, setExamSecondsLeft] = useState<number>(exam.durationMinutes * 60);
  const [examMcqAnswers, setExamMcqAnswers] = useState<Record<string, number>>({});
  const [examWrittenAnswers, setExamWrittenAnswers] = useState<Record<string, string>>({});
  const [examRevealedMemo, setExamRevealedMemo] = useState(false);
  const [examRubricChecked, setExamRubricChecked] = useState<Record<string, boolean>>({});
  const [examSubmitted, setExamSubmitted] = useState<AcademyExamAttempt | null>(null);

  useEffect(() => {
    setExamStarted(false);
    setExamPaused(false);
    setExamSecondsLeft(exam.durationMinutes * 60);
    setExamMcqAnswers({});
    setExamWrittenAnswers({});
    setExamRevealedMemo(false);
    setExamRubricChecked({});
    setExamSubmitted(null);
  }, [exam.id, exam.durationMinutes]);

  useEffect(() => {
    if (!examStarted || examPaused || examSubmitted) return;
    const timer = window.setInterval(() => {
      setExamSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [examStarted, examPaused, examSubmitted]);

  // Progress metrics for active track
  const completedLessonsForTrack = progress.completedLessons[activeTrack.id] || [];
  const totalLessons = activeTrack.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const lessonPct = totalLessons > 0 ? Math.round((completedLessonsForTrack.length / totalLessons) * 100) : 0;

  const checkedReqsForTrack = progress.checkedRequirements[activeTrack.id] || [];
  const totalReqs = activeTrack.professionRequirements.checklist.length;

  const trackTestAttempts = progress.testAttempts.filter((a) => a.trackId === activeTrack.id);
  const bestTestScore = trackTestAttempts.length
    ? Math.max(...trackTestAttempts.map((a) => a.scorePct))
    : null;

  const trackExamAttempts = progress.examAttempts.filter((a) => a.trackId === activeTrack.id);
  const latestExamAttempt = trackExamAttempts[0] || null;

  const toggleLessonComplete = (lessonId: string) => {
    updateProgress((prev) => {
      const curr = new Set(prev.completedLessons[activeTrack.id] || []);
      if (curr.has(lessonId)) curr.delete(lessonId);
      else curr.add(lessonId);
      return {
        ...prev,
        completedLessons: { ...prev.completedLessons, [activeTrack.id]: Array.from(curr) },
      };
    });
  };

  const toggleRequirement = (reqId: string) => {
    updateProgress((prev) => {
      const curr = new Set(prev.checkedRequirements[activeTrack.id] || []);
      if (curr.has(reqId)) curr.delete(reqId);
      else curr.add(reqId);
      return {
        ...prev,
        checkedRequirements: { ...prev.checkedRequirements, [activeTrack.id]: Array.from(curr) },
      };
    });
  };

  const handleSubmitTest = () => {
    if (!activeTest) return;
    let correctCount = 0;
    for (const q of activeTest.questions) {
      if (testAnswers[q.id] === q.correctIndex) correctCount++;
    }
    const totalQuestions = activeTest.questions.length || 1;
    const scorePct = Math.round((correctCount / totalQuestions) * 100);
    const attempt: AcademyTestAttempt = {
      id: `test_${Date.now()}`,
      trackId: activeTrack.id,
      testId: activeTest.id,
      testTitle: activeTest.title,
      level: activeTrack.level,
      disciplineName: activeTrack.disciplineName,
      scorePct,
      correctCount,
      totalQuestions,
      passed: scorePct >= activeTest.passMarkPct,
      takenAt: new Date().toISOString(),
    };
    setTestSubmitted(attempt);
    updateProgress((prev) => ({
      ...prev,
      testAttempts: [attempt, ...prev.testAttempts].slice(0, 60),
    }));
    onRecordAuditNote?.(
      `[Academy Clone] Test "${activeTest.title}" scored ${scorePct}% (${correctCount}/${totalQuestions})`
    );
  };

  const handleResetTest = () => {
    setTestAnswers({});
    setTestSubmitted(null);
  };

  const handleSubmitExam = () => {
    const mcqTotalMarks = exam.sectionA.reduce((s, q) => s + q.marks, 0) || 1;
    const mcqEarned = exam.sectionA.reduce(
      (s, q) => (examMcqAnswers[q.id] === q.correctIndex ? s + q.marks : s),
      0
    );
    const sectionAPct = Math.round((mcqEarned / mcqTotalMarks) * 100);

    // Honest self-assessed rubric percentage for Section B
    const totalRubricPoints = exam.sectionB.reduce((s, w) => s + w.rubricPoints.length, 0);
    let checkedPoints = 0;
    for (const w of exam.sectionB) {
      w.rubricPoints.forEach((_, idx) => {
        if (examRubricChecked[`${w.id}_${idx}`]) checkedPoints++;
      });
    }
    const sectionBPct = totalRubricPoints > 0 ? Math.round((checkedPoints / totalRubricPoints) * 100) : 0;

    const finalPct = Math.round(
      (sectionAPct * exam.sectionAWeightPct + sectionBPct * exam.sectionBWeightPct) / 100
    );
    const band = computeGradeBand(finalPct, exam.passMarkPct, exam.distinctionMarkPct);
    const timeUsedSeconds = Math.max(0, exam.durationMinutes * 60 - examSecondsLeft);

    const attempt: AcademyExamAttempt = {
      id: `exam_${Date.now()}`,
      trackId: activeTrack.id,
      examId: exam.id,
      examTitle: exam.title,
      level: activeTrack.level,
      disciplineName: activeTrack.disciplineName,
      sectionAPct,
      sectionBPct,
      finalPct,
      gradeBand: band,
      passed: finalPct >= exam.passMarkPct,
      timeUsedSeconds,
      takenAt: new Date().toISOString(),
    };

    setExamSubmitted(attempt);
    setExamRevealedMemo(true);
    setExamPaused(true);
    updateProgress((prev) => ({
      ...prev,
      examAttempts: [attempt, ...prev.examAttempts].slice(0, 60),
    }));
    onRecordAuditNote?.(
      `[Academy Clone] Mock Exam "${exam.title}" finished: ${finalPct}% (${band})`
    );
  };

  const handleResetExam = () => {
    setExamStarted(false);
    setExamPaused(false);
    setExamSecondsLeft(exam.durationMinutes * 60);
    setExamMcqAnswers({});
    setExamWrittenAnswers({});
    setExamRevealedMemo(false);
    setExamRubricChecked({});
    setExamSubmitted(null);
  };

  const activeLesson = useMemo(() => {
    for (const m of activeTrack.modules) {
      const found = m.lessons.find((l) => l.id === activeLessonId);
      if (found) return { module: m, lesson: found };
    }
    return null;
  }, [activeTrack, activeLessonId]);

  const schoolLevels = allowedLevels.filter((l) => l.group === 'school');
  const higherEdLevels = allowedLevels.filter((l) => l.group === 'higher_ed');
  const lifelongLevels = allowedLevels.filter((l) => l.group === 'lifelong');

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Disclaimer Banner */}
      <div className="p-3.5 rounded-lg border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-0.5">
          <div className="font-bold">Mimic / Practice Clone Mode</div>
          <p className="leading-relaxed">{PRACTICE_CLONE_DISCLAIMER}</p>
        </div>
      </div>

      {/* Header & Controls */}
      <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200">
                <GraduationCap className="w-3.5 h-3.5" />
                {activeTrack.badge || levelMeta.shortLabel}
              </span>
              {autoModulesCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200">
                  <Sparkles className="w-3 h-3" />+{autoModulesCount} auto-synced from sources
                </span>
              )}
              <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                {activeTrack.facultyName}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-50">
              {title || activeTrack.programTitle}
            </h2>
            <p className="text-xs text-stone-600 dark:text-zinc-300 max-w-3xl">
              {subtitle || activeTrack.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isScanningSources}
              onClick={() => void handleScanSourcesNow()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanningSources ? 'animate-spin' : ''}`} />
              {isScanningSources ? 'Reading & Syncing...' : 'Scan Papers & Files'}
            </button>
            <button
              type="button"
              onClick={handleRereadAndReallocateAll}
              title="Re-read the content of all synthesized papers and uploaded files and re-allocate them to matching fields of study"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-200 rounded-md hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Re-read Allocations
            </button>
            {onAskTutor && (
              <button
                type="button"
                onClick={() =>
                  onAskTutor(
                    `Walk me through the ${levelMeta.label} curriculum for ${activeTrack.disciplineName}. Give me a quick diagnostic question first.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded-md transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Ask Andre Tutor
              </button>
            )}
          </div>
        </div>

        {scanBanner && (
          <div className="p-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span>{scanBanner}</span>
            <button type="button" onClick={() => setScanBanner(null)} className="text-[11px] underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {/* Selectors */}
        <div
          className={`grid grid-cols-1 ${
            lockedTool && lockedDiscipline
              ? 'md:grid-cols-1 max-w-md'
              : lockedTool || lockedDiscipline
                ? 'md:grid-cols-2'
                : 'md:grid-cols-3'
          } gap-3 text-xs`}
        >
          {!lockedTool && (
            <div>
              <label className="block font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                Educational Tool
              </label>
              <select
                value={tool}
                onChange={(e) => setTool(e.target.value as EducationalToolKey)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {Object.entries(TOOL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-semibold text-stone-600 dark:text-zinc-400 mb-1">
              Level of Study ({allowedLevels.length} available)
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as StudyLevelKey)}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              {schoolLevels.length > 0 && (
                <optgroup label="School Phases (Grades 1–12)">
                  {schoolLevels.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {higherEdLevels.length > 0 && (
                <optgroup label="University & College">
                  {higherEdLevels.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {lifelongLevels.length > 0 && (
                <optgroup label="Continuing / Lifelong">
                  {lifelongLevels.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {!lockedDiscipline && tool === 'university_faculties' && (
            <div>
              <label className="block font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                {levelGroupFilter === 'school' ? 'School Subject / Track' : 'Faculty & Department'}
              </label>
              <select
                value={
                  levelGroupFilter === 'school'
                    ? departmentId !== '__school_subj__' &&
                      allDepartments.some((x) => x.dept.id === departmentId)
                      ? `dept:${departmentId}`
                      : `subj:${disciplineName}`
                    : departmentId
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (levelGroupFilter === 'school') {
                    if (val.startsWith('subj:')) {
                      setDisciplineName(val.slice(5));
                      setDepartmentId('__school_subj__');
                    } else if (val.startsWith('dept:')) {
                      setDepartmentId(val.slice(5));
                    }
                  } else {
                    setDepartmentId(val);
                  }
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {levelGroupFilter === 'school' && (
                  <optgroup label="Core School Subjects">
                    {ADRE_DISCIPLINE_OPTIONS.map((d) => (
                      <option key={d} value={`subj:${d}`}>
                        {d}
                      </option>
                    ))}
                  </optgroup>
                )}
                {faculties.map((fac) => (
                  <optgroup key={fac.id} label={fac.name}>
                    {fac.departments.map((dept) => (
                      <option
                        key={dept.id}
                        value={levelGroupFilter === 'school' ? `dept:${dept.id}` : dept.id}
                      >
                        {dept.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          {!lockedDiscipline && tool === 'andre_tutor' && (
            <div>
              <label className="block font-semibold text-stone-600 dark:text-zinc-400 mb-1">
                ADRE Discipline
              </label>
              <select
                value={disciplineName}
                onChange={(e) => setDisciplineName(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_DISCIPLINE_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!lockedDiscipline && tool === 'scav_investigation_academy' && (
            <div className="flex flex-col justify-end">
              <div className="px-3 py-2 rounded-md border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-stone-700 dark:text-zinc-300">
                Track: <strong>SCAV · PANOPTIC · WIT Methods</strong>
              </div>
            </div>
          )}
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Credits</div>
            <div className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              {activeTrack.totalCredits}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">
              {activeTrack.annualHoursTarget ? 'Yearly Hours' : 'Study Hours'}
            </div>
            <div className="text-sm font-bold text-stone-900 dark:text-zinc-100">
              {activeTrack.annualHoursTarget
                ? `${activeTrack.totalStudyHours}h/yr (${activeTrack.weeklyHoursTarget}h/wk)`
                : `${activeTrack.totalStudyHours}h`}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Lessons Done</div>
            <div className="text-sm font-bold text-blue-700 dark:text-blue-400">
              {completedLessonsForTrack.length}/{totalLessons} ({lessonPct}%)
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Best Test</div>
            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {bestTestScore !== null ? `${bestTestScore}%` : '—'}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Latest Exam</div>
            <div className="text-sm font-bold text-indigo-700 dark:text-indigo-400">
              {latestExamAttempt
                ? `${latestExamAttempt.finalPct}% · ${latestExamAttempt.gradeBand}`
                : '—'}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
            <div className="text-[10px] uppercase tracking-wide text-stone-500">Readiness</div>
            <div className="text-sm font-bold text-amber-700 dark:text-amber-400">
              {checkedReqsForTrack.length}/{totalReqs}
            </div>
          </div>
        </div>
      </div>

      {/* Inner Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-stone-200 dark:border-zinc-800 pb-2">
        {(
          [
            {
              key: 'courses',
              label: `Classes & Lessons (${totalLessons} classes · ${activeTrack.modules.length} ${activeTrack.annualHoursTarget ? 'terms' : 'courses'})`,
              icon: BookOpen,
            },
            { key: 'tests', label: `Tests (${activeTrack.tests.length})`, icon: HelpCircle },
            { key: 'exams', label: `Timed Examination (${exam.durationMinutes}m)`, icon: Timer },
            { key: 'profession', label: 'Profession Requirements', icon: Briefcase },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = innerTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setInnerTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white'
                  : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. COURSES & SYLLABUS */}
      {innerTab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2.5">
            {activeTrack.modules.map((mod) => {
              const isOpen = Boolean(expandedModules[mod.id]);
              const modDone = mod.lessons.filter((l) => completedLessonsForTrack.includes(l.id)).length;
              return (
                <div
                  key={mod.id}
                  className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))}
                    className="w-full p-3.5 text-left flex items-start justify-between gap-2 hover:bg-stone-50 dark:hover:bg-zinc-800/50 transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-stone-500">
                        <span className="font-bold text-blue-700 dark:text-blue-400">{mod.code}</span>
                        <span>·</span>
                        <span>{mod.credits} cr</span>
                        <span>·</span>
                        <span>{mod.studyHours}h</span>
                        <span>·</span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {modDone}/{mod.lessons.length} done
                        </span>
                      </div>
                      <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">{mod.title}</div>
                      {mod.sourceLabel && (
                        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                          <Sparkles className="w-2.5 h-2.5" />
                          {mod.sourceLabel}
                        </div>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="border-t border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-950/50 divide-y divide-stone-100 dark:divide-zinc-800/70">
                      {mod.lessons.map((lesson) => {
                        const done = completedLessonsForTrack.includes(lesson.id);
                        const selected = activeLessonId === lesson.id;
                        return (
                          <div
                            key={lesson.id}
                            className={`flex items-center gap-2 px-3 py-2.5 text-xs ${
                              selected
                                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 font-semibold'
                                : 'text-stone-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleLessonComplete(lesson.id)}
                              title={done ? 'Mark incomplete' : 'Mark lesson complete'}
                              className="shrink-0"
                            >
                              <CheckCircle2
                                className={`w-4 h-4 ${
                                  done
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-stone-300 dark:text-zinc-600 hover:text-emerald-500'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveLessonId(lesson.id)}
                              className="flex-1 text-left min-w-0 truncate"
                            >
                              {lesson.title}
                            </button>
                            <span className="text-[10px] font-mono text-stone-400 shrink-0">
                              {formatStudyDuration(lesson.durationMinutes)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            {activeLesson ? (
              <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                      {activeLesson.module.code} · {activeLesson.module.title}
                    </div>
                    <h3 className="text-base font-bold text-stone-900 dark:text-zinc-50">
                      {activeLesson.lesson.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatStudyDuration(activeLesson.lesson.durationMinutes)} study
                      </span>
                      <span>Level: {levelMeta.shortLabel}</span>
                      {activeLesson.module.sourceUrl && (
                        <a
                          href={activeLesson.module.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Source
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeLesson.module.autoItemId && (
                      <button
                        type="button"
                        onClick={() => {
                          flagCurriculumItem(activeLesson.module.autoItemId!);
                          setCurriculumVersion((v) => v + 1);
                        }}
                        title="Flag and remove this auto-generated module"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Flag
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleLessonComplete(activeLesson.lesson.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      completedLessonsForTrack.includes(activeLesson.lesson.id)
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {completedLessonsForTrack.includes(activeLesson.lesson.id)
                      ? 'Completed'
                      : 'Mark Lesson Complete'}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60 text-xs">
                  <strong className="text-blue-900 dark:text-blue-200">Learning Objective:</strong>{' '}
                  <span className="text-blue-800 dark:text-blue-100">{activeLesson.lesson.objective}</span>
                </div>

                {activeLesson.module.autoItemId && activeLesson.module.readingAnalysis && (
                  <div
                    className={`p-3.5 rounded-lg border text-xs space-y-2 ${
                      activeLesson.module.readingAnalysis.needsReview
                        ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-300/70 dark:border-amber-700/60'
                        : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 font-bold text-stone-900 dark:text-zinc-100">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Content Reading &amp; Field Allocation</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700">
                          {activeLesson.module.readingAnalysis.confidencePct}% match
                        </span>
                        <span className="text-[10px] font-mono font-normal text-stone-500 dark:text-zinc-400">
                          {activeLesson.module.readingAnalysis.wordsRead.toLocaleString()} words read
                        </span>
                        {activeLesson.module.readingAnalysis.needsReview && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-white">
                            Review suggested
                          </span>
                        )}
                      </div>
                      <select
                        aria-label="Re-allocate module to another field of study"
                        defaultValue=""
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val || !activeLesson.module.autoItemId) return;
                          if (val === '__investigation__') {
                            reallocateCurriculumItem(activeLesson.module.autoItemId, {
                              tool: 'scav_investigation_academy',
                              disciplineName: 'Investigation Academy',
                            });
                          } else if (val.startsWith('disc:')) {
                            reallocateCurriculumItem(activeLesson.module.autoItemId, {
                              tool: 'andre_tutor',
                              disciplineName: val.slice(5),
                            });
                          } else {
                            const target = allDepartments.find((d) => d.dept.id === val);
                            if (target) {
                              reallocateCurriculumItem(activeLesson.module.autoItemId, {
                                tool: 'university_faculties',
                                departmentId: target.dept.id,
                                disciplineName: target.dept.name,
                              });
                            }
                          }
                          setCurriculumVersion((v) => v + 1);
                          e.target.value = '';
                        }}
                        className="px-2 py-1 text-[11px] bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-800 dark:text-zinc-200"
                      >
                        <option value="">Move to another field…</option>
                        <optgroup label="Core School Disciplines">
                          {ADRE_DISCIPLINE_OPTIONS.map((name) => (
                            <option key={name} value={`disc:${name}`}>
                              {name}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="University &amp; College Departments">
                          {allDepartments.map((d) => (
                            <option key={d.dept.id} value={d.dept.id}>
                              {d.dept.name}
                            </option>
                          ))}
                        </optgroup>
                        <option value="__investigation__">Investigation Academy</option>
                      </select>
                    </div>
                    <p className="text-[11px] text-stone-700 dark:text-zinc-300 leading-relaxed">
                      {activeLesson.module.readingAnalysis.allocationReason}
                    </p>
                    {activeLesson.module.readingAnalysis.matchedTerms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-semibold text-stone-500 dark:text-zinc-400 mr-1">
                          Terms read:
                        </span>
                        {activeLesson.module.readingAnalysis.matchedTerms.map((term) => (
                          <span
                            key={term}
                            className="px-1.5 py-0.5 rounded text-[10px] bg-white/90 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-300"
                          >
                            {term}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-xs font-bold text-stone-800 dark:text-zinc-200">
                    Key Concepts &amp; Evidence Points
                  </div>
                  <ul className="list-disc pl-5 space-y-1.5 text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">
                    {activeLesson.lesson.keyPoints.map((kp, i) => (
                      <li key={i}>{kp}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs space-y-1">
                  <div className="font-bold text-stone-800 dark:text-zinc-200">Lesson Summary</div>
                  <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
                    {activeLesson.lesson.summary}
                  </p>
                  {activeLesson.lesson.readingRef && (
                    <div className="text-[11px] font-mono text-stone-500 pt-1">
                      Suggested ref: {activeLesson.lesson.readingRef}
                    </div>
                  )}
                </div>

                {(() => {
                  const flat = activeTrack.modules.flatMap((m) =>
                    m.lessons.map((l) => ({ moduleId: m.id, lesson: l }))
                  );
                  const curIdx = flat.findIndex((item) => item.lesson.id === activeLesson.lesson.id);
                  const prevItem = curIdx > 0 ? flat[curIdx - 1] : null;
                  const nextItem = curIdx >= 0 && curIdx < flat.length - 1 ? flat[curIdx + 1] : null;
                  const goToItem = (target: { moduleId: string; lesson: { id: string } } | null) => {
                    if (!target) return;
                    setExpandedModules((prev) => ({ ...prev, [target.moduleId]: true }));
                    setActiveLessonId(target.lesson.id);
                  };
                  return (
                    <InteractiveClassSession
                      lesson={activeLesson.lesson}
                      hasPrev={Boolean(prevItem)}
                      hasNext={Boolean(nextItem)}
                      prevLabel={
                        prevItem?.lesson.weekNumber
                          ? `Week ${prevItem.lesson.weekNumber}`
                          : 'Previous Class'
                      }
                      nextLabel={
                        nextItem?.lesson.weekNumber
                          ? `Week ${nextItem.lesson.weekNumber}`
                          : 'Next Class'
                      }
                      onPrev={() => goToItem(prevItem)}
                      onNext={() => goToItem(nextItem)}
                      isCompleted={completedLessonsForTrack.includes(activeLesson.lesson.id)}
                      onToggleComplete={() => toggleLessonComplete(activeLesson.lesson.id)}
                    />
                  );
                })()}

                <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-1.5">
                  <div className="text-[11px] font-bold text-stone-600 dark:text-zinc-400">
                    Module Outcomes ({activeLesson.module.code})
                  </div>
                  <ul className="text-xs text-stone-600 dark:text-zinc-300 space-y-1 list-disc pl-4">
                    {activeLesson.module.learningOutcomes.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>

                {onAskTutor && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskTutor(
                        `Explain "${activeLesson.lesson.title}" from ${activeTrack.disciplineName} (${levelMeta.label}) using a concrete example and give me 2 practice questions.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 rounded-md hover:bg-purple-50 dark:hover:bg-purple-950/30"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Practise this lesson with Andre Tutor
                  </button>
                )}
              </div>
            ) : (
              <div className="p-8 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl text-center text-xs text-stone-500">
                Select a lesson on the left to study.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. TESTS */}
      {innerTab === 'tests' && activeTest && (
        <div className="space-y-4">
          {activeTrack.tests.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {activeTrack.tests.map((t, idx) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTestIdx(idx);
                    setTestAnswers({});
                    setTestSubmitted(null);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                    idx === selectedTestIdx
                      ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800'
                  }`}
                >
                  {t.title}
                </button>
              ))}
            </div>
          )}

          <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100">{activeTest.title}</h3>
                <p className="text-xs text-stone-500 mt-0.5">{activeTest.instructions}</p>
              </div>
              <span className="text-[11px] font-mono px-2 py-1 rounded bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300">
                Pass: {activeTest.passMarkPct}% · {activeTest.durationMinutes} min · {activeTest.questions.length} Qs
              </span>
            </div>

            {testSubmitted && (
              <div
                className={`p-3.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  testSubmitted.passed
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {testSubmitted.passed ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  <span>
                    Score: {testSubmitted.scorePct}% ({testSubmitted.correctCount}/{testSubmitted.totalQuestions}) —{' '}
                    {testSubmitted.passed ? 'Passed Practice Test' : 'Needs Review — retry below'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetTest}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-current font-semibold"
                >
                  <RotateCcw className="w-3 h-3" /> Retry Test
                </button>
              </div>
            )}

            <div className="space-y-4">
              {activeTest.questions.map((q, qIdx) => {
                const chosen = testAnswers[q.id];
                const isCorrect = testSubmitted && chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-950/40 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone-500">
                      <span>
                        Q{qIdx + 1} · {q.topicTag} · {q.difficulty}
                      </span>
                      <span>{q.marks} marks</span>
                    </div>
                    <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                      {q.question}
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {q.options.map((opt, optIdx) => {
                        const selected = chosen === optIdx;
                        let style =
                          'border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800';
                        if (testSubmitted) {
                          if (optIdx === q.correctIndex) {
                            style =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-semibold';
                          } else if (selected && optIdx !== q.correctIndex) {
                            style =
                              'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-100';
                          }
                        } else if (selected) {
                          style =
                            'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 font-semibold';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={Boolean(testSubmitted)}
                            onClick={() => setTestAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`text-left px-3 py-2 rounded-md border text-xs transition-colors ${style}`}
                          >
                            <span className="font-mono font-bold mr-2">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {testSubmitted && (
                      <div
                        className={`text-[11px] p-2.5 rounded border ${
                          isCorrect
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!testSubmitted && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <span className="text-[11px] text-stone-500">
                  Answered {Object.keys(testAnswers).length} of {activeTest.questions.length} questions
                </span>
                <button
                  type="button"
                  onClick={handleSubmitTest}
                  disabled={Object.keys(testAnswers).length < activeTest.questions.length}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-50"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Submit &amp; Grade Test
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. TIMED EXAMINATION */}
      {innerTab === 'exams' && (
        <div className="space-y-4">
          <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono text-indigo-700 dark:text-indigo-400">
                  {exam.code} · {exam.totalMarks} marks · Pass {exam.passMarkPct}% · Distinction{' '}
                  {exam.distinctionMarkPct}%
                </div>
                <h3 className="text-base font-bold text-stone-900 dark:text-zinc-50">{exam.title}</h3>
                <p className="text-xs text-stone-600 dark:text-zinc-300">{exam.instructions}</p>
              </div>

              {/* Countdown Timer Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-mono font-bold text-sm border ${
                    examSecondsLeft <= 120 && examStarted && !examSubmitted
                      ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                      : 'border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-stone-900 dark:text-zinc-100'
                  }`}
                >
                  <Timer className="w-4 h-4" />
                  {formatTimer(examSecondsLeft)}
                </div>

                {!examStarted && !examSubmitted && (
                  <button
                    type="button"
                    onClick={() => {
                      setExamStarted(true);
                      setExamPaused(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Timer
                  </button>
                )}

                {examStarted && !examSubmitted && (
                  <button
                    type="button"
                    onClick={() => setExamPaused((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-stone-300 dark:border-zinc-700 rounded-md"
                  >
                    {examPaused ? (
                      <>
                        <Play className="w-3.5 h-3.5" /> Resume
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" /> Pause
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetExam}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs border border-stone-300 dark:border-zinc-700 rounded-md"
                  title="Reset exam"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </div>

            {examSubmitted && (
              <div
                className={`p-4 rounded-lg border text-xs space-y-1 ${
                  examSubmitted.passed
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm flex items-center gap-2">
                    <Trophy className="w-4 h-4" />
                    Final Mock Grade: {examSubmitted.finalPct}% — {examSubmitted.gradeBand}
                    {activeTrack.regionalCountryCode && (
                      <span className="ml-2 text-xs font-semibold opacity-90">
                        ({activeTrack.regionalCountryCode}: {formatRegionalGradeBand(examSubmitted.finalPct, activeTrack.regionalCountryCode)})
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px]">
                    Time used: {formatTimer(examSubmitted.timeUsedSeconds)}
                  </span>
                </div>
                <div>
                  Section A (Auto-graded MCQ, {exam.sectionAWeightPct}% weight):{' '}
                  <strong>{examSubmitted.sectionAPct}%</strong> · Section B (Self-assessed Rubric,{' '}
                  {exam.sectionBWeightPct}% weight): <strong>{examSubmitted.sectionBPct}%</strong>
                </div>
              </div>
            )}

            {/* Section A */}
            <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-zinc-800">
              <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                Section A — Multiple Choice ({exam.sectionAWeightPct}% Weight · Auto-graded)
              </div>
              {exam.sectionA.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-950/40 space-y-2"
                >
                  <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                    A{idx + 1}. {q.question}{' '}
                    <span className="text-[11px] font-mono text-stone-400">({q.marks}m)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {q.options.map((opt, optIdx) => {
                      const selected = examMcqAnswers[q.id] === optIdx;
                      let cls =
                        'border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800';
                      if (examSubmitted) {
                        if (optIdx === q.correctIndex) {
                          cls =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 font-semibold text-emerald-900 dark:text-emerald-100';
                        } else if (selected && optIdx !== q.correctIndex) {
                          cls =
                            'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-100';
                        }
                      } else if (selected) {
                        cls =
                          'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 font-semibold text-indigo-900 dark:text-indigo-100';
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={Boolean(examSubmitted)}
                          onClick={() => setExamMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`text-left px-3 py-2 rounded border text-xs ${cls}`}
                        >
                          <span className="font-mono font-bold mr-2">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {examSubmitted && (
                    <div className="text-[11px] text-stone-600 dark:text-zinc-300 pt-1">
                      <strong>Memo:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Section B */}
            <div className="space-y-3 pt-3 border-t border-stone-200 dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                  Section B — Structured Written Response ({exam.sectionBWeightPct}% Weight · Self-Assessment Rubric)
                </div>
                <button
                  type="button"
                  onClick={() => setExamRevealedMemo((v) => !v)}
                  className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 underline"
                >
                  {examRevealedMemo ? 'Hide Marking Memo' : 'Reveal Marking Memo & Rubric'}
                </button>
              </div>

              {exam.sectionB.map((w, idx) => (
                <div
                  key={w.id}
                  className="p-4 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-950/40 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                      B{idx + 1}. {w.prompt}
                    </div>
                    <span className="text-[11px] font-mono text-stone-500 shrink-0">
                      {w.marks} marks · ~{w.suggestedMinutes} min
                    </span>
                  </div>
                  <textarea
                    value={examWrittenAnswers[w.id] || ''}
                    onChange={(e) => setExamWrittenAnswers((prev) => ({ ...prev, [w.id]: e.target.value }))}
                    placeholder="Draft your structured response here..."
                    rows={4}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  />

                  {examRevealedMemo && (
                    <div className="p-3 rounded-md bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-800/60 space-y-2 text-xs">
                      <div className="font-bold text-indigo-800 dark:text-indigo-300">
                        Marking Memo Outline
                      </div>
                      <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
                        {w.modelAnswerOutline}
                      </p>
                      <div className="font-semibold text-stone-700 dark:text-zinc-300 pt-1">
                        Check each rubric point honestly met in your response:
                      </div>
                      <div className="space-y-1">
                        {w.rubricPoints.map((pt, rIdx) => {
                          const key = `${w.id}_${rIdx}`;
                          return (
                            <label key={key} className="flex items-start gap-2 cursor-pointer text-xs">
                              <input
                                type="checkbox"
                                checked={Boolean(examRubricChecked[key])}
                                onChange={(e) =>
                                  setExamRubricChecked((prev) => ({ ...prev, [key]: e.target.checked }))
                                }
                                className="mt-0.5 rounded"
                              />
                              <span className="text-stone-700 dark:text-zinc-300">{pt}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {!examSubmitted && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExamRevealedMemo(true)}
                  className="px-3 py-2 text-xs font-semibold border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  Open Rubric Before Grading
                </button>
                <button
                  type="button"
                  onClick={handleSubmitExam}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
                >
                  <Award className="w-4 h-4" />
                  Submit Mock Examination
                </button>
              </div>
            )}
          </div>

          {/* Exam Attempt History */}
          {trackExamAttempts.length > 0 && (
            <div className="p-4 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-2">
              <div className="text-xs font-bold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" /> Mock Exam History ({trackExamAttempts.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] text-stone-500 border-b border-stone-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-1.5 pr-3">Date</th>
                      <th className="py-1.5 pr-3">Sec A</th>
                      <th className="py-1.5 pr-3">Sec B</th>
                      <th className="py-1.5 pr-3">Final</th>
                      <th className="py-1.5 pr-3">Band</th>
                      <th className="py-1.5">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-zinc-800">
                    {trackExamAttempts.map((a) => (
                      <tr key={a.id}>
                        <td className="py-1.5 pr-3 font-mono text-[11px]">{a.takenAt.slice(0, 10)}</td>
                        <td className="py-1.5 pr-3">{a.sectionAPct}%</td>
                        <td className="py-1.5 pr-3">{a.sectionBPct}%</td>
                        <td className="py-1.5 pr-3 font-bold">{a.finalPct}%</td>
                        <td className="py-1.5 pr-3">{a.gradeBand}</td>
                        <td className="py-1.5 font-mono text-[11px]">{formatTimer(a.timeUsedSeconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. PROFESSION REQUIREMENTS */}
      {innerTab === 'profession' && (
        <div className="space-y-4">
          <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
            <div className="space-y-1">
              <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 uppercase font-bold">
                Profession &amp; Pathway Requirements
              </div>
              <h3 className="text-base font-bold text-stone-900 dark:text-zinc-50">
                {activeTrack.professionRequirements.targetTitle}
              </h3>
              <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
                {activeTrack.professionRequirements.summary}
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300 italic pt-1">
                {activeTrack.professionRequirements.disclaimer}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-1.5">
                <div className="font-bold text-stone-800 dark:text-zinc-200">Entry Prerequisites</div>
                <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-zinc-300">
                  {activeTrack.professionRequirements.entryPrerequisites.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-1.5">
                <div className="font-bold text-stone-800 dark:text-zinc-200">
                  Required Subjects / Foundations
                </div>
                <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-zinc-300">
                  {activeTrack.professionRequirements.requiredSubjectsOrFoundations.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-1">
                <div className="font-bold text-stone-800 dark:text-zinc-200">Duration &amp; Practical</div>
                <div className="text-stone-600 dark:text-zinc-300">
                  <strong>Typical Duration:</strong> {activeTrack.professionRequirements.typicalDuration} (
                  {activeTrack.professionRequirements.notionalHours} notional hours)
                </div>
                <div className="text-stone-600 dark:text-zinc-300">
                  <strong>Practical Requirement:</strong>{' '}
                  {activeTrack.professionRequirements.practicalRequirement}
                </div>
                <div className="text-stone-600 dark:text-zinc-300">
                  <strong>Assessment / Moderation:</strong>{' '}
                  {activeTrack.professionRequirements.examAndModerationFormat}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-1.5">
                <div className="font-bold text-stone-800 dark:text-zinc-200">
                  Illustrative Regulatory Bodies &amp; Pathways
                </div>
                <div className="text-stone-600 dark:text-zinc-300">
                  <strong>Bodies (examples):</strong>{' '}
                  {activeTrack.professionRequirements.regulatoryBodiesExamples.join(' · ')}
                </div>
                <div className="text-stone-600 dark:text-zinc-300">
                  <strong>Pathways:</strong>{' '}
                  {activeTrack.professionRequirements.careerPathways.join(' · ')}
                </div>
              </div>
            </div>

            {/* Interactive Readiness Checklist */}
            <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Readiness Checklist ({checkedReqsForTrack.length}/{totalReqs} completed)
                </div>
                <span className="text-[11px] font-mono text-stone-500">
                  {totalReqs > 0 ? Math.round((checkedReqsForTrack.length / totalReqs) * 100) : 0}% ready
                </span>
              </div>

              <div className="space-y-2">
                {activeTrack.professionRequirements.checklist.map((item) => {
                  const checked = checkedReqsForTrack.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors text-xs ${
                        checked
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700'
                          : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 hover:bg-stone-50 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRequirement(item.id)}
                        className="mt-0.5 rounded"
                      />
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-stone-900 dark:text-zinc-100">{item.title}</span>
                          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-stone-100 dark:bg-zinc-800 text-stone-600 dark:text-zinc-300">
                            {item.category}
                          </span>
                          {item.mandatory && (
                            <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-400">
                              Required
                            </span>
                          )}
                        </div>
                        <p className="text-stone-600 dark:text-zinc-300">{item.detail}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Local Practice Transcript Summary */}
          {(progress.testAttempts.length > 0 || progress.examAttempts.length > 0) && (
            <div className="p-4 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-2">
              <div className="text-xs font-bold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Local Practice Transcript Summary
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[11px] font-semibold text-stone-500 mb-1">
                    Recent Tests ({progress.testAttempts.length})
                  </div>
                  <div className="space-y-1">
                    {progress.testAttempts.slice(0, 5).map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800"
                      >
                        <span className="truncate pr-2">
                          {t.disciplineName} ({getStudyLevelMeta(t.level).shortLabel})
                        </span>
                        <span className="font-mono font-bold shrink-0">{t.scorePct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-stone-500 mb-1">
                    Recent Mock Exams ({progress.examAttempts.length})
                  </div>
                  <div className="space-y-1">
                    {progress.examAttempts.slice(0, 5).map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800"
                      >
                        <span className="truncate pr-2">
                          {e.disciplineName} ({getStudyLevelMeta(e.level).shortLabel})
                        </span>
                        <span className="font-mono font-bold shrink-0">
                          {e.finalPct}% · {e.gradeBand}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

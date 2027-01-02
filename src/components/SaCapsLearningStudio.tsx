import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  HelpCircle,
  Languages,
  Layers,
  Lightbulb,
  PenLine,
  RotateCcw,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import {
  SA_CAPS_GRADES,
  SA_FET_NON_OFFICIAL_SAL_OPTIONS,
  buildSubjectSelectionKey,
  getCapsGradeMeta,
  getCapsSubjectsForGrade,
  getCapsSubjectDisplayTitle,
  getCapsWeeklyHours,
  getLanguagesForGradeAndTier,
  type SaCapsGradeKey,
  type SaCapsPhaseKey,
  type SaCapsSubjectSpec,
} from '../data/saCapsCatalog.ts';
import {
  buildCapsWeeklyLessonPackage,
  getCapsTermSyllabusPreview,
  type CapsDifficultyTier,
} from '../data/saCapsAtpContent.ts';
import {
  SA_11_MULTILINGUAL_PACK_LIST,
  VERIFICATION_STATUS_LABELS,
  getMultilingualPack,
  getRelevantTerminology,
  type BilingualDisplayMode,
  type SaTeachingLanguageId,
} from '../data/saCapsMultilingual.ts';
import {
  classifyResourceForCaps,
  type CapsResourceClassification,
} from '../lib/saCapsClassifier.ts';
import {
  computeSubjectAnalytics,
  findMatchingImportedCapsDocs,
  getOrCreateSubjectRecord,
  loadCapsProgressStore,
  saveCapsProgressStore,
  weekTag,
  type CapsProgressStoreState,
  type ImportedCapsReferenceMatch,
} from '../lib/saCapsAdaptive.ts';
import {
  requestCapsMultilingualSupplementApi,
  type CapsMultilingualSupplementResult,
} from '../lib/api.ts';
import { AndreLessonChat } from './AndreLessonChat.tsx';
import { NonLanguageLessonViewer } from './NonLanguageLessonViewer.tsx';

interface SaCapsLearningStudioProps {
  externalGrade?: SaCapsGradeKey;
  externalSubjectName?: string;
  externalJumpSeq?: number;
  onRecordAuditNote?: (note: string) => void;
}

type PanelViewKey = 'lesson' | 'examples' | 'activities' | 'quiz' | 'language_lab' | 'revision';

const TIER_LABELS: Record<CapsDifficultyTier, string> = {
  scaffolded: 'Scaffolded Support',
  standard: 'CAPS Standard',
  extension: 'Extension Challenge',
};

const PHASE_LABELS: Array<{ key: SaCapsPhaseKey; title: string }> = [
  { key: 'foundation', title: 'Foundation (Gr R–3)' },
  { key: 'intermediate', title: 'Intermediate (Gr 4–6)' },
  { key: 'senior', title: 'Senior (Gr 7–9)' },
  { key: 'fet', title: 'FET (Gr 10–12 · Matric)' },
];

export const SaCapsLearningStudio: React.FC<SaCapsLearningStudioProps> = ({
  externalGrade,
  externalSubjectName,
  externalJumpSeq,
  onRecordAuditNote,
}) => {
  const [store, setStore] = useState<CapsProgressStoreState>(() => loadCapsProgressStore());
  const [activePanel, setActivePanel] = useState<PanelViewKey>('lesson');
  const [expandedWeekTag, setExpandedWeekTag] = useState<string | null>(null);
  const weekRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lessonContentRef = useRef<HTMLDivElement | null>(null);
  const [revealedExamples, setRevealedExamples] = useState<Record<string, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Imported browser library / ADRE Studio matches + manual quick-classifier
  const [importedDocs, setImportedDocs] = useState<{
    totalImportedInLibrary: number;
    matches: ImportedCapsReferenceMatch[];
    allClassified: ImportedCapsReferenceMatch[];
  }>({ totalImportedInLibrary: 0, matches: [], allClassified: [] });
  const [showClassifierTool, setShowClassifierTool] = useState(false);
  const [classifyTitle, setClassifyTitle] = useState('');
  const [classifyText, setClassifyText] = useState('');
  const [classifyPreview, setClassifyPreview] = useState<CapsResourceClassification | null>(null);

  // Language Lab interactive state (reading comprehension, vocab reveal, writing hint)
  const [readingAnswers, setReadingAnswers] = useState<Record<string, number>>({});
  const [readingSubmitted, setReadingSubmitted] = useState(false);
  const [revealedVocabIds, setRevealedVocabIds] = useState<Record<string, boolean>>({});
  const [showWritingHint, setShowWritingHint] = useState(false);

  // On-demand multilingual AI supplement + translation QA state
  const [supplementFocus, setSupplementFocus] = useState<
    'bilingual_explanation' | 'reading_comprehension' | 'writing_exercise' | 'vocabulary_drill'
  >('bilingual_explanation');
  const [supplementBusy, setSupplementBusy] = useState(false);
  const [supplementError, setSupplementError] = useState<string | null>(null);
  const [supplementResult, setSupplementResult] = useState<{
    key: string;
    supplement: CapsMultilingualSupplementResult;
    model: string;
  } | null>(null);

  // Prefill prompt forwarded to Andre when learner taps an inline exercise
  const [andrePrefill, setAndrePrefill] = useState<{ text: string; seq: number } | null>(null);
  const [showExtraStudyTabs, setShowExtraStudyTabs] = useState(false);

  const selectedGrade = store.activeSelection.grade;
  const selectedSubjectId = store.activeSelection.subjectId;
  const selectedLanguageId = store.activeSelection.languageId || 'en';
  const teachingLanguageId: SaTeachingLanguageId = store.teachingLanguageId || 'en';
  const bilingualMode: BilingualDisplayMode = store.bilingualMode || 'bilingual';
  const selectedTerm = store.activeSelection.term;
  const selectedWeek = store.activeSelection.weekInTerm;

  const activePack = useMemo(
    () => getMultilingualPack(teachingLanguageId),
    [teachingLanguageId]
  );
  const ui = activePack.uiLabels;

  const gradeMeta = useMemo(() => getCapsGradeMeta(selectedGrade), [selectedGrade]);
  const subjectsForGrade = useMemo(() => getCapsSubjectsForGrade(selectedGrade), [selectedGrade]);

  const activeSubject: SaCapsSubjectSpec = useMemo(() => {
    return (
      subjectsForGrade.find((s) => s.id === selectedSubjectId) ||
      subjectsForGrade[0]
    );
  }, [subjectsForGrade, selectedSubjectId]);

  const availableLanguages = useMemo(() => {
    if (!activeSubject.isLanguage || !activeSubject.languageTier) return [];
    return getLanguagesForGradeAndTier(selectedGrade, activeSubject.languageTier);
  }, [activeSubject, selectedGrade]);

  const resolvedLanguageId = useMemo(() => {
    if (!activeSubject.isLanguage) return undefined;
    if (
      activeSubject.id === 'fet_sal' &&
      SA_FET_NON_OFFICIAL_SAL_OPTIONS.some((x) => x.id === selectedLanguageId)
    ) {
      return selectedLanguageId;
    }
    if (availableLanguages.some((l) => l.id === selectedLanguageId)) {
      return selectedLanguageId;
    }
    return availableLanguages[0]?.id || 'en';
  }, [activeSubject, availableLanguages, selectedLanguageId]);

  // Sync if user clicks a subject card in the Phase Directory below
  useEffect(() => {
    if (!externalGrade && !externalSubjectName) return;
    setStore((prev) => {
      const nextGrade = externalGrade || prev.activeSelection.grade;
      const list = getCapsSubjectsForGrade(nextGrade);
      let nextSubj = list.find((s) => s.id === prev.activeSelection.subjectId) || list[0];
      if (externalSubjectName) {
        const lower = externalSubjectName.toLowerCase();
        const hit =
          list.find((s) => s.name.toLowerCase() === lower) ||
          list.find((s) => lower.includes(s.shortName.toLowerCase())) ||
          list.find((s) => s.name.toLowerCase().includes(lower.split('(')[0].trim()));
        if (hit) nextSubj = hit;
      }
      const next: CapsProgressStoreState = {
        ...prev,
        activeSelection: {
          ...prev.activeSelection,
          grade: nextGrade,
          subjectId: nextSubj.id,
        },
      };
      saveCapsProgressStore(next);
      return next;
    });
    setActivePanel('lesson');
    setExpandedWeekTag(null);
  }, [externalGrade, externalSubjectName, externalJumpSeq]);

  const subjectRecord = useMemo(
    () => getOrCreateSubjectRecord(store, selectedGrade, activeSubject.id, resolvedLanguageId),
    [store, selectedGrade, activeSubject.id, resolvedLanguageId]
  );

  const analytics = useMemo(() => computeSubjectAnalytics(subjectRecord), [subjectRecord]);

  const lessonPackage = useMemo(
    () =>
      buildCapsWeeklyLessonPackage({
        grade: selectedGrade,
        subjectId: activeSubject.id,
        term: selectedTerm,
        weekInTerm: selectedWeek,
        languageId: resolvedLanguageId,
      }),
    [selectedGrade, activeSubject.id, selectedTerm, selectedWeek, resolvedLanguageId]
  );

  const termPreview = useMemo(
    () => getCapsTermSyllabusPreview(selectedGrade, activeSubject.id, selectedTerm, resolvedLanguageId),
    [selectedGrade, activeSubject.id, selectedTerm, resolvedLanguageId]
  );

  const currentWeekTag = weekTag(selectedTerm, selectedWeek);
  const currentQuizAttempt = subjectRecord.quizAttempts[currentWeekTag];
  const isCurrentWeekDone = Boolean(subjectRecord.completedWeeks[currentWeekTag]);
  const currentNote = subjectRecord.studyNotes[currentWeekTag] || '';
  const currentExerciseDraft = subjectRecord.exerciseDrafts[currentWeekTag];

  // Reset per-week UI toggles cleanly when switching week/subject/language
  useEffect(() => {
    setRevealedExamples({});
    setRevealedHints({});
    setRevealedSolutions({});
    setQuizAnswers({});
    setQuizSubmitted(false);
    setAndrePrefill(null);
    setShowExtraStudyTabs(false);
    setActivePanel('lesson');
    setSupplementError(null);
  }, [lessonPackage.key]);

  useEffect(() => {
    setReadingAnswers({});
    setReadingSubmitted(false);
    setRevealedVocabIds({});
    setShowWritingHint(false);
    setSupplementError(null);
  }, [teachingLanguageId]);

  // Match & auto-classify imported files in browser Library / ADRE Studio
  useEffect(() => {
    let active = true;
    void findMatchingImportedCapsDocs({
      grade: selectedGrade,
      subjectId: activeSubject.id,
      languageId: resolvedLanguageId,
      teachingLanguageId,
    }).then((res) => {
      if (active) setImportedDocs(res);
    });
    return () => {
      active = false;
    };
  }, [selectedGrade, activeSubject.id, resolvedLanguageId, teachingLanguageId]);

  const relevantTerminology = useMemo(
    () => getRelevantTerminology(teachingLanguageId, activeSubject.group, activeSubject.name),
    [teachingLanguageId, activeSubject.group, activeSubject.name]
  );

  const activeLangLabRecord = subjectRecord.languageLabByLang?.[teachingLanguageId] || {
    languageId: teachingLanguageId,
    masteredTermIds: [],
    writingDraft: '',
    updatedAt: '',
  };

  const updateTeachingLanguage = (nextLangId: SaTeachingLanguageId) => {
    setStore((prev) => {
      const next: CapsProgressStoreState = {
        ...prev,
        teachingLanguageId: nextLangId,
      };
      saveCapsProgressStore(next);
      return next;
    });
  };

  const updateBilingualMode = (nextMode: BilingualDisplayMode) => {
    setStore((prev) => {
      const next: CapsProgressStoreState = {
        ...prev,
        bilingualMode: nextMode,
      };
      saveCapsProgressStore(next);
      return next;
    });
  };

  const updateStoreSelection = (
    patch: Partial<CapsProgressStoreState['activeSelection']>
  ) => {
    setStore((prev) => {
      const nextGrade = patch.grade || prev.activeSelection.grade;
      const list = getCapsSubjectsForGrade(nextGrade);
      const requestedId = patch.subjectId || prev.activeSelection.subjectId;
      const resolvedSubj =
        list.find((s) => s.id === requestedId) ||
        list.find((s) => s.shortName === activeSubject.shortName) ||
        list[0];

      const next: CapsProgressStoreState = {
        ...prev,
        activeSelection: {
          grade: nextGrade,
          subjectId: resolvedSubj.id,
          languageId: patch.languageId ?? prev.activeSelection.languageId ?? 'en',
          term: patch.term ?? prev.activeSelection.term,
          weekInTerm: patch.weekInTerm ?? prev.activeSelection.weekInTerm,
        },
      };
      saveCapsProgressStore(next);
      return next;
    });
  };

  const mutateSubjectRecord = (
    updater: (rec: ReturnType<typeof getOrCreateSubjectRecord>) => ReturnType<typeof getOrCreateSubjectRecord>
  ) => {
    setStore((prev) => {
      const cur = getOrCreateSubjectRecord(prev, selectedGrade, activeSubject.id, resolvedLanguageId);
      const updated = {
        ...updater(cur),
        lastTerm: selectedTerm,
        lastWeekInTerm: selectedWeek,
        updatedAt: new Date().toISOString(),
      };
      const next: CapsProgressStoreState = {
        ...prev,
        subjects: {
          ...prev.subjects,
          [updated.subjectKey]: updated,
        },
      };
      saveCapsProgressStore(next);
      return next;
    });
  };

  const handleGradeQuiz = () => {
    const totalCount = lessonPackage.quiz.length;
    let correctCount = 0;
    const missedSkillTags: string[] = [];

    for (const q of lessonPackage.quiz) {
      if (quizAnswers[q.id] === q.correctIndex) {
        correctCount++;
      } else {
        missedSkillTags.push(q.skillTag);
      }
    }

    const scorePct = Math.round((correctCount / totalCount) * 100);
    setQuizSubmitted(true);

    mutateSubjectRecord((rec) => ({
      ...rec,
      completedWeeks: {
        ...rec.completedWeeks,
        [currentWeekTag]: scorePct >= 50 ? true : Boolean(rec.completedWeeks[currentWeekTag]),
      },
      quizAttempts: {
        ...rec.quizAttempts,
        [currentWeekTag]: {
          weekKey: currentWeekTag,
          term: selectedTerm,
          weekInTerm: selectedWeek,
          atpTopic: lessonPackage.atpTopic,
          scorePct,
          correctCount,
          totalCount,
          missedSkillTags,
          answeredAt: new Date().toISOString(),
        },
      },
    }));

    onRecordAuditNote?.(
      `[SA CAPS] ${lessonPackage.gradeLabel} ${lessonPackage.subjectTitle} (${currentWeekTag}) quiz scored ${scorePct}% (${correctCount}/${totalCount}).`
    );
  };

  const handleToggleWeekComplete = () => {
    const nextVal = !isCurrentWeekDone;
    mutateSubjectRecord((rec) => ({
      ...rec,
      completedWeeks: {
        ...rec.completedWeeks,
        [currentWeekTag]: nextVal,
      },
    }));
  };

  const handleSaveExerciseDraft = (tier: CapsDifficultyTier, response: string, selfChecked: boolean) => {
    mutateSubjectRecord((rec) => ({
      ...rec,
      exerciseDrafts: {
        ...rec.exerciseDrafts,
        [currentWeekTag]: {
          weekKey: currentWeekTag,
          tier,
          response,
          selfChecked,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const handleSaveNote = (text: string) => {
    mutateSubjectRecord((rec) => ({
      ...rec,
      studyNotes: {
        ...rec.studyNotes,
        [currentWeekTag]: text,
      },
    }));
  };

  const handleSetTierPreference = (pref: CapsDifficultyTier | 'auto') => {
    mutateSubjectRecord((rec) => ({
      ...rec,
      manualTierOverride: pref,
    }));
  };

  const handleGoNextWeek = () => {
    let nextTag: string | null = null;
    if (selectedWeek < 10) {
      const nextWeek = selectedWeek + 1;
      updateStoreSelection({ weekInTerm: nextWeek });
      nextTag = weekTag(selectedTerm, nextWeek);
    } else if (selectedTerm < 4) {
      const nextTerm = (selectedTerm + 1) as 1 | 2 | 3 | 4;
      updateStoreSelection({ term: nextTerm, weekInTerm: 1 });
      nextTag = weekTag(nextTerm, 1);
    }
    setActivePanel('lesson');
    if (nextTag) {
      setExpandedWeekTag(nextTag);
      requestAnimationFrame(() => {
        weekRowRefs.current[nextTag!]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleGradeReadingQuiz = () => {
    const qs = activePack.readingActivity.questions;
    const correct = qs.reduce((acc, q) => (readingAnswers[q.id] === q.correctIndex ? acc + 1 : acc), 0);
    const pct = Math.round((correct / Math.max(1, qs.length)) * 100);
    setReadingSubmitted(true);
    mutateSubjectRecord((rec) => {
      const prevMap = rec.languageLabByLang || {};
      const prevEntry = prevMap[teachingLanguageId] || {
        languageId: teachingLanguageId,
        masteredTermIds: [],
        writingDraft: '',
        updatedAt: '',
      };
      return {
        ...rec,
        languageLabByLang: {
          ...prevMap,
          [teachingLanguageId]: {
            ...prevEntry,
            readingScorePct: pct,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
    onRecordAuditNote?.(
      `[SA CAPS Multilingual] ${activePack.name} reading comprehension scored ${pct}% (${correct}/${qs.length}).`
    );
  };

  const handleSaveWritingDraft = (draft: string) => {
    mutateSubjectRecord((rec) => {
      const prevMap = rec.languageLabByLang || {};
      const prevEntry = prevMap[teachingLanguageId] || {
        languageId: teachingLanguageId,
        masteredTermIds: [],
        updatedAt: '',
      };
      return {
        ...rec,
        languageLabByLang: {
          ...prevMap,
          [teachingLanguageId]: {
            ...prevEntry,
            writingDraft: draft,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleToggleTermMastered = (termId: string) => {
    mutateSubjectRecord((rec) => {
      const prevMap = rec.languageLabByLang || {};
      const prevEntry = prevMap[teachingLanguageId] || {
        languageId: teachingLanguageId,
        masteredTermIds: [],
        writingDraft: '',
        updatedAt: '',
      };
      const exists = prevEntry.masteredTermIds.includes(termId);
      const nextTerms = exists
        ? prevEntry.masteredTermIds.filter((id) => id !== termId)
        : [...prevEntry.masteredTermIds, termId];
      return {
        ...rec,
        languageLabByLang: {
          ...prevMap,
          [teachingLanguageId]: {
            ...prevEntry,
            masteredTermIds: nextTerms,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleGenerateMultilingualSupplement = async () => {
    setSupplementBusy(true);
    setSupplementError(null);
    try {
      const res = await requestCapsMultilingualSupplementApi({
        gradeLabel: lessonPackage.gradeLabel,
        subjectTitle: lessonPackage.subjectTitle,
        term: selectedTerm,
        weekInTerm: selectedWeek,
        atpTopic: lessonPackage.atpTopic,
        capsStrand: lessonPackage.capsStrand,
        teachingLanguageId,
        teachingLanguageName: activePack.name,
        nativeName: activePack.nativeName,
        languageFamily: activePack.family,
        orthographySystem: activePack.orthographySystem,
        focusMode: supplementFocus,
        difficultyTier: analytics.recommendedTier,
        existingGlossaryTerms: relevantTerminology.slice(0, 8).map((t) => ({
          englishTerm: t.englishTerm,
          targetTerm: t.targetTerm,
        })),
      });
      setSupplementResult({
        key: `${lessonPackage.key}::${teachingLanguageId}`,
        supplement: res.supplement,
        model: res.model,
      });
      onRecordAuditNote?.(
        `[SA CAPS Multilingual] Generated ${activePack.name} bilingual supplement (${supplementFocus}) for ${lessonPackage.gradeLabel} ${lessonPackage.subjectTitle} ${currentWeekTag}. QA confidence: ${res.supplement.translationQualityCheck.overallConfidence}.`
      );
    } catch (err: any) {
      setSupplementError(
        err?.message || 'Unable to generate multilingual supplement right now. Curated local packs remain available.'
      );
    } finally {
      setSupplementBusy(false);
    }
  };

  const handleClassifyPastedResource = () => {
    const t = classifyTitle.trim();
    const x = classifyText.trim();
    if (!t && !x) return;
    setClassifyPreview(
      classifyResourceForCaps({
        title: t || 'Pasted resource',
        text: x,
        fallbackGrade: selectedGrade,
      })
    );
  };

  const handleUploadClassifyFile = async (file: File | null) => {
    if (!file) return;
    try {
      const content = await file.text();
      setClassifyTitle(file.name);
      setClassifyText(content.slice(0, 4000));
      setClassifyPreview(
        classifyResourceForCaps({
          title: file.name,
          text: content.slice(0, 4000),
          fallbackGrade: selectedGrade,
        })
      );
    } catch {
      setClassifyPreview(
        classifyResourceForCaps({
          title: file.name,
          text: '',
          fallbackGrade: selectedGrade,
        })
      );
    }
  };

  // Order the 3 activities so the learner's adapted tier appears first!
  const orderedActivities = useMemo(() => {
    const target = analytics.recommendedTier;
    return [...lessonPackage.activities].sort((a, b) => {
      if (a.tier === target && b.tier !== target) return -1;
      if (b.tier === target && a.tier !== target) return 1;
      return 0;
    });
  }, [lessonPackage.activities, analytics.recommendedTier]);

  const activeSubjectTitle = getCapsSubjectDisplayTitle(activeSubject, resolvedLanguageId);
  const weeklyHours = getCapsWeeklyHours(activeSubject, selectedGrade);
  const activeSubjectKey = buildSubjectSelectionKey(selectedGrade, activeSubject.id, resolvedLanguageId);

  return (
    <section className="w-full min-w-0 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      {/* Studio Top Bar */}
      <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              South African DBE CAPS · 11 Official Languages · Grades R–12
            </div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-50 break-words">
              {gradeMeta.label} · {activeSubjectTitle}
            </h2>
            <p className="text-xs text-stone-600 dark:text-zinc-300 max-w-3xl break-words">
              {gradeMeta.phaseLabel} · {weeklyHours}h/week · {activeSubject.capsDocumentRef}
            </p>
          </div>

          <div className="min-w-0 sm:text-right space-y-0.5 shrink-0">
            <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100 font-mono tabular-nums">
              Mastery {analytics.masteryPct}% · {analytics.dbeLevelCode.label}
            </div>
            <div className="text-xs text-stone-500 dark:text-zinc-400 font-mono tabular-nums">
              {analytics.completedCount}/40 weeks · {TIER_LABELS[analytics.recommendedTier]}
            </div>
          </div>
        </div>

        {/* Multilingual Teaching Language & Bilingual Mode Bar (all 11 official SA languages) */}
        <div className="p-3 sm:p-4 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-zinc-100">
              <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>{ui.teachingLanguage}: {activePack.name}</span>
              {activePack.nativeName !== activePack.name && (
                <span className="font-normal text-stone-500 dark:text-zinc-400">
                  · {activePack.nativeName}
                </span>
              )}
            </div>
            <div className="text-xs text-stone-500 dark:text-zinc-400">
              {activePack.family} · {activePack.isoCode}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-6 min-w-0">
              <label htmlFor="caps-teaching-language-select" className="sr-only">
                {ui.teachingLanguage}
              </label>
              <select
                id="caps-teaching-language-select"
                value={teachingLanguageId}
                onChange={(e) => updateTeachingLanguage(e.target.value as SaTeachingLanguageId)}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
              >
                {SA_11_MULTILINGUAL_PACK_LIST.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.name} ({lang.family}) — {lang.languageCoverageStatus.terminologyGlossary === 'curated_core' ? 'Core pack active' : 'Expanding pack'}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-6 min-w-0 grid grid-cols-3 gap-1 p-1 bg-stone-200/70 dark:bg-zinc-900 rounded-lg">
              {(
                [
                  { id: 'bilingual' as const, label: 'Bilingual' },
                  { id: 'target_focus' as const, label: activePack.id === 'en' ? 'English' : activePack.name.split(' ')[0] },
                  { id: 'english_reference' as const, label: 'English Ref' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateBilingualMode(m.id)}
                  className={`min-h-[38px] px-2 py-1 rounded-md text-xs font-semibold truncate transition-colors ${
                    bilingualMode === m.id
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-50 shadow-sm'
                      : 'text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1 text-xs text-stone-600 dark:text-zinc-300 break-words">
            {bilingualMode !== 'english_reference' && (
              <div className="font-medium text-stone-800 dark:text-zinc-100">
                {activePack.greetingHeader}
              </div>
            )}
            {bilingualMode === 'bilingual' && teachingLanguageId !== 'en' && (
              <div className="text-stone-500 dark:text-zinc-400">
                {activePack.greetingEnglish}
              </div>
            )}
            <div className="text-stone-500 dark:text-zinc-400">
              Coverage: {activePack.languageCoverageStatus.note}
            </div>
            <div className="text-stone-500 dark:text-zinc-400">
              Orthography: {activePack.orthographySystem} · {activePack.keyDiacriticsAndSounds}
            </div>
          </div>
        </div>

        {/* Grade R–12 Instant Selector Ribbon */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-700 dark:text-zinc-300">
              1. Select Grade (Grade R – Grade 12)
            </span>
            <span className="text-xs text-stone-500 dark:text-zinc-400 break-words">
              {gradeMeta.typicalAge} · {gradeMeta.assessmentStructure}
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
            {SA_CAPS_GRADES.map((g) => {
              const active = g.key === selectedGrade;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => updateStoreSelection({ grade: g.key })}
                  className={`min-h-[44px] px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors font-mono tabular-nums ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-stone-50 dark:bg-zinc-950 border-stone-200 dark:border-zinc-800 text-stone-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {g.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Subject + Official Language Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
          <div className={activeSubject.isLanguage ? 'lg:col-span-7' : 'lg:col-span-12'}>
            <label
              htmlFor="caps-subject-select"
              className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400 mb-1"
            >
              2. Select {gradeMeta.label} Subject ({subjectsForGrade.length} official CAPS subjects available)
            </label>
            <select
              id="caps-subject-select"
              value={activeSubject.id}
              onChange={(e) => updateStoreSelection({ subjectId: e.target.value })}
              className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
            >
              {subjectsForGrade.map((subj) => {
                const subRec = store.subjects[buildSubjectSelectionKey(selectedGrade, subj.id, subj.isLanguage ? resolvedLanguageId : undefined)];
                const doneCount = subRec ? Object.values(subRec.completedWeeks).filter(Boolean).length : 0;
                return (
                  <option key={subj.id} value={subj.id}>
                    {subj.isCompulsory ? '[Core] ' : '[Elective] '}
                    {subj.name} — {getCapsWeeklyHours(subj, selectedGrade)}h/wk
                    {doneCount > 0 ? ` (${doneCount}/40 wks)` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {activeSubject.isLanguage && (
            <div className="lg:col-span-5">
              <label
                htmlFor="caps-language-select"
                className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400 mb-1"
              >
                3. Select Official Language ({activeSubject.languageTier})
              </label>
              <select
                id="caps-language-select"
                value={resolvedLanguageId || 'en'}
                onChange={(e) => updateStoreSelection({ languageId: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
              >
                {availableLanguages.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.name} ({lang.family})
                  </option>
                ))}
                {activeSubject.id === 'fet_sal' &&
                  SA_FET_NON_OFFICIAL_SAL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name} (CAPS FET Elective)
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Independent Subject Progress Summary Bar */}
        <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <div className="font-semibold text-stone-900 dark:text-zinc-100">
              Independent Subject Progress · {activeSubjectTitle}
            </div>
            <div className="text-stone-600 dark:text-zinc-300">
              {analytics.nextActionSummary}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(analytics.nextRecommendedTerm !== selectedTerm ||
              analytics.nextRecommendedWeek !== selectedWeek) && (
              <button
                type="button"
                onClick={() => {
                  updateStoreSelection({
                    term: analytics.nextRecommendedTerm,
                    weekInTerm: analytics.nextRecommendedWeek,
                  });
                  setActivePanel('lesson');
                }}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <span>
                  Jump to T{analytics.nextRecommendedTerm} · W{analytics.nextRecommendedWeek}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <select
              aria-label="Difficulty adaptation preference"
              value={subjectRecord.manualTierOverride || 'auto'}
              onChange={(e) => handleSetTierPreference(e.target.value as CapsDifficultyTier | 'auto')}
              className="min-h-[44px] px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-stone-800 dark:text-zinc-200"
            >
              <option value="auto">Adaptive Tier: Auto ({TIER_LABELS[analytics.recommendedTier]})</option>
              <option value="scaffolded">Force: Scaffolded Support</option>
              <option value="standard">Force: CAPS Standard</option>
              <option value="extension">Force: Extension Challenge</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Inline Accordion Workspace: Term/Week ATP Sequence opens one lesson directly below the tapped button */}
      <div className="divide-y divide-stone-200 dark:divide-zinc-800">
        {/* Term selector (1–4) + Knowledge Gaps */}
        <div className="bg-stone-50/70 dark:bg-zinc-950/60 p-4 space-y-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400 mb-1.5">
              Annual Teaching Plan · Term (1–4)
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {([1, 2, 3, 4] as const).map((t) => {
                const active = selectedTerm === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      updateStoreSelection({ term: t, weekInTerm: 1 });
                      setExpandedWeekTag(null);
                    }}
                    className={`min-h-[44px] rounded-lg border text-xs font-semibold transition-colors font-mono tabular-nums ${
                      active
                        ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-stone-900 dark:border-zinc-100'
                        : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Term {t}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
            <span className="font-semibold uppercase tracking-wide">
              Term {selectedTerm} Teaching Weeks (1–10) — Tap a week to open below it
            </span>
            <span className="font-mono tabular-nums">
              Weeks {(selectedTerm - 1) * 10 + 1}–{selectedTerm * 10}
            </span>
          </div>

          {/* Detected Knowledge Gaps for THIS subject */}
          {analytics.knowledgeGaps.length > 0 && (
            <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-600 dark:text-zinc-300 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Knowledge Gaps ({activeSubject.shortName})
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {analytics.knowledgeGaps.slice(0, 4).map((gap) => (
                  <li
                    key={gap.skillTag}
                    className="p-2 rounded-md bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-stone-800 dark:text-zinc-200"
                  >
                    <div className="font-semibold">{gap.skillTag}</div>
                    <div className="text-stone-600 dark:text-zinc-400 font-mono tabular-nums">
                      Missed {gap.occurrences}× · {gap.lastSeenWeekKey} ({gap.latestScorePct}%)
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Single-open Week Accordions */}
        <div className="p-3 sm:p-4 space-y-2 bg-stone-50/40 dark:bg-zinc-950/30">
          {termPreview.map((entry, idx) => {
            const wNum = idx + 1;
            const tag = weekTag(selectedTerm, wNum);
            const isExpanded = expandedWeekTag === tag;
            const isDone = Boolean(subjectRecord.completedWeeks[tag]);
            const qAttempt = subjectRecord.quizAttempts[tag];
            const isChecked = entry.verificationStatus === 'checked';

            return (
              <div
                key={tag}
                ref={(el) => {
                  weekRowRefs.current[tag] = el;
                }}
                className={`scroll-mt-24 rounded-xl border overflow-hidden transition-colors ${
                  isExpanded
                    ? 'border-emerald-500 dark:border-emerald-700 bg-white dark:bg-zinc-900 shadow-xs'
                    : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => {
                    if (isExpanded) {
                      setExpandedWeekTag(null);
                      return;
                    }
                    updateStoreSelection({ weekInTerm: wNum });
                    setExpandedWeekTag(tag);
                    setActivePanel('lesson');
                    requestAnimationFrame(() => {
                      weekRowRefs.current[tag]?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    });
                  }}
                  className={`w-full min-h-[52px] text-left p-3 transition-colors flex items-start gap-2.5 ${
                    isExpanded
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                      : 'hover:bg-stone-50 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-6 h-6 shrink-0 rounded-md flex items-center justify-center text-[11px] font-bold font-mono tabular-nums ${
                      isDone
                        ? 'bg-emerald-700 text-white'
                        : isExpanded
                          ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300'
                    }`}
                  >
                    {isDone ? <Check className="w-3.5 h-3.5" /> : wNum}
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-zinc-100 leading-snug">
                        {entry.topic}
                      </span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-sm border text-[10px] font-semibold whitespace-nowrap ${
                          isChecked
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                            : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        {isChecked ? 'Checked' : 'Not yet checked'}
                      </span>
                    </span>
                    <span className="block text-[11px] text-stone-500 dark:text-zinc-400 font-mono tabular-nums">
                      Week {wNum} · {entry.strand}
                      {qAttempt ? ` · Quiz ${qAttempt.scorePct}%` : ''}
                      {isChecked && entry.sourceRef ? ` · ${entry.sourceRef}` : ''}
                    </span>
                  </span>
                  <span className="mt-1 shrink-0 text-stone-500 dark:text-zinc-400">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </span>
                </button>

                {isExpanded && selectedWeek === wNum && (
                  <div
                    ref={lessonContentRef}
                    className="scroll-mt-24 border-t border-stone-200 dark:border-zinc-800 p-4 sm:p-5 space-y-5"
                  >
                    {/* Week Header */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                          <span>
                            Term {lessonPackage.term} · Week {lessonPackage.weekInTerm} (Annual Week {lessonPackage.annualWeek}/40) · {lessonPackage.capsStrand}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-sm border font-sans text-[11px] font-semibold ${
                              lessonPackage.verificationStatus === 'checked'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                                : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            {lessonPackage.verificationStatus === 'checked'
                              ? `Checked${lessonPackage.sourceRef ? ` · ${lessonPackage.sourceRef}` : ''}`
                              : 'Not yet checked'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleToggleWeekComplete}
                          className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
                            isCurrentWeekDone
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-stone-50 dark:bg-zinc-950 border-stone-300 dark:border-zinc-700 text-stone-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{isCurrentWeekDone ? 'Week Completed' : 'Mark Week Complete'}</span>
                        </button>
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-stone-900 dark:text-zinc-50">
                        {lessonPackage.atpTopic}
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-zinc-300">
                        {lessonPackage.supplementaryNote}
                      </p>
                      {lessonPackage.verificationStatus !== 'checked' && (
                        <p className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] text-amber-900 dark:text-amber-200">
                          Not yet checked against the official DBE CAPS Annual Teaching Plan or marking memorandum. Double-check topics, steps, and answers with your teacher and official DBE documents.
                        </p>
                      )}
                    </div>

                    {/* Weekly study tools: collapsed quietly for structured non-language lessons to avoid double tab bars */}
                    {(!activeSubject.isLanguage && lessonPackage.structuredLesson && !showExtraStudyTabs && activePanel === 'lesson') ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setShowExtraStudyTabs(true)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/80 dark:bg-zinc-950 text-xs font-medium text-stone-600 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          <span>More study tools (Examples · Exercises · Quiz · Revision)</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {!activeSubject.isLanguage && lessonPackage.structuredLesson && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setActivePanel('lesson');
                                setShowExtraStudyTabs(false);
                              }}
                              className="text-[11px] font-medium text-stone-500 dark:text-zinc-400 hover:text-stone-800 dark:hover:text-zinc-200 inline-flex items-center gap-1"
                            >
                              <ChevronDown className="w-3 h-3" />
                              <span>Hide extra study tools</span>
                            </button>
                          </div>
                        )}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                          {(
                            [
                              { id: 'lesson' as const, label: ui.lessonTab, icon: BookOpen },
                              { id: 'examples' as const, label: ui.examplesTab, icon: Lightbulb },
                              { id: 'activities' as const, label: ui.exercisesTab, icon: PenLine },
                              { id: 'quiz' as const, label: ui.quizTab, icon: HelpCircle },
                              { id: 'language_lab' as const, label: ui.languageLabTab, icon: Languages },
                              { id: 'revision' as const, label: ui.revisionTab, icon: RotateCcw },
                            ] as const
                          ).map((tabItem) => {
                            const Icon = tabItem.icon;
                            const active = activePanel === tabItem.id;
                            return (
                              <button
                                key={tabItem.id}
                                type="button"
                                onClick={() => {
                                  setActivePanel(tabItem.id);
                                  requestAnimationFrame(() => {
                                    lessonContentRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  });
                                }}
                                className={`min-h-[44px] min-w-0 px-2.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                                  active
                                    ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-stone-900 dark:border-zinc-100'
                                    : 'bg-stone-50 dark:bg-zinc-950 border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{tabItem.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

          {/* Panel 1: Lesson & Explanations */}
          {activePanel === 'lesson' && (
            <div className="space-y-4">
              {!activeSubject.isLanguage && lessonPackage.structuredLesson ? (
                <NonLanguageLessonViewer
                  key={lessonPackage.key}
                  lessonPackage={lessonPackage}
                  onReplyToAndre={(promptText) => {
                    setAndrePrefill((prev) => ({
                      text: promptText,
                      seq: (prev?.seq || 0) + 1,
                    }));
                  }}
                />
              ) : (
                <>
                  {/* Textbook-inspired dashed Summary: key concepts card */}
                  {lessonPackage.lessonSections.length > 0 && (
                    <div className="p-4 sm:p-5 rounded-xl border-2 border-dashed border-stone-400/80 dark:border-zinc-600 bg-stone-50/80 dark:bg-zinc-950/60 space-y-3">
                      <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                      Summary
                    </div>
                    <h4 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                      Key concepts for this week
                    </h4>
                  </div>
                  <ol className="space-y-3 list-none pl-0">
                    {lessonPackage.lessonSections.map((sec, idx) => (
                      <li key={idx} className="space-y-1.5 text-xs text-stone-800 dark:text-zinc-200">
                        <div className="flex gap-2.5 items-start">
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-stone-900 dark:text-zinc-100">
                            {sec.heading}
                          </span>
                        </div>
                        <div className="ml-5 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-center font-medium text-stone-900 dark:text-zinc-100">
                          {sec.keyRule}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2">
                <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                  Learning Objectives ({lessonPackage.gradeLabel})
                </div>
                <ul className="space-y-1 text-xs text-stone-700 dark:text-zinc-300 list-disc pl-4">
                  {lessonPackage.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                {lessonPackage.lessonSections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5"
                  >
                    <h4 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                      {sec.heading}
                    </h4>
                    <p className="text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">
                      {sec.body}
                    </p>
                    <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-xs text-center text-emerald-950 dark:text-emerald-200 font-medium">
                      {sec.keyRule}
                    </div>
                  </div>
                ))}
              </div>

              {/* Textbook-inspired shaded inline Exercise box */}
              {orderedActivities[0] && (
                <div className="p-4 rounded-xl border-l-4 border-stone-800 dark:border-zinc-200 bg-stone-100 dark:bg-zinc-800/70 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-bold">
                        Exercise
                      </span>
                      <span className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                        {orderedActivities[0].title}
                      </span>
                    </div>
                    <span className="text-[11px] text-stone-500 dark:text-zinc-400">
                      {orderedActivities[0].tierLabel} · ~{orderedActivities[0].estimatedMinutes} min
                    </span>
                  </div>
                  <p className="text-xs text-stone-800 dark:text-zinc-200 leading-relaxed">
                    {orderedActivities[0].instructions}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAndrePrefill((prev) => ({
                          text: `For "${orderedActivities[0].title}", here is my attempt: `,
                          seq: (prev?.seq || 0) + 1,
                        }))
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Reply to Andre with your answer</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePanel('activities')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-xs font-semibold text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      All exercises
                    </button>
                  </div>
                </div>
              )}

              {/* Key Terms & Bilingual Subject Terminology */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                    {ui.essentialTerminology} · {activePack.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePanel('language_lab')}
                    className="min-h-[36px] text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Open Language Lab
                  </button>
                </div>

                {teachingLanguageId !== 'en' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {relevantTerminology.slice(0, 4).map((bt) => (
                      <div
                        key={bt.id}
                        className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs space-y-1 min-w-0 break-words"
                      >
                        <div className="font-bold text-stone-900 dark:text-zinc-100">
                          {bilingualMode === 'english_reference'
                            ? bt.englishTerm
                            : bilingualMode === 'target_focus'
                              ? bt.targetTerm
                              : `${bt.targetTerm} / ${bt.englishTerm}`}
                        </div>
                        <div className="text-stone-600 dark:text-zinc-300">
                          {bt.englishMeaning}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                          {bt.domain} · {VERIFICATION_STATUS_LABELS[bt.verificationStatus]}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {lessonPackage.keyTerms.map((kt) => (
                    <div
                      key={kt.term}
                      className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs space-y-1 min-w-0 break-words"
                    >
                      <div className="font-bold text-stone-900 dark:text-zinc-100">{kt.term}</div>
                      <div className="text-stone-600 dark:text-zinc-300">{kt.meaning}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* On-Demand Bilingual Supplement Generator with Translation Quality Checks */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <Languages className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>{ui.generateSupplement} ({activePack.name})</span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-zinc-400 break-words">
                    {ui.supplementaryDisclaimer}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Multilingual supplement focus"
                    value={supplementFocus}
                    onChange={(e) =>
                      setSupplementFocus(
                        e.target.value as
                          | 'bilingual_explanation'
                          | 'reading_comprehension'
                          | 'writing_exercise'
                          | 'vocabulary_drill'
                      )
                    }
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-medium text-stone-900 dark:text-zinc-100"
                  >
                    <option value="bilingual_explanation">Bilingual Explanation + Example</option>
                    <option value="reading_comprehension">Reading &amp; Comprehension Practice</option>
                    <option value="writing_exercise">Writing &amp; Grammar Exercise</option>
                    <option value="vocabulary_drill">Vocabulary &amp; Terminology Drill</option>
                  </select>
                  <button
                    type="button"
                    disabled={supplementBusy}
                    onClick={handleGenerateMultilingualSupplement}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{supplementBusy ? 'Generating & Checking...' : `Generate in ${activePack.name}`}</span>
                  </button>
                </div>

                {supplementError && (
                  <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2 break-words">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Live Bilingual Supplement Unavailable</div>
                      <div>{supplementError}</div>
                    </div>
                  </div>
                )}

                {supplementResult &&
                  supplementResult.key === `${lessonPackage.key}::${teachingLanguageId}` && (
                    <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-3 text-xs break-words">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-stone-900 dark:text-zinc-100">
                          {supplementResult.supplement.titleTarget}
                          {bilingualMode === 'bilingual' &&
                            supplementResult.supplement.titleEnglish !== supplementResult.supplement.titleTarget && (
                              <span className="font-normal text-stone-500 dark:text-zinc-400">
                                {' '}· {supplementResult.supplement.titleEnglish}
                              </span>
                            )}
                        </div>
                        <div className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                          AI draft — verify with teacher · {supplementResult.model}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-1">
                          <div className="font-semibold text-stone-800 dark:text-zinc-200">
                            {activePack.name}
                          </div>
                          <p className="text-stone-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                            {supplementResult.supplement.explanationTarget}
                          </p>
                        </div>
                        {bilingualMode !== 'target_focus' && (
                          <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-1">
                            <div className="font-semibold text-stone-800 dark:text-zinc-200">
                              English Reference
                            </div>
                            <p className="text-stone-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                              {supplementResult.supplement.explanationEnglish}
                            </p>
                          </div>
                        )}
                      </div>

                      {supplementResult.supplement.keyTerminology.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-semibold text-stone-900 dark:text-zinc-100">
                            Preserved Terminology &amp; Confidence
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {supplementResult.supplement.keyTerminology.map((t, i) => (
                              <div
                                key={i}
                                className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-0.5"
                              >
                                <div className="font-bold text-stone-900 dark:text-zinc-100">
                                  {t.targetTerm} · {t.englishTerm}
                                </div>
                                <div className="text-stone-600 dark:text-zinc-300">{t.meaningNote}</div>
                                <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                                  Preserved: {t.preservedOriginalTerm} · Confidence: {t.confidence}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          Translation Quality Check · Overall confidence:{' '}
                          {supplementResult.supplement.translationQualityCheck.overallConfidence}
                        </div>
                        <div className="text-stone-600 dark:text-zinc-300">
                          Back-translation audit:{' '}
                          {supplementResult.supplement.translationQualityCheck.backTranslationCheck}
                        </div>
                        <div className="text-stone-600 dark:text-zinc-300">
                          Orthography &amp; grammar:{' '}
                          {supplementResult.supplement.translationQualityCheck.orthographyAndGrammarNotes}
                        </div>
                        {supplementResult.supplement.translationQualityCheck.uncertainPhrases.length > 0 && (
                          <div className="text-amber-800 dark:text-amber-300">
                            Flagged for teacher check:{' '}
                            {supplementResult.supplement.translationQualityCheck.uncertainPhrases.join(' · ')}
                          </div>
                        )}
                        <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                          {supplementResult.supplement.translationQualityCheck.verificationNotice}
                        </div>
                      </div>
                    </div>
                  )}
              </div>

              {/* Matching Imported Library / ADRE Docs + Automatic Classifier */}
              <div className="p-3.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>Imported Resources · Auto-Classified</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                      {importedDocs.totalImportedInLibrary} file(s) scanned
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowClassifierTool((v) => !v)}
                      className="min-h-[38px] px-2.5 py-1 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200"
                    >
                      {showClassifierTool ? 'Hide Classifier' : 'Classify Text / File'}
                    </button>
                  </div>
                </div>

                {showClassifierTool && (
                  <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={classifyTitle}
                        onChange={(e) => setClassifyTitle(e.target.value)}
                        placeholder="Resource filename or title (e.g. Gr10_isiZulu_HL_Term1.txt)"
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-stone-900 dark:text-zinc-100"
                      />
                      <label className="min-h-[44px] px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-stone-800 dark:text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload .txt/.md</span>
                        <input
                          type="file"
                          accept=".txt,.md,.csv,.json"
                          className="sr-only"
                          onChange={(e) => void handleUploadClassifyFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={3}
                      value={classifyText}
                      onChange={(e) => setClassifyText(e.target.value)}
                      placeholder="Paste an excerpt in any of the 11 official SA languages to auto-detect language, grade, subject, and CAPS topics..."
                      className="w-full p-2.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-stone-900 dark:text-zinc-100"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleClassifyPastedResource}
                        className="min-h-[44px] px-3.5 py-2 rounded-lg bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
                      >
                        Run Auto-Classification
                      </button>
                    </div>

                    {classifyPreview && (
                      <div className="p-3 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-1.5 break-words">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          {classifyPreview.detectedLanguageLabel} ({classifyPreview.languageConfidence} confidence) ·{' '}
                          {classifyPreview.detectedGradeLabel} · {classifyPreview.detectedSubjectTitle}
                        </div>
                        {classifyPreview.languageMatchedMarkers.length > 0 && (
                          <div className="text-stone-500 dark:text-zinc-400">
                            Markers: {classifyPreview.languageMatchedMarkers.join(', ')}
                          </div>
                        )}
                        {classifyPreview.matchedTopics.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="font-medium text-stone-800 dark:text-zinc-200">
                              Matched CAPS Topics:
                            </div>
                            {classifyPreview.matchedTopics.map((mt, idx) => (
                              <div key={idx} className="text-stone-600 dark:text-zinc-300">
                                T{mt.term} W{mt.weekInTerm} · {mt.topic}
                              </div>
                            ))}
                          </div>
                        )}
                        {classifyPreview.uncertaintyNotes.length > 0 && (
                          <div className="text-amber-800 dark:text-amber-300">
                            Review note: {classifyPreview.uncertaintyNotes.join(' ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {importedDocs.matches.length === 0 ? (
                  <p className="text-xs text-stone-500 dark:text-zinc-400 break-words">
                    No files matching {lessonPackage.gradeLabel} {lessonPackage.subjectTitle} were found in your browser Library or ADRE Studio yet. Import official DBE CAPS/ATP PDFs or use Classify Text / File above to inspect resource alignment.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {importedDocs.matches.map((m) => (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs space-y-1 break-words"
                      >
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          {m.name} · {m.source === 'library_db' ? 'Library File' : 'ADRE Studio'}
                        </div>
                        <div className="text-stone-500 dark:text-zinc-400">
                          {m.classification.detectedLanguageLabel} ({m.classification.languageConfidence}) ·{' '}
                          {m.classification.detectedGradeLabel} · {m.classification.detectedSubjectTitle}
                        </div>
                        <div className="text-stone-600 dark:text-zinc-300">
                          {m.excerpt}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel('examples')}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Proceed to Worked Examples</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      )}

          {/* Panel 2: Worked Examples (Attempt-First Reveal) */}
          {activePanel === 'examples' && (
            <div className="space-y-4">
              <div className="text-xs text-stone-600 dark:text-zinc-300">
                Attempt each problem in your workbook first, then click <strong>Reveal Solution Steps</strong> to compare your method line by line.
              </div>
              {lessonPackage.workedExamples.map((ex) => {
                const open = Boolean(revealedExamples[ex.id]);
                return (
                  <div
                    key={ex.id}
                    className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                          {ex.title}
                        </div>
                        <p className="text-xs text-stone-800 dark:text-zinc-200">{ex.prompt}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedExamples((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                        }
                        className="min-h-[44px] px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200 inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{open ? 'Hide Solution' : 'Reveal Solution Steps'}</span>
                      </button>
                    </div>

                    {open && (
                      <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 space-y-2 text-xs">
                        <ol className="space-y-1.5 list-decimal pl-4 text-stone-800 dark:text-zinc-200">
                          {ex.steps.map((st, i) => (
                            <li key={i}>{st}</li>
                          ))}
                        </ol>
                        <div className="pt-1 font-bold text-emerald-800 dark:text-emerald-300">
                          Answer: {ex.answer}
                        </div>
                        <div className="text-[11px] text-stone-600 dark:text-zinc-400">
                          Takeaway: {ex.takeaway}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel('activities')}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Proceed to Adaptive Exercises</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Panel 3: Adaptive Activities & Exercises */}
          {activePanel === 'activities' && (
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs text-stone-700 dark:text-zinc-300">
                <span className="font-semibold">Adapted Recommendation:</span> {analytics.tierReason}
              </div>

              <div className="space-y-3">
                {orderedActivities.map((act) => {
                  const isRecommended = act.tier === analytics.recommendedTier;
                  const hintOpen = Boolean(revealedHints[act.id]);
                  const solOpen = Boolean(revealedSolutions[act.id]);
                  return (
                    <div
                      key={act.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        isRecommended
                          ? 'border-emerald-500 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                            {act.tierLabel} · ~{act.estimatedMinutes} min
                            {isRecommended ? ' · Recommended for Your Progress' : ''}
                          </div>
                          <h4 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                            {act.title}
                          </h4>
                        </div>
                      </div>

                      <p className="text-xs text-stone-800 dark:text-zinc-200 leading-relaxed">
                        {act.instructions}
                      </p>

                      {isRecommended && (
                        <div className="space-y-2">
                          <label
                            htmlFor={`workpad-${act.id}`}
                            className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-300"
                          >
                            Your Exercise Working / Draft Response (saved per subject &amp; week)
                          </label>
                          <textarea
                            id={`workpad-${act.id}`}
                            rows={3}
                            value={currentExerciseDraft?.response || ''}
                            onChange={(e) =>
                              handleSaveExerciseDraft(
                                act.tier,
                                e.target.value,
                                Boolean(currentExerciseDraft?.selfChecked)
                              )
                            }
                            placeholder={`Write your ${lessonPackage.gradeLabel} working or answer here...`}
                            className="w-full p-2.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-stone-900 dark:text-zinc-100"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedHints((prev) => ({ ...prev, [act.id]: !prev[act.id] }))
                          }
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-stone-700 dark:text-zinc-200"
                        >
                          {hintOpen ? 'Hide Scaffold Hint' : 'Show Scaffold Hint'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextState = !solOpen;
                            setRevealedSolutions((prev) => ({ ...prev, [act.id]: nextState }));
                            if (nextState && isRecommended) {
                              handleSaveExerciseDraft(
                                act.tier,
                                currentExerciseDraft?.response || '',
                                true
                              );
                            }
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-stone-700 dark:text-zinc-200"
                        >
                          {solOpen ? 'Hide Marking Criteria' : 'Check Model Solution / Rubric'}
                        </button>
                      </div>

                      {hintOpen && (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-xs text-stone-800 dark:text-zinc-200">
                          Hint: {act.scaffoldHint}
                        </div>
                      )}
                      {solOpen && (
                        <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs text-stone-800 dark:text-zinc-200">
                          Model Criteria: {act.modelSolution}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel('quiz')}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Proceed to Weekly Quiz</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Panel 4: Weekly Quiz */}
          {activePanel === 'quiz' && (
            <div className="space-y-4">
              {currentQuizAttempt && (
                <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs text-stone-700 dark:text-zinc-300 font-mono tabular-nums">
                  Recorded best/latest score for {currentWeekTag}: {currentQuizAttempt.scorePct}% ({currentQuizAttempt.correctCount}/{currentQuizAttempt.totalCount})
                </div>
              )}

              <div className="space-y-3">
                {lessonPackage.quiz.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const isCorrect = chosen === q.correctIndex;
                  return (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
                        <span>Question {qIdx + 1} · {q.skillTag}</span>
                        <span className="font-mono tabular-nums">{q.marks} marks</span>
                      </div>
                      <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                        {q.question}
                      </div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => {
                          const selected = chosen === oIdx;
                          let style =
                            'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-stone-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800';
                          if (quizSubmitted) {
                            if (oIdx === q.correctIndex) {
                              style =
                                'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold';
                            } else if (selected && oIdx !== q.correctIndex) {
                              style =
                                'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                            }
                          } else if (selected) {
                            style =
                              'border-stone-900 dark:border-zinc-100 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={quizSubmitted}
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`w-full min-h-[44px] px-3 py-2 rounded-lg border text-left text-xs transition-colors ${style}`}
                            >
                              {String.fromCharCode(65 + oIdx)}. {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <div
                          className={`p-2.5 rounded-lg text-xs ${
                            isCorrect
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                              : 'bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {isCorrect ? 'Correct — ' : 'Review — '}
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {!quizSubmitted ? (
                  <button
                    type="button"
                    disabled={Object.keys(quizAnswers).length < lessonPackage.quiz.length}
                    onClick={handleGradeQuiz}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    Grade Weekly Quiz ({Object.keys(quizAnswers).length}/{lessonPackage.quiz.length} answered)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizAnswers({});
                      setQuizSubmitted(false);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200"
                  >
                    Retake Weekly Quiz
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActivePanel('language_lab')}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200 inline-flex items-center gap-1.5"
                >
                  <span>Proceed to Language Lab</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Panel 5: Multilingual Language Lab (Reading, Writing, Comprehension & Vocabulary) */}
          {activePanel === 'language_lab' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5 break-words">
                  <div className="font-bold text-stone-900 dark:text-zinc-100">
                    {activePack.name} Language Lab · {activePack.orthographySystem}
                  </div>
                  <div className="text-stone-600 dark:text-zinc-300">
                    {activePack.studyTipTarget}
                  </div>
                </div>
                <div className="text-xs font-mono tabular-nums text-stone-500 dark:text-zinc-400">
                  {activeLangLabRecord.masteredTermIds.length}/{activePack.subjectTerminology.length} terms learned
                  {activeLangLabRecord.readingScorePct !== undefined
                    ? ` · Reading ${activeLangLabRecord.readingScorePct}%`
                    : ''}
                </div>
              </div>

              {/* A. Reading & Comprehension */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="space-y-0.5 break-words">
                  <div className="text-xs text-stone-500 dark:text-zinc-400">
                    {ui.readingSection} · {VERIFICATION_STATUS_LABELS[activePack.readingActivity.verificationStatus]}
                  </div>
                  <h4 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                    {activePack.readingActivity.titleTarget}
                    {bilingualMode === 'bilingual' && teachingLanguageId !== 'en' && (
                      <span className="font-normal text-stone-500 dark:text-zinc-400">
                        {' '}· {activePack.readingActivity.titleEnglish}
                      </span>
                    )}
                  </h4>
                </div>

                <div className="p-3 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-xs text-stone-800 dark:text-zinc-200 leading-relaxed break-words">
                  {activePack.readingActivity.passageTarget}
                </div>

                {bilingualMode !== 'target_focus' && teachingLanguageId !== 'en' && (
                  <p className="text-xs text-stone-600 dark:text-zinc-400 break-words">
                    English summary: {activePack.readingActivity.englishSupportSummary}
                  </p>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-zinc-300">
                  {activePack.readingActivity.preservedTerms.map((pt) => (
                    <span key={pt.term} className="break-words">
                      <strong className="text-stone-900 dark:text-zinc-100">{pt.term}</strong>: {pt.gloss}
                    </span>
                  ))}
                </div>

                <div className="space-y-3 pt-1">
                  {activePack.readingActivity.questions.map((rq, idx) => {
                    const chosen = readingAnswers[rq.id];
                    const ok = chosen === rq.correctIndex;
                    return (
                      <div key={rq.id} className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 space-y-2 text-xs">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100 break-words">
                          {idx + 1}. {bilingualMode === 'english_reference' ? rq.promptEnglish : rq.promptTarget}
                        </div>
                        {bilingualMode === 'bilingual' && teachingLanguageId !== 'en' && (
                          <div className="text-stone-500 dark:text-zinc-400 break-words">
                            {rq.promptEnglish}
                          </div>
                        )}
                        <div className="space-y-1.5">
                          {rq.options.map((opt, oi) => {
                            const selected = chosen === oi;
                            let cls =
                              'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-stone-800 dark:text-zinc-200';
                            if (readingSubmitted) {
                              if (oi === rq.correctIndex) {
                                cls = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold';
                              } else if (selected) {
                                cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                              }
                            } else if (selected) {
                              cls = 'border-stone-900 dark:border-zinc-100 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold';
                            }
                            return (
                              <button
                                key={oi}
                                type="button"
                                disabled={readingSubmitted}
                                onClick={() =>
                                  setReadingAnswers((prev) => ({ ...prev, [rq.id]: oi }))
                                }
                                className={`w-full min-h-[44px] px-3 py-2 rounded-lg border text-left break-words transition-colors ${cls}`}
                              >
                                {String.fromCharCode(65 + oi)}. {opt}
                              </button>
                            );
                          })}
                        </div>
                        {readingSubmitted && (
                          <div className={`p-2 rounded-md ${ok ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'}`}>
                            {ok ? 'Correct — ' : 'Review — '}
                            {rq.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2">
                  {!readingSubmitted ? (
                    <button
                      type="button"
                      disabled={
                        Object.keys(readingAnswers).length <
                        activePack.readingActivity.questions.length
                      }
                      onClick={handleGradeReadingQuiz}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      Check Comprehension
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReadingAnswers({});
                        setReadingSubmitted(false);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200"
                    >
                      Retry Reading Check
                    </button>
                  )}
                </div>
              </div>

              {/* B. Writing & Grammar Practice */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 text-xs">
                <div className="space-y-0.5 break-words">
                  <div className="text-stone-500 dark:text-zinc-400">
                    {ui.writingSection} · {activePack.writingExercise.focusSkill} ·{' '}
                    {VERIFICATION_STATUS_LABELS[activePack.writingExercise.verificationStatus]}
                  </div>
                  <h4 className="text-sm font-bold text-stone-900 dark:text-zinc-100">
                    {activePack.writingExercise.title}
                  </h4>
                </div>
                <p className="text-stone-800 dark:text-zinc-200 break-words">
                  {bilingualMode === 'english_reference'
                    ? activePack.writingExercise.instructionsEnglish
                    : activePack.writingExercise.instructionsTarget}
                </p>
                {bilingualMode === 'bilingual' && teachingLanguageId !== 'en' && (
                  <p className="text-stone-500 dark:text-zinc-400 break-words">
                    {activePack.writingExercise.instructionsEnglish}
                  </p>
                )}
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-zinc-300 break-words">
                  Example: {activePack.writingExercise.promptExample}
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-stone-600 dark:text-zinc-300">
                  {activePack.writingExercise.checklist.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
                <textarea
                  rows={4}
                  value={activeLangLabRecord.writingDraft || ''}
                  onChange={(e) => handleSaveWritingDraft(e.target.value)}
                  placeholder={`Write your ${activePack.name} response here (saved automatically per subject & language)...`}
                  className="w-full p-2.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-stone-900 dark:text-zinc-100"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWritingHint((v) => !v)}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200"
                  >
                    {showWritingHint ? ui.hideHint : ui.showHint}
                  </button>
                </div>
                {showWritingHint && (
                  <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-stone-800 dark:text-zinc-200 break-words">
                    Hint: {activePack.writingExercise.scaffoldHint}
                  </div>
                )}
              </div>

              {/* C. Bilingual Vocabulary & Indigenous Terminology Cards */}
              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 text-xs">
                <div className="font-bold text-sm text-stone-900 dark:text-zinc-100">
                  {ui.vocabularySection} ({activePack.name})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activePack.subjectTerminology.map((term) => {
                    const revealed = Boolean(revealedVocabIds[term.id]);
                    const learned = activeLangLabRecord.masteredTermIds.includes(term.id);
                    return (
                      <div
                        key={term.id}
                        className={`p-3 rounded-lg border space-y-2 min-w-0 break-words ${
                          learned
                            ? 'border-emerald-500 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-stone-900 dark:text-zinc-100">
                            {term.targetTerm}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                            {term.domain} · {VERIFICATION_STATUS_LABELS[term.verificationStatus]}
                          </div>
                        </div>
                        {revealed && (
                          <div className="space-y-1 text-stone-700 dark:text-zinc-300">
                            <div>
                              <strong>English:</strong> {term.englishTerm} — {term.englishMeaning}
                            </div>
                            <div className="text-stone-600 dark:text-zinc-400">
                              {term.targetMeaningNote}
                            </div>
                            {term.culturalOrOrthographyNote && (
                              <div className="text-amber-800 dark:text-amber-300">
                                Note: {term.culturalOrOrthographyNote}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedVocabIds((prev) => ({
                                ...prev,
                                [term.id]: !prev[term.id],
                              }))
                            }
                            className="min-h-[38px] px-2.5 py-1 rounded-md border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-semibold text-stone-800 dark:text-zinc-200"
                          >
                            {revealed ? 'Hide Meaning' : 'Reveal Meaning'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleTermMastered(term.id)}
                            className={`min-h-[38px] px-2.5 py-1 rounded-md border font-semibold ${
                              learned
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-stone-800 dark:text-zinc-200'
                            }`}
                          >
                            {learned ? 'Learned' : 'Mark Learned'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActivePanel('revision')}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Proceed to Revision</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Panel 6: Revision, Active Recall & Notes */}
          {activePanel === 'revision' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 space-y-2">
                <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                  Active Recall Prompts (Test Yourself Without Looking)
                </div>
                <ol className="space-y-1.5 list-decimal pl-4 text-xs text-stone-700 dark:text-zinc-300">
                  {lessonPackage.activeRecallPrompts.map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
                <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                  Weekly Revision Checklist
                </div>
                <ul className="space-y-1 text-xs text-stone-700 dark:text-zinc-300 list-disc pl-4">
                  {lessonPackage.revisionChecklist.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="caps-weekly-notes"
                  className="block text-xs font-bold text-stone-900 dark:text-zinc-100"
                >
                  Learner Study Notebook ({currentWeekTag} · {activeSubjectTitle})
                </label>
                <textarea
                  id="caps-weekly-notes"
                  rows={4}
                  value={currentNote}
                  onChange={(e) => handleSaveNote(e.target.value)}
                  placeholder="Write classroom reminders, key equations, or questions to ask your teacher..."
                  className="w-full p-3 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-stone-900 dark:text-zinc-100"
                />
              </div>

              <div className="flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  onClick={handleToggleWeekComplete}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-stone-800 dark:text-zinc-200"
                >
                  {isCurrentWeekDone ? 'Completed' : 'Mark Week Complete'}
                </button>
                {(selectedTerm < 4 || selectedWeek < 10) && (
                  <button
                    type="button"
                    onClick={handleGoNextWeek}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Next ATP Week</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Conversational learning with Andre directly inside the lesson (no separate Ask button) */}
          <AndreLessonChat
            lessonKey={lessonPackage.key}
            gradeLabel={lessonPackage.gradeLabel}
            subjectTitle={activeSubjectTitle}
            term={selectedTerm}
            weekInTerm={selectedWeek}
            atpTopic={lessonPackage.atpTopic}
            capsStrand={lessonPackage.capsStrand}
            verificationStatus={lessonPackage.verificationStatus}
            sourceRef={lessonPackage.sourceRef}
            teachingLanguageName={activePack.name}
            keyRules={lessonPackage.lessonSections.map((s) => `${s.heading}: ${s.keyRule}`)}
            prefillPrompt={andrePrefill}
          />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Phase Overview Footer */}
      <div className="px-4 py-3 bg-stone-50 dark:bg-zinc-950 border-t border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
        <div className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5" />
          <span>
            {PHASE_LABELS.map((p) => p.title).join(' · ')} — Independent Progress Stored Per Grade &amp; Subject
          </span>
        </div>
        <div className="font-mono tabular-nums">
          {Object.keys(store.subjects).length} active subject tracker(s)
        </div>
      </div>
    </section>
  );
};

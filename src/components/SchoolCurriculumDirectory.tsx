import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Globe,
  GraduationCap,
  Search,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildStudyTimeGuideText,
  saveTextToLibrary,
} from '../lib/libraryStore.ts';
import {
  PRACTICE_CLONE_DISCLAIMER,
  STUDY_LEVELS,
  buildCloneTrackForAdreDiscipline,
  loadAcademyProgress,
  type StudyLevelKey,
} from '../data/educationAcademy.ts';
import {
  SADC_COUNTRIES,
  getAnnualSubjectHours,
  getCountryPhaseGrades,
  getGradeDisplayLabel,
  getGradeTotalAnnualHours,
  getSadcCountry,
  getSadcEducationStandard,
  loadSelectedSadcCountryCode,
  saveSelectedSadcCountryCode,
  type SadcGradeKey,
  type SadcRegion,
  type SadcSubjectCategory,
  type SchoolPhaseKey,
} from '../data/sadcSchoolCurricula.ts';
import type { SaCapsGradeKey } from '../data/saCapsCatalog.ts';
import { AcademyCloneWorkbench } from './AcademyCloneWorkbench.tsx';
import { SaCapsLearningStudio } from './SaCapsLearningStudio.tsx';
import {
  canUseAiInUnder18Section,
  loadPrivacyGovernance,
  savePrivacyGovernance,
  type PrivacyGovernanceState,
} from '../lib/scavMemoryEngine.ts';

interface SchoolCurriculumDirectoryProps {
  onRecordAuditNote?: (note: string) => void;
}

const SCHOOL_PHASES = STUDY_LEVELS.filter(
  (l): l is (typeof STUDY_LEVELS)[number] & { key: SchoolPhaseKey } => l.group === 'school'
);

const REGION_OPTIONS: Array<{ value: 'all' | SadcRegion; label: string }> = [
  { value: 'all', label: 'All SADC (16)' },
  { value: 'Southern', label: 'Southern' },
  { value: 'Eastern & Great Lakes', label: 'Eastern & Great Lakes' },
  { value: 'Indian Ocean Islands', label: 'Indian Ocean Islands' },
  { value: 'Central', label: 'Central' },
];

const CATEGORY_BADGE_CLASSES: Record<SadcSubjectCategory, string> = {
  Core: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60',
  Language: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/70 dark:border-sky-800/60',
  STEM: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/60',
  Humanities: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60',
  Commerce: 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200/70 dark:border-violet-800/60',
  'Technical / Practical': 'bg-orange-50 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300 border-orange-200/70 dark:border-orange-800/60',
  'Life & Heritage': 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/60',
};

export const SchoolCurriculumDirectory: React.FC<SchoolCurriculumDirectoryProps> = ({
  onRecordAuditNote,
}) => {
  const [countryCode, setCountryCode] = useState<string>(() => loadSelectedSadcCountryCode());
  const [regionFilter, setRegionFilter] = useState<'all' | SadcRegion>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhase, setSelectedPhase] = useState<'all' | SchoolPhaseKey>('all');
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({
    grade_10_12: true,
    grade_7_9: false,
    grade_4_6: false,
    grade_1_3: false,
  });
  const [selectedGradeByPhase, setSelectedGradeByPhase] = useState<Record<SchoolPhaseKey, SadcGradeKey>>({
    grade_1_3: 'grade_1',
    grade_4_6: 'grade_4',
    grade_7_9: 'grade_7',
    grade_10_12: 'grade_10',
  });
  const [openTrackKey, setOpenTrackKey] = useState<string | null>(null);
  const [savedLibKeys, setSavedLibKeys] = useState<Record<string, boolean>>({});
  const [libNotice, setLibNotice] = useState<string | null>(null);
  const [studioJump, setStudioJump] = useState<{
    grade?: SaCapsGradeKey;
    subjectName?: string;
    seq: number;
  }>({ seq: 0 });
  const studioContainerRef = useRef<HTMLDivElement | null>(null);

  const activeCountry = useMemo(() => getSadcCountry(countryCode), [countryCode]);
  const activeStandard = useMemo(() => getSadcEducationStandard(countryCode), [countryCode]);

  const countriesInRegion = useMemo(() => {
    if (regionFilter === 'all') return SADC_COUNTRIES;
    return SADC_COUNTRIES.filter((c) => c.region === regionFilter);
  }, [regionFilter]);

  const progress = useMemo(() => loadAcademyProgress(), [openTrackKey, countryCode]);

  const totalSubjects = useMemo(
    () =>
      SCHOOL_PHASES.reduce(
        (sum, p) => sum + activeCountry.subjectsByPhase[p.key].length,
        0
      ),
    [activeCountry]
  );

  const handleSelectCountry = (nextCode: string) => {
    setCountryCode(nextCode);
    saveSelectedSadcCountryCode(nextCode);
    setOpenTrackKey(null);
    const chosen = getSadcCountry(nextCode);
    onRecordAuditNote?.(
      `School curriculum switched to ${chosen.name} (${chosen.curriculumFramework}).`
    );
  };

  const handleSelectRegion = (nextRegion: 'all' | SadcRegion) => {
    setRegionFilter(nextRegion);
    if (nextRegion !== 'all') {
      const matches = SADC_COUNTRIES.filter((c) => c.region === nextRegion);
      if (matches.length && !matches.some((c) => c.code === countryCode)) {
        handleSelectCountry(matches[0].code);
      }
    }
  };

  const filteredPhases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SCHOOL_PHASES.filter((p) => selectedPhase === 'all' || p.key === selectedPhase)
      .map((phase) => {
        const phaseLabel = activeCountry.phaseLabels[phase.key];
        const phaseSubtitle = activeCountry.phaseSubtitles[phase.key];
        const subjects = activeCountry.subjectsByPhase[phase.key].filter((subj) => {
          if (!q) return true;
          return (
            subj.name.toLowerCase().includes(q) ||
            subj.description.toLowerCase().includes(q) ||
            subj.category.toLowerCase().includes(q) ||
            phaseLabel.toLowerCase().includes(q) ||
            phaseSubtitle.toLowerCase().includes(q)
          );
        });
        return { phase, phaseLabel, phaseSubtitle, subjects };
      })
      .filter((entry) => entry.subjects.length > 0);
  }, [activeCountry, searchQuery, selectedPhase]);

  const togglePhase = (key: string) => {
    setExpandedPhases((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleInlineTrack = (gradeKey: StudyLevelKey, subjectName: string) => {
    const key = `${countryCode}::${gradeKey}::${subjectName}`;
    setOpenTrackKey((prev) => (prev === key ? null : key));
  };

  const selectGradeForPhase = (phaseKey: SchoolPhaseKey, gradeKey: SadcGradeKey) => {
    setSelectedGradeByPhase((prev) => ({ ...prev, [phaseKey]: gradeKey }));
    setOpenTrackKey(null);
  };

  const jumpToCapsStudio = (gradeKey: SadcGradeKey, subjectName: string) => {
    setStudioJump((prev) => ({
      grade: gradeKey as SaCapsGradeKey,
      subjectName,
      seq: prev.seq + 1,
    }));
    requestAnimationFrame(() => {
      studioContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    onRecordAuditNote?.(`Opened ${activeCountry.name} CAPS Studio: ${getGradeDisplayLabel(activeCountry, gradeKey)} ${subjectName}`);
  };

  return (
    <div className="space-y-4">
      {/* Header banner + SADC Country Selector */}
      <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200">
                <Globe className="w-3.5 h-3.5" />
                SADC SCHOOL CURRICULUM · {activeCountry.name.toUpperCase()}
              </span>
              <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                4 Phases · {countryCode === 'ZA' ? '13 Grades (Gr R–12)' : '12 Grades (Gr 1–12)'} · {totalSubjects} Subjects · 40 Teaching Weeks/yr
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-50">
              {activeCountry.name} — {countryCode === 'ZA' ? 'Grades R–12 DBE CAPS Studio & Directory' : 'Grades 1–12 Curriculum Directory'}
            </h2>
            <p className="text-xs text-stone-600 dark:text-zinc-300 max-w-3xl leading-relaxed">
              Choose any of the 16 SADC member states and select an individual grade (
              {countryCode === 'ZA' ? 'Grades R–12' : 'Grades 1–12'}) inside each phase. Every
              subject includes 40 interactive weekly classes and lessons aligned to{' '}
              {activeCountry.name}&rsquo;s learning requirements, summing to the full yearly hours
              across 4 terms, 4 tests, and a timed mock examination.
            </p>
          </div>
        </div>

        {/* SADC Country & Region Picker */}
        <div className="p-4 rounded-xl bg-stone-50 dark:bg-zinc-950/70 border border-stone-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="sadc-country-select"
              className="text-xs font-bold text-stone-800 dark:text-zinc-100 flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Select SADC Country &amp; Region
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REGION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectRegion(opt.value)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                    regionFilter === opt.value
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-5">
              <select
                id="sadc-country-select"
                value={countryCode}
                onChange={(e) => handleSelectCountry(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
              >
                {countriesInRegion.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code}) — {c.curriculumFramework}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                  Curriculum Framework
                </span>
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  {activeCountry.curriculumFramework}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                  Examination Body
                </span>
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  {activeCountry.examBody}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                  Languages of Instruction
                </span>
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  {activeCountry.instructionLanguages}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                  Exit Qualification
                </span>
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  {activeCountry.exitQualification}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 sm:col-span-2">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
                  Regional Education Standard &amp; Grading Scale ({activeStandard.assessmentSplit.courseworkPct}% SBA / {activeStandard.assessmentSplit.examPct}% Exam)
                </span>
                <span className="font-semibold text-stone-900 dark:text-zinc-100">
                  {activeStandard.qualificationFramework} · {activeStandard.gradingScale}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-amber-300/60 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            {PRACTICE_CLONE_DISCLAIMER} Subject lists and phase labels are practice-clone
            mappings to illustrative SADC national frameworks—not official ministry papers or
            accredited certificates.
          </span>
        </div>

        <Under18SchoolPrivacyBar onRecordAuditNote={onRecordAuditNote} />

        {/* Search + Phase Filter Pills */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeCountry.name} subjects, categories (STEM, Language, Commerce), or phases...`}
              className="w-full pl-9 pr-8 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedPhase('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                selectedPhase === 'all'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800'
              }`}
            >
              All Phases (4)
            </button>
            {SCHOOL_PHASES.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setSelectedPhase(p.key);
                  setExpandedPhases((prev) => ({ ...prev, [p.key]: true }));
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  selectedPhase === p.key
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800'
                }`}
              >
                {activeCountry.phaseLabels[p.key].split('(')[0].trim()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* South Africa Complete Grade R–12 DBE CAPS Interactive Studio */}
      {countryCode === 'ZA' && (
        <div ref={studioContainerRef} className="scroll-mt-24">
          <SaCapsLearningStudio
            externalGrade={studioJump.grade}
            externalSubjectName={studioJump.subjectName}
            externalJumpSeq={studioJump.seq}
            onRecordAuditNote={onRecordAuditNote}
          />
        </div>
      )}

      {/* Expandable Country-Specific Phase Accordions */}
      <div className="space-y-3">
        {filteredPhases.length === 0 ? (
          <div className="p-6 text-center bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl text-xs text-stone-500 dark:text-zinc-400">
            No subjects matched &ldquo;{searchQuery}&rdquo; in {activeCountry.name}. Clear the
            search filter or pick another SADC country.
          </div>
        ) : (
          filteredPhases.map(({ phase, phaseLabel, phaseSubtitle, subjects }) => {
            const isExpanded = Boolean(expandedPhases[phase.key] || searchQuery.trim());
            return (
              <div
                key={`${countryCode}-${phase.key}`}
                className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => togglePhase(phase.key)}
                  className="w-full p-4 flex items-center justify-between gap-3 hover:bg-stone-50 dark:hover:bg-zinc-800/50 transition-colors text-left"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-stone-900 dark:text-zinc-50">
                          {phaseLabel}
                        </span>
                        <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
                          {subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 dark:text-zinc-400">
                        {phaseSubtitle} · {phase.assessmentRatio}
                      </p>
                    </div>
                  </div>
                  <div className="p-1 text-stone-400 shrink-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </div>
                </button>

                {isExpanded && (() => {
                  const phaseGrades = getCountryPhaseGrades(countryCode, phase.key);
                  const activeGrade: SadcGradeKey = phaseGrades.includes(selectedGradeByPhase[phase.key])
                    ? selectedGradeByPhase[phase.key]
                    : phaseGrades[0];
                  const activeGradeSubjects = activeCountry.subjectsByGrade?.[activeGrade] || subjects;
                  const filteredGradeSubjects = searchQuery.trim()
                    ? activeGradeSubjects.filter((subj) => {
                        const q = searchQuery.trim().toLowerCase();
                        return (
                          subj.name.toLowerCase().includes(q) ||
                          subj.description.toLowerCase().includes(q) ||
                          subj.category.toLowerCase().includes(q) ||
                          phaseLabel.toLowerCase().includes(q) ||
                          phaseSubtitle.toLowerCase().includes(q)
                        );
                      })
                    : activeGradeSubjects;
                  const gradeTotalHours = getGradeTotalAnnualHours(
                    activeGrade,
                    activeGradeSubjects,
                    countryCode
                  );
                  const activeGradeLabel = getGradeDisplayLabel(activeCountry, activeGrade);

                  return (
                    <div className="border-t border-stone-200 dark:border-zinc-800 bg-stone-50/40 dark:bg-zinc-950/30">
                      {/* Individual Grade Selector inside Phase */}
                      <div className="p-3.5 bg-white/80 dark:bg-zinc-900/70 border-b border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {phaseGrades.map((gKey) => {
                            const gLabel = getGradeDisplayLabel(activeCountry, gKey);
                            const gHours =
                              activeCountry.gradeHours?.[gKey] ||
                              getGradeTotalAnnualHours(
                                gKey,
                                activeCountry.subjectsByGrade?.[gKey] || subjects,
                                countryCode
                              );
                            const isSelected = gKey === activeGrade;
                            return (
                              <button
                                key={gKey}
                                type="button"
                                onClick={() => selectGradeForPhase(phase.key, gKey)}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors flex items-center gap-1.5 ${
                                  isSelected
                                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                                    : 'bg-stone-50 dark:bg-zinc-950 border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800'
                                }`}
                              >
                                <span>{gLabel}</span>
                                <span
                                  className={`text-[10px] font-mono ${
                                    isSelected ? 'text-emerald-100' : 'text-stone-500 dark:text-zinc-400'
                                  }`}
                                >
                                  {gHours.toLocaleString()}h/yr
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="text-[11px] font-mono text-stone-600 dark:text-zinc-300">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {activeGradeLabel}
                          </span>
                          {' · '}
                          {gradeTotalHours.toLocaleString()}h total yearly required hours across{' '}
                          {activeGradeSubjects.length} subjects ({Math.round((gradeTotalHours / 40) * 10) / 10}h/wk)
                        </div>
                      </div>

                      <div className="divide-y divide-stone-100 dark:divide-zinc-800/60">
                        {filteredGradeSubjects.map((subj) => {
                          const rowKey = `${countryCode}::${activeGrade}::${subj.name}`;
                          const isOpen = openTrackKey === rowKey;
                          const hoursInfo = getAnnualSubjectHours(activeGrade, subj, countryCode);
                          const track = buildCloneTrackForAdreDiscipline(subj.name, activeGrade, countryCode);
                          const doneLessons = (progress.completedLessons[track.id] || []).length;
                          const totalLessons = track.modules.reduce((s, m) => s + m.lessons.length, 0);
                          return (
                            <div
                              key={rowKey}
                              className="p-4 space-y-3 hover:bg-white dark:hover:bg-zinc-900/60 transition-colors"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2.5">
                                <div className="space-y-1 max-w-2xl">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                                      {subj.name}
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${CATEGORY_BADGE_CLASSES[subj.category]}`}
                                    >
                                      {subj.category}
                                    </span>
                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70">
                                      {hoursInfo.annualHours}h/yr · {hoursInfo.weeklyHours}h/wk · {hoursInfo.termHours}h/term
                                    </span>
                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60">
                                      {totalLessons} interactive classes · {track.modules.length} terms · {track.tests.length} tests · 1 exam ({track.examination.durationMinutes}m)
                                    </span>
                                    {doneLessons > 0 && (
                                      <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                        {doneLessons}/{totalLessons} classes done
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
                                    {subj.description}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const gradeLabel = getGradeDisplayLabel(activeCountry, activeGrade);
                                      const title = `${gradeLabel} ${subj.name} Study Guide (${activeCountry.name}).txt`;
                                      const baseText = buildStudyTimeGuideText(
                                        activeCountry,
                                        activeGrade,
                                        subj
                                      );
                                      const outline = track.modules
                                        .map(
                                          (m) =>
                                            `\n${m.title}\n${m.lessons.map((l) => `- ${l.title}`).join('\n')}`
                                        )
                                        .join('\n');
                                      const added = await saveTextToLibrary(
                                        title,
                                        `${baseText}\n\nPlanned Lessons:${outline}`,
                                        countryCode
                                      );
                                      setSavedLibKeys((prev) => ({ ...prev, [rowKey]: true }));
                                      setLibNotice(
                                        added
                                          ? `Saved "${subj.name}" (${gradeLabel}) to your offline Library.`
                                          : `"${subj.name}" (${gradeLabel}) is already in your Library.`
                                      );
                                      onRecordAuditNote?.(
                                        `Saved school study guide to Library: ${gradeLabel} ${subj.name}`
                                      );
                                    }}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                                      savedLibKeys[rowKey]
                                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                        : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-200 hover:border-blue-600'
                                    }`}
                                  >
                                    <FolderPlus className="w-3.5 h-3.5" />
                                    <span>{savedLibKeys[rowKey] ? 'Saved' : 'Save to Library'}</span>
                                  </button>
                                  {countryCode === 'ZA' && (
                                    <button
                                      type="button"
                                      onClick={() => jumpToCapsStudio(activeGrade, subj.name)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition-colors shrink-0"
                                    >
                                      <Sparkles className="w-3.5 h-3.5" />
                                      <span>Open in CAPS Studio</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => toggleInlineTrack(activeGrade, subj.name)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md shadow-xs transition-colors shrink-0 ${
                                      isOpen
                                        ? 'bg-stone-800 dark:bg-zinc-200 text-white dark:text-zinc-900'
                                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                    }`}
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    {isOpen ? `Hide Classes & Lessons` : `Classes & Lessons (${totalLessons})`}
                                  </button>
                                </div>
                              </div>
                              {libNotice && savedLibKeys[rowKey] && (
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                  {libNotice}
                                </p>
                              )}

                              {isOpen && (
                                <div className="pt-3 border-t border-stone-200 dark:border-zinc-800">
                                  <AcademyCloneWorkbench
                                    defaultTool="andre_tutor"
                                    defaultLevel={activeGrade}
                                    defaultDisciplineName={subj.name}
                                    countryCode={countryCode}
                                    levelGroupFilter="school"
                                    lockedTool
                                    lockedDiscipline
                                    compact
                                    onRecordAuditNote={onRecordAuditNote}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

const Under18SchoolPrivacyBar: React.FC<{ onRecordAuditNote?: (note: string) => void }> = ({
  onRecordAuditNote,
}) => {
  const [privacy, setPrivacy] = useState<PrivacyGovernanceState>(() => loadPrivacyGovernance());
  const [guardianInput, setGuardianInput] = useState(privacy.guardianName || '');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const geminiGate = canUseAiInUnder18Section('gemini', privacy);
  const openrouterGate = canUseAiInUnder18Section('openrouter', privacy);
  const localGate = canUseAiInUnder18Section('local_offline', privacy);

  const saveNext = (patch: Partial<PrivacyGovernanceState>, note: string) => {
    const next: PrivacyGovernanceState = { ...privacy, ...patch };
    savePrivacyGovernance(next);
    setPrivacy(next);
    setStatusMsg(note);
    onRecordAuditNote?.(`[Under-18 Privacy Gate] ${note}`);
  };

  return (
    <div className="p-4 rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 max-w-2xl">
          <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            Under-18 Privacy &amp; AI Governance Gate
          </div>
          <p className="text-[11px] text-stone-600 dark:text-zinc-400">
            External AI providers (Gemini, OpenRouter) remain blocked in under-18 sections until verified under-18 terms and guardian consent are both recorded. Local on-device heuristics unlock once guardian consent is recorded.
          </p>
        </div>
        <div className="font-mono tabular-nums text-[11px] whitespace-nowrap">
          <span className={geminiGate.allowed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
            Gemini: {geminiGate.allowed ? 'ALLOWED' : 'BLOCKED'}
          </span>
          {' · '}
          <span className={openrouterGate.allowed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
            OpenRouter: {openrouterGate.allowed ? 'ALLOWED' : 'BLOCKED'}
          </span>
          {' · '}
          <span className={localGate.allowed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
            Local: {localGate.allowed ? 'ALLOWED' : 'BLOCKED'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={guardianInput}
          onChange={(e) => setGuardianInput(e.target.value)}
          placeholder="Parent / guardian full name"
          className="px-2.5 py-1.5 min-w-[200px] bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
        />
        <button
          type="button"
          onClick={() => {
            if (!guardianInput.trim()) {
              setStatusMsg('Enter parent/guardian name to record consent.');
              return;
            }
            saveNext(
              {
                guardianConsentRecorded: true,
                guardianName: guardianInput.trim(),
                guardianConsentAt: new Date().toISOString(),
              },
              `Guardian consent recorded for ${guardianInput.trim()}.`
            );
          }}
          className="px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0"
        >
          Record Guardian Consent
        </button>
        {privacy.guardianConsentRecorded && (
          <button
            type="button"
            onClick={() =>
              saveNext(
                {
                  guardianConsentRecorded: false,
                  guardianName: '',
                  guardianConsentAt: '',
                  minorDataStorageAllowed: false,
                },
                'Guardian consent revoked; minor data storage disabled.'
              )
            }
            className="px-3 py-1.5 rounded-md border border-stone-300 dark:border-zinc-700 font-medium whitespace-nowrap shrink-0"
          >
            Revoke
          </button>
        )}
        <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={privacy.minorDataStorageAllowed}
            disabled={!privacy.guardianConsentRecorded}
            onChange={(e) =>
              saveNext(
                { minorDataStorageAllowed: e.target.checked },
                e.target.checked
                  ? 'Minor data storage enabled under recorded guardian consent.'
                  : 'Minor data storage disabled.'
              )
            }
          />
          Allow minor data storage
        </label>
      </div>

      {statusMsg && (
        <div className="text-[11px] text-stone-600 dark:text-zinc-300">{statusMsg}</div>
      )}
    </div>
  );
};


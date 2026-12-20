import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import {
  PRACTICE_CLONE_DISCLAIMER,
  STUDY_LEVELS,
  buildInvestigationAcademyTrack,
  loadAcademyProgress,
  type StudyLevelKey,
} from '../data/educationAcademy.ts';
import { AcademyCloneWorkbench } from './AcademyCloneWorkbench.tsx';

interface InvestigationAcademyDirectoryProps {
  onRecordAuditNote?: (note: string) => void;
}

const ACADEMY_LEVEL_KEYS: StudyLevelKey[] = [
  'grade_10_12',
  'undergraduate',
  'honours',
  'masters',
  'doctoral',
  'continuing',
];

export const InvestigationAcademyDirectory: React.FC<InvestigationAcademyDirectoryProps> = ({
  onRecordAuditNote,
}) => {
  const [openLevel, setOpenLevel] = useState<StudyLevelKey | null>('undergraduate');
  const progress = useMemo(() => loadAcademyProgress(), [openLevel]);

  const levels = STUDY_LEVELS.filter((l) => ACADEMY_LEVEL_KEYS.includes(l.key));

  return (
    <div className="space-y-4">
      <div className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-200">
            <Scale className="w-3.5 h-3.5" />
            SCAVENGER INVESTIGATION ACADEMY
          </span>
          <span className="text-[11px] font-mono text-stone-500 dark:text-zinc-400">
            {levels.length} Study Levels · SCAV · PANOPTIC · WIT Methods
          </span>
        </div>
        <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-50">
          Evidence Verification &amp; Research Methods Directory
        </h2>
        <p className="text-xs text-stone-600 dark:text-zinc-300 max-w-3xl leading-relaxed">
          Structured training tracks for verbatim quote verification, source deduplication, 1–7
          mechanical evidence grading, Squeeze Through causal testing, and WIT falsification. Open
          any level below to study its courses, tests, timed mock examination, and profession
          requirements directly inline.
        </p>
        <div className="p-3 rounded-lg border border-amber-300/60 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{PRACTICE_CLONE_DISCLAIMER}</span>
        </div>
      </div>

      <div className="space-y-3">
        {levels.map((lvl) => {
          const isOpen = openLevel === lvl.key;
          const track = buildInvestigationAcademyTrack(lvl.key);
          const doneLessons = (progress.completedLessons[track.id] || []).length;
          const totalLessons = track.modules.reduce((s, m) => s + m.lessons.length, 0);
          return (
            <div
              key={lvl.key}
              className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs"
            >
              <button
                type="button"
                onClick={() => setOpenLevel(isOpen ? null : lvl.key)}
                className="w-full p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-stone-50 dark:hover:bg-zinc-800/50 transition-colors text-left"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-stone-900 dark:text-zinc-50">
                        {lvl.label}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60">
                        {track.modules.length} courses · {track.tests.length} test · 1 exam ({track.examination.durationMinutes}m)
                      </span>
                      {doneLessons > 0 && (
                        <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          {doneLessons}/{totalLessons} done
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 dark:text-zinc-400">
                      {lvl.typicalAgeOrStage} · {lvl.creditEquivalent} · {lvl.assessmentRatio}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    <BookOpen className="w-3.5 h-3.5" />
                    {isOpen ? 'Hide' : 'Open'}
                  </span>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-stone-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-stone-400" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="p-4 border-t border-stone-200 dark:border-zinc-800 bg-stone-50/40 dark:bg-zinc-950/30">
                  <AcademyCloneWorkbench
                    defaultTool="scav_investigation_academy"
                    defaultLevel={lvl.key}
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
};

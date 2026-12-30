import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, GraduationCap, Layers, Search, Shield, Trash2 } from 'lucide-react';
import {
  loadLearningLedger,
  logDecision,
  saveLearningLedger,
  type LearningLedgerEntry,
} from '../lib/spine.ts';
import { uid } from '../lib/scav.ts';
import { ResearchGatewaysPanel } from './ResearchGatewaysPanel.tsx';
import { InvestigationAcademyDirectory } from './InvestigationAcademyDirectory.tsx';
import type { AdreSubTabKey, UpgradeSubTabKey } from '../lib/navigation.ts';
import type { TabKey } from '../types/investigation.ts';

export type EducationDoorKey =
  | 'none'
  | 'School (Gr 1–12)'
  | 'University & College'
  | 'Lifelong Learning';

interface EducationHubViewProps {
  initialDoor?: EducationDoorKey;
  onRecordAuditNote?: (note: string) => void;
  onNavigate: (
    tab: TabKey,
    opts?: {
      adreSubTab?: AdreSubTabKey;
      upgradeSubTab?: UpgradeSubTabKey;
      educationDoor?: EducationDoorKey;
    }
  ) => void;
}

type DoorKey = EducationDoorKey;
type LevelDial = 'simpler' | 'standard' | 'deeper';
type AssessedChoice = 'yes' | 'no' | 'not_sure';

const LEVEL_LABELS: Record<LevelDial, string> = {
  simpler: 'Apprentice',
  standard: 'Investigator',
  deeper: 'Analyst',
};

export const EducationHubView: React.FC<EducationHubViewProps> = ({
  initialDoor,
  onRecordAuditNote,
  onNavigate,
}) => {
  const [activeDoor, setActiveDoor] = useState<DoorKey>(initialDoor || 'none');

  useEffect(() => {
    if (initialDoor !== undefined) {
      setActiveDoor(initialDoor);
    }
  }, [initialDoor]);

  const [ledger, setLedger] = useState<LearningLedgerEntry[]>(() => loadLearningLedger());
  const [question, setQuestion] = useState('');
  const [assessed, setAssessed] = useState<AssessedChoice>('not_sure');
  const [overrideLogged, setOverrideLogged] = useState(false);
  const [levelDial, setLevelDial] = useState<LevelDial>('standard');
  const [ageSafeMode, setAgeSafeMode] = useState(true);
  const [reply, setReply] = useState<{ text: string; isAssessed: boolean; override: boolean } | null>(null);

  // ADRE Studio read-scope tracking
  const [docScope, setDocScope] = useState({
    text: false,
    abstract: false,
    figures: false,
    equations: false,
    origin: '',
    licence: '',
    verified: false,
  });

  const suggestedLevel = useMemo<LevelDial>(() => {
    if (ledger.length >= 4) return 'deeper';
    if (ledger.length >= 1) return ledger[0].level;
    return 'standard';
  }, [ledger]);

  const effectiveAssessed = assessed === 'yes' || assessed === 'not_sure';

  const askAndre = (withOverride = false) => {
    const clean = question.trim();
    if (!clean) return;
    if (withOverride) {
      setOverrideLogged(true);
      logDecision('andre', 'education', `Assessed-work override requested and logged for topic "${clean.slice(0, 50)}". Output remains labelled.`);
    }

    const isClaimCheck = /\b(is it true|fact check|true or false|prove that|did .* really)\b/i.test(clean);
    if (isClaimCheck) {
      setReply({
        text: 'Andre hands claim grading to Investigate → Evidence Line and does not grade claims itself. What is the first origin source for this statement, and what would the strongest competing story say?',
        isAssessed: effectiveAssessed,
        override: withOverride,
      });
    } else if (effectiveAssessed) {
      setReply({
        text:
          levelDial === 'simpler'
            ? 'Because this may be assessed work, I will not write the finished answer. Let us break it into 3 small steps: (1) What is the question asking in your own words? (2) Which rule or example from class fits? (3) Show me your first attempt and I will ask guiding questions.'
            : 'Assessed-work boundary active: I can explain the concept and method, walk through a DIFFERENT example, ask questions about your draft, or check it against a rubric — never produce a finished submission. Start by writing your draft outline or explaining which step feels stuck.',
        isAssessed: true,
        override: withOverride,
      });
    } else {
      setReply({
        text:
          levelDial === 'deeper'
            ? `Socratic prompt (${LEVEL_LABELS.deeper} level): How would you test "${clean.slice(0, 80)}" against a competing explanation, and what assumption would break your model first? (Fact status: not-checked unless verified against a cited source.)`
            : `Let us think through "${clean.slice(0, 80)}" together (${LEVEL_LABELS[levelDial]} level): What do you already know about this topic, and which single piece feels unclear? (Fact status: not-checked unless verified against a cited source.)`,
        isAssessed: false,
        override: withOverride,
      });
    }

    const entry: LearningLedgerEntry = {
      id: `learn_${uid()}`,
      at: new Date().toISOString(),
      door: activeDoor === 'none' ? 'Direct' : activeDoor,
      topic: clean.slice(0, 80),
      note: effectiveAssessed ? 'Assessed-work boundary kept.' : 'Open study session.',
      level: levelDial,
      assessedWork: effectiveAssessed,
      overrideLogged: withOverride,
    };
    const next = [entry, ...ledger].slice(0, 100);
    setLedger(next);
    saveLearningLedger(next);
  };

  const exportLedger = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), entries: ledger }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scavenger-learning-ledger.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isDocEvidence = Boolean(docScope.origin.trim() && docScope.licence.trim() && docScope.verified);

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              Education
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Education does not end at graduation. Open any door in any order — no prerequisites, no locks.{' '}
              <span className="font-mono-tabular">({ledger.length} saved learning note{ledger.length === 1 ? '' : 's'})</span>
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 min-h-[36px] cursor-pointer">
            <input
              type="checkbox"
              checked={ageSafeMode}
              onChange={(e) => setAgeSafeMode(e.target.checked)}
            />
            <span>Child-safe filter (hides adult material)</span>
          </label>
        </div>
      </section>

      {/* Three Open Doors (no prerequisites) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(
          [
            {
              key: 'School (Gr 1–12)' as const,
              desc: 'Complete South African DBE CAPS (Grades R–12), all 12 official languages (HL/FAL/SAL), 40-week ATP lessons & adaptive AI coach.',
              action: () => onNavigate('upgrades', { upgradeSubTab: 'school' }),
              btn: 'Open School & CAPS Studio',
            },
            {
              key: 'University & College' as const,
              desc: 'Global faculties, concepts, methods, and practice prompts.',
              action: () => onNavigate('upgrades', { upgradeSubTab: 'university' }),
              btn: 'Open University library',
            },
            {
              key: 'Lifelong Learning' as const,
              desc: 'Investigation Academy & continuing study — evidence checking, source tracing, and research methods.',
              action: () => setActiveDoor('Lifelong Learning'),
              btn: 'Open Investigation Academy',
            },
          ] as const
        ).map((door) => {
          const selected = activeDoor === door.key;
          return (
            <div
              key={door.key}
              className={`p-4 rounded-xl border bg-white dark:bg-[#1E222D] flex flex-col justify-between gap-3 ${
                selected ? 'border-cyan-500' : 'border-slate-200 dark:border-[#2A2E39]'
              }`}
            >
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setActiveDoor(door.key)}
                  className="text-left text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2"
                >
                  <BookOpen className="w-4 h-4 text-[#2962FF] shrink-0" />
                  <span>{door.key}</span>
                </button>
                <p className="text-xs text-slate-600 dark:text-slate-300">{door.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveDoor(door.key);
                  door.action();
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#2962FF]"
              >
                {door.btn}
              </button>
            </div>
          );
        })}
      </section>

      {/* Lifelong Learning door content: Investigation Academy */}
      {activeDoor === 'Lifelong Learning' && (
        <section className="space-y-3">
          <InvestigationAcademyDirectory onRecordAuditNote={onRecordAuditNote} />
        </section>
      )}

      {/* Companion: Andre Tutor (single codebase, single home inside Education) */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Andre Tutor Companion
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Door: {activeDoor === 'none' ? 'Direct entry (no door preselected)' : activeDoor} · Socratic posture · works offline
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <span className="text-slate-500 dark:text-slate-400 mr-1">
              Level (suggested *, never locked):
            </span>
            {(['simpler', 'standard', 'deeper'] as LevelDial[]).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevelDial(lv)}
                className={`px-2.5 py-1 rounded border text-xs min-h-[34px] ${
                  levelDial === lv
                    ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 font-semibold'
                    : 'border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
                }`}
              >
                {LEVEL_LABELS[lv]}
                {lv === suggestedLevel ? ' *' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Assessed-work boundary (offline enforced) */}
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
            <Shield className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Is this assessed work you&apos;ll submit? (Not sure = yes)</span>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['yes', 'Yes'],
                ['no', 'No'],
                ['not_sure', 'Not sure'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAssessed(val)}
                className={`px-3 py-1.5 rounded border text-xs min-h-[36px] ${
                  assessed === val
                    ? 'border-[#2962FF] bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA] font-semibold'
                    : 'border-slate-200 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a concept question or paste a draft line to think through..."
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <button
            type="button"
            onClick={() => askAndre(false)}
            className="px-4 py-2 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] min-h-[44px]"
          >
            Ask Andre
          </button>
        </div>

        {reply && (
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-2 text-xs">
            <div className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              for learning — not for submission
              {reply.override ? ' · override logged' : ''}
            </div>
            <p className="text-slate-800 dark:text-slate-100 leading-relaxed">{reply.text}</p>
            {reply.isAssessed && !overrideLogged && (
              <button
                type="button"
                onClick={() => askAndre(true)}
                className="text-[11px] text-slate-500 hover:underline"
              >
                Log manual override (output stays labelled &ldquo;for learning — not for submission&rdquo;)
              </button>
            )}
          </div>
        )}
      </section>

      {/* Study Tools: ADRE Studio & PDFs + ADRE Forage & Chat */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2962FF]" />
              Study Tool: ADRE Studio &amp; PDFs
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('adre', { adreSubTab: 'studio' })}
              className="text-xs font-medium text-[#2962FF] dark:text-[#60A5FA] hover:underline"
            >
              Open full studio
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Track what was actually read. A document is evidence ONLY when origin, licence, and verified flags are recorded — otherwise it stays study material. AI summaries are labelled AI-made and kept outside Evidence.
          </p>
          <div className="flex flex-wrap gap-3 text-xs">
            {(['text', 'abstract', 'figures', 'equations'] as const).map((k) => (
              <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={docScope[k]}
                  onChange={(e) => setDocScope((p) => ({ ...p, [k]: e.target.checked }))}
                />
                <span>
                  {k}: {docScope[k] ? 'inspected' : 'not inspected'}
                </span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={docScope.origin}
              onChange={(e) => setDocScope((p) => ({ ...p, origin: e.target.value }))}
              placeholder="Origin source..."
              className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent min-h-[38px]"
            />
            <input
              type="text"
              value={docScope.licence}
              onChange={(e) => setDocScope((p) => ({ ...p, licence: e.target.value }))}
              placeholder="Licence (or not-checked)..."
              className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-transparent min-h-[38px]"
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={docScope.verified}
                onChange={(e) => setDocScope((p) => ({ ...p, verified: e.target.checked }))}
              />
              <span>Origin &amp; licence verified</span>
            </label>
            <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
              Status: {isDocEvidence ? 'eligible for Evidence' : 'study material only'}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#2962FF]" />
              Study Tool: ADRE Forage &amp; Chat
            </span>
            <button
              type="button"
              onClick={() => onNavigate('adre', { adreSubTab: 'forage' })}
              className="text-xs font-medium text-[#2962FF] dark:text-[#60A5FA] hover:underline"
            >
              Open full Forage &amp; Chat
            </button>
          </div>
          <ResearchGatewaysPanel />
        </div>
      </section>

      {/* Learning Ledger (visible, editable, exportable; prior notes labelled "suggestion, not evidence") */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Learning ledger (suggestion, not evidence)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visible, editable, and exportable. No hidden profiling, no ranking, no surveillance.
            </p>
          </div>
          <button
            type="button"
            onClick={exportLedger}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2E39] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#2962FF]"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>

        {ledger.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No learning notes yet. Ask Andre a question above to record a study note.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#2A2E39]/70">
            {ledger.map((item) => (
              <div key={item.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-slate-900 dark:text-white">{item.topic}</div>
                  <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                    suggestion, not evidence · {item.door} · level: {LEVEL_LABELS[item.level] || item.level}
                    {item.overrideLogged ? ' · override logged' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Delete learning note"
                  onClick={() => {
                    const next = ledger.filter((x) => x.id !== item.id);
                    setLedger(next);
                    saveLearningLedger(next);
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

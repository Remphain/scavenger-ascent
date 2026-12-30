import React, { useEffect, useState } from 'react';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import {
  buildProvenanceGraph,
  loadEvidenceLineState,
  subscribeSpineEvents,
  type DetailSheetItem,
  type GlowState,
} from '../lib/spine.ts';

interface EcosystemRailProps {
  activeSectionId: 'investigate' | 'report' | 'education' | 'tools' | 'settings_more';
  activeTab: TabKey;
  activeCase: InvestigationCase | null;
  onSelectDestination: (
    sectionId: 'investigate' | 'report' | 'education' | 'tools' | 'settings_more'
  ) => void;
  onSelectTab?: (tab: TabKey) => void;
  onOpenDetail: (item: DetailSheetItem) => void;
}

const TOP_DESTINATIONS: Array<{
  id: 'investigate' | 'report' | 'education' | 'tools' | 'settings_more';
  label: string;
}> = [
  { id: 'investigate', label: 'Investigate' },
  { id: 'report', label: 'Report' },
  { id: 'education', label: 'Education' },
  { id: 'tools', label: 'Tools' },
  { id: 'settings_more', label: 'Settings & More' },
];

const PIPELINE_STEPS: Array<{ key: string; label: string }> = [
  { key: 'actors', label: 'Actors' },
  { key: 'claims', label: 'Claims' },
  { key: 'origin', label: 'Origin' },
  { key: 'independence', label: 'Independence' },
  { key: 'timing', label: 'Timing' },
  { key: 'drivers', label: 'Drivers' },
  { key: 'grade', label: 'Grade' },
  { key: 'story', label: 'Story' },
  { key: 'critique', label: 'Critique' },
];

function stateDotClass(state: GlowState, isFlashing: boolean): string {
  if (isFlashing) return 'bg-white ring-2 ring-cyan-400 scav-glow-cy';
  switch (state) {
    case 'here':
      return 'bg-[#22d3ee] border border-[#22d3ee] scav-glow-cy scav-pipe-pulse';
    case 'done':
      return 'bg-[#22c55e] border border-[#22c55e] scav-glow-gr';
    case 'check':
      return 'bg-[#f59e0b] border border-[#f59e0b] scav-glow-am';
    case 'blocked':
      return 'bg-[#ef4444] border border-[#ef4444]';
    case 'unreached':
    default:
      return 'bg-[#0e1a2c] border border-[#334a66]';
  }
}

function stateWord(state: GlowState): string {
  switch (state) {
    case 'here':
      return 'here';
    case 'done':
      return 'done';
    case 'check':
      return 'needs check';
    case 'blocked':
      return 'blocked';
    case 'unreached':
    default:
      return 'not reached';
  }
}

export const EcosystemRail: React.FC<EcosystemRailProps> = ({
  activeSectionId,
  activeTab,
  activeCase,
  onSelectDestination,
  onSelectTab,
  onOpenDetail,
}) => {
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    return subscribeSpineEvents((ev) => {
      setTick((t) => t + 1);
      setFlashKey(ev.destination);
      const timer = setTimeout(() => setFlashKey(null), 650);
      return () => clearTimeout(timer);
    });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const graph = buildProvenanceGraph(activeCase);
  const evLine = activeCase ? loadEvidenceLineState(activeCase.id) : null;
  const isDemo = Boolean(activeCase && activeCase.id === 'case_handover_preset');

  const unreviewedContra = activeCase
    ? activeCase.edges.reduce(
        (sum, e) => sum + (e.contra || []).filter((c) => c.status === 'unreviewed').length,
        0
      )
    : 0;

  const needsCheckByDest: Record<string, string | null> = {
    investigate:
      activeCase && unreviewedContra > 0
        ? `${unreviewedContra} counter-evidence item(s) need review before grading.`
        : activeCase && graph.counts.singleSourceFlags > 0
        ? `${graph.counts.singleSourceFlags} claim(s) rely on a single origin root.`
        : null,
    report:
      activeCase && !activeCase.structuredReport && activeCase.docs.length > 0
        ? 'Sources are loaded, but the written report is not compiled yet.'
        : null,
    education: null,
    tools: null,
    settings_more: 'Check Offline Report & Upgrade Centre proposals.',
  };

  const hasActors = Boolean(evLine && evLine.actors.length > 0);
  const hasClaims = Boolean(
    (evLine && evLine.claims.length > 0) || (activeCase && activeCase.edges.length > 0)
  );
  const hasOrigins = Boolean(activeCase && activeCase.docs.length > 0);
  const hasMultiRoot = graph.counts.roots >= 2;
  const hasTiming = Boolean(
    (activeCase && activeCase.events.length > 0) ||
      (evLine && evLine.claims.some((c) => c.appearedDate))
  );
  const hasDrivers = Boolean(
    evLine && evLine.claims.some((c) => c.drivers.some((d) => d.markedPossible))
  );
  const hasStory = Boolean(
    evLine && evLine.claims.length > 0 && evLine.claims.every((c) => c.competingStory.trim())
  );
  const hasSupportedGrade = graph.counts.supportedFlags > 0;
  const hasCritique = Boolean(
    (activeCase && activeCase.critique) ||
      (evLine && evLine.claims.some((c) => c.critiqueNote.trim()))
  );

  const stepMeta: Record<string, { state: GlowState; reason: string }> = {
    actors: {
      state: hasActors ? 'done' : 'blocked',
      reason: hasActors
        ? `Actors: ${evLine?.actors.length} side(s) listed in Step 0.`
        : 'Step 0 required: list every actor and side before grading claims.',
    },
    claims: {
      state: hasClaims ? (activeTab === 'evidence' ? 'here' : 'done') : 'unreached',
      reason: hasClaims
        ? `Claims: ${graph.counts.claims} claim(s) recorded across Evidence Line and graph.`
        : 'Claims: none split yet. Add a claim and label fact, opinion, or prediction.',
    },
    origin: {
      state: hasOrigins ? (activeTab === 'sources' ? 'here' : 'done') : 'blocked',
      reason: hasOrigins
        ? `Origin: ${activeCase?.docs.length} source(s) loaded. Repeated stories count as ONE root.`
        : 'Origin: add at least one source document so claims trace to an origin.',
    },
    independence: {
      state: hasMultiRoot ? 'done' : hasOrigins ? 'check' : 'unreached',
      reason: hasMultiRoot
        ? `Independence: ${graph.counts.roots} distinct origin roots found.`
        : hasOrigins
        ? `You are here. Independence: only ${graph.counts.roots} origin root found — single-source flag raised.`
        : 'Independence: needs origins before counting independent roots.',
    },
    timing: {
      state: hasTiming
        ? activeTab === 'chronology' || activeTab === 'spacetime'
          ? 'here'
          : 'done'
        : 'unreached',
      reason: hasTiming
        ? 'Timing: order of appearance only — shown beside competing story, not proof of coordination.'
        : 'Timing: add event/claim dates to check for pile-ups.',
    },
    drivers: {
      state: hasDrivers ? 'done' : hasClaims ? 'check' : 'unreached',
      reason: hasDrivers
        ? 'Drivers: checked with confirm, rule-out, and innocent explanation.'
        : 'Drivers: fill confirm, rule-out, and innocent explanation before labelling "possible driver".',
    },
    grade: {
      state:
        !hasStory && hasClaims
          ? 'blocked'
          : hasSupportedGrade
          ? 'done'
          : hasClaims
          ? 'check'
          : 'unreached',
      reason:
        !hasStory && hasClaims
          ? 'Grade: blocked until the strongest competing story is written.'
          : hasSupportedGrade
          ? `Grade: ${graph.counts.supportedFlags} claim(s) supported (multiple roots).`
          : 'Grade: unproven (so far) or disputed until 2+ independent roots agree.',
    },
    story: {
      state: hasStory ? 'done' : hasClaims ? 'blocked' : 'unreached',
      reason: hasStory
        ? 'Story: competing story recorded for every claim.'
        : 'Story: write the strongest alternative explanation before grading.',
    },
    critique: {
      state: hasCritique ? 'done' : 'unreached',
      reason: hasCritique
        ? 'Critique: recorded against grades and competing story.'
        : 'Critique: runs after the Evidence Line.',
    },
  };

  void tick;

  const openStepReason = (stepKey: string, stepLabel: string) => {
    const info = stepMeta[stepKey];
    setToastMsg(info.reason);
    onOpenDetail({
      title: `Evidence Line · ${stepLabel}`,
      badges: [stateWord(info.state), 'pipeline step'],
      place: activeCase?.title || 'No active case',
      date: 'Live check',
      step: stepLabel,
      grade:
        info.state === 'done'
          ? 'supported (multiple roots)'
          : info.state === 'blocked'
          ? 'disputed'
          : 'unproven (so far)',
      gradeReason: info.reason,
      origins: [],
      rootCount: graph.counts.roots,
      singleSource: graph.counts.roots <= 1,
      timingNote: 'Updated live from the shared provenance graph.',
      competingStory:
        'Every glowing amber or red dot opens a plain-language reason. Nothing glows decoratively.',
      chainStatus: PIPELINE_STEPS.map((s) => ({
        label: s.label,
        state: stepMeta[s.key].state,
        reason: stepMeta[s.key].reason,
      })),
      isDemoData: isDemo,
    });
  };

  const openDestReason = (label: string, reason: string) => {
    setToastMsg(reason);
    onOpenDetail({
      title: `${label} · Check`,
      badges: ['needs check', 'amber flag'],
      place: activeCase?.title || 'Workspace',
      date: 'Live check',
      step: label,
      grade: 'unproven (so far)',
      gradeReason: reason,
      origins: [],
      rootCount: graph.counts.roots,
      singleSource: graph.counts.roots <= 1,
      timingNote: 'Tap the destination to review this item.',
      competingStory: 'This amber dot stays visible while an item needs a quick check.',
      isDemoData: isDemo,
    });
  };

  const investigateViewTabs: Array<{ key: TabKey; label: string }> = [
    { key: 'evidence', label: 'Evidence Line' },
    { key: 'globe', label: 'Globe' },
    { key: 'spacetime', label: 'Space-Time' },
    { key: 'scav_3d', label: '3D Studio' },
  ];

  return (
    <div className="print:hidden bg-white/90 dark:bg-[#040a16]/85 backdrop-blur border-b border-slate-200 dark:border-cyan-400/20 relative z-20">
      {/* Five destinations dot rail */}
      <div className="max-w-3xl mx-auto px-2 sm:px-4 pt-2.5 pb-2 flex items-center justify-between gap-1">
        {TOP_DESTINATIONS.map((dest) => {
          const isCurrent = activeSectionId === dest.id;
          const warnReason = needsCheckByDest[dest.id];
          return (
            <div key={dest.id} className="relative flex-1 flex flex-col items-center">
              <button
                type="button"
                onClick={() => onSelectDestination(dest.id)}
                className={`w-full flex flex-col items-center gap-1 py-0.5 text-[10.5px] sm:text-xs transition-colors min-h-[38px] justify-center ${
                  isCurrent
                    ? 'text-slate-900 dark:text-[#e2eefb] font-semibold'
                    : 'text-slate-500 dark:text-[#7f95b2] hover:text-slate-800 dark:hover:text-[#e2eefb]'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full transition-all ${
                    isCurrent
                      ? 'bg-[#22d3ee] border border-[#22d3ee] scav-glow-cy'
                      : 'bg-slate-200 dark:bg-[#1d2d44] border border-slate-300 dark:border-[#2f4663]'
                  }`}
                />
                <span className="truncate max-w-full">{dest.label}</span>
              </button>
              {warnReason && (
                <button
                  type="button"
                  onClick={() => openDestReason(dest.label, warnReason)}
                  title={warnReason}
                  aria-label={`${dest.label} needs check: ${warnReason}`}
                  className="absolute top-0 right-[calc(50%-20px)] w-5 h-5 flex items-center justify-center rounded-full"
                >
                  <span className="w-2 h-2 rounded-full bg-[#f59e0b] scav-glow-am" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Pipeline chain strip (shown only inside Investigate) */}
      {activeSectionId === 'investigate' && (
        <div
          aria-label="Evidence Line pipeline status"
          className="px-3 py-1.5 bg-slate-50/80 dark:bg-[#040a16]/60 border-t border-slate-200/80 dark:border-cyan-400/15"
        >
          <div className="max-w-5xl mx-auto flex items-center gap-1.5 overflow-x-auto text-[10.5px]">
            {PIPELINE_STEPS.map((step, idx) => {
              const info = stepMeta[step.key];
              const isFlashing = flashKey === 'investigate' || flashKey === step.key;
              return (
                <React.Fragment key={step.key}>
                  {idx > 0 && (
                    <span
                      className="w-2.5 h-px bg-slate-300 dark:bg-[#7f95b2]/35 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => openStepReason(step.key, step.label)}
                    title={`${step.label} (${stateWord(info.state)}): ${info.reason}`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-slate-600 dark:text-[#7f95b2] hover:text-slate-900 dark:hover:text-[#e2eefb] whitespace-nowrap shrink-0 min-h-[26px]"
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${stateDotClass(info.state, isFlashing)}`} />
                    <span>{step.label}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* 4-pill view switcher inside Investigate: Evidence Line | Globe | Space-Time | 3D Studio */}
      {activeSectionId === 'investigate' &&
        onSelectTab &&
        (activeTab === 'evidence' || activeTab === 'globe' || activeTab === 'spacetime' || activeTab === 'scav_3d') && (
          <div className="px-3 py-2 border-t border-slate-200/70 dark:border-cyan-400/15 bg-white/70 dark:bg-[#040a16]/45">
            <div className="max-w-lg mx-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {investigateViewTabs.map((vt) => {
                const active = activeTab === vt.key;
                return (
                  <button
                    key={vt.key}
                    type="button"
                    onClick={() => onSelectTab(vt.key)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-semibold border transition-all min-h-[34px] ${
                      active
                        ? 'bg-[#22d3ee] border-[#22d3ee] text-[#00151f] scav-glow-cy'
                        : 'bg-slate-100 dark:bg-[#0c182c]/80 border-slate-200 dark:border-cyan-400/20 text-slate-600 dark:text-[#7f95b2] hover:text-slate-900 dark:hover:text-[#e2eefb]'
                    }`}
                  >
                    {vt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

      {/* Lightweight toast when tapping pipeline lights */}
      {toastMsg && (
        <div
          role="status"
          className="fixed left-1/2 bottom-4 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg bg-[#10203a] border border-cyan-400/35 text-[#e2eefb] text-[11px] shadow-xl max-w-[90vw] sm:max-w-md text-center"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};

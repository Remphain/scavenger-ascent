import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import type { InvestigationCase, TimelineEvent } from '../types/investigation';

interface NarrativeInterviewWizardProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onCompleteWizard: () => void;
}

interface TimelineCandidate {
  id: string;
  date: string;
  event: string;
  sourceRef?: string;
  alreadyInTimeline?: boolean;
  status: 'pending' | 'accepted' | 'eliminated';
}

function buildInitialCandidates(activeCase: InvestigationCase): TimelineCandidate[] {
  const candidates: TimelineCandidate[] = [];
  const seen = new Set<string>();

  // 1. Existing timeline events in case
  for (const ev of activeCase.events) {
    const key = `${ev.date}|${ev.title}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      id: ev.id,
      date: ev.date || 'Undated',
      event: ev.title,
      sourceRef: ev.source || undefined,
      alreadyInTimeline: true,
      status: 'accepted',
    });
  }

  // 2. Dated sentences from retrieved docs (real text only, never fabricated)
  for (const doc of activeCase.docs.slice(0, 12)) {
    const sentences = String(doc.text || '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 30 && s.length <= 240);
    for (const sentence of sentences) {
      const dateMatch = /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i.exec(
        sentence
      );
      if (!dateMatch) continue;
      const key = `${dateMatch[1]}|${sentence.slice(0, 80)}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({
        id: 'tc_doc_' + candidates.length,
        date: dateMatch[1],
        event: sentence,
        sourceRef: doc.title,
        alreadyInTimeline: false,
        status: 'pending',
      });
      if (candidates.length >= 10) break;
    }
    if (candidates.length >= 10) break;
  }

  return candidates;
}

export const NarrativeInterviewWizard: React.FC<NarrativeInterviewWizardProps> = ({
  activeCase,
  onUpdateCase,
  onCompleteWizard,
}) => {
  const [step, setStep] = useState<number>(1);
  const [inquiryTopic, setInquiryTopic] = useState(
    activeCase.question || activeCase.title || ''
  );
  const [customDate, setCustomDate] = useState('');
  const [customEventText, setCustomEventText] = useState('');

  const [timelineCandidates, setTimelineCandidates] = useState<TimelineCandidate[]>(() =>
    buildInitialCandidates(activeCase)
  );

  const handleAddCustomTimelineCandidate = () => {
    if (!customDate.trim() || !customEventText.trim()) return;
    setTimelineCandidates((prev) => [
      {
        id: 'tc_' + Date.now(),
        date: customDate.trim(),
        event: customEventText.trim(),
        status: 'accepted',
      },
      ...prev,
    ]);
    setCustomDate('');
    setCustomEventText('');
  };

  // Step 3: Fragmented memory / analyst notes
  const [memoryFragment, setMemoryFragment] = useState('');
  const [memoryFragments, setMemoryFragments] = useState<string[]>([]);

  // Step 4: Contextual framing choice derived from actual dossier threads/clusters or custom framing
  const framingOptions = useMemo(() => {
    const clusters = activeCase.corpusAnalysis?.clusters || [];
    if (clusters.length >= 2) {
      return clusters.slice(0, 2).map((cl, idx) => ({
        id: `cluster_${cl.id || idx}`,
        badge: `Corpus Thread ${idx === 0 ? 'A' : 'B'}`,
        title: cl.label,
        detail: `${cl.docIds.length} source(s) · Dominant tone: ${cl.dominantTone}. ${cl.corePremise || cl.framingMechanism}`,
      }));
    }
    const entityNames = activeCase.entities.slice(0, 4).map((e) => e.name);
    return [
      {
        id: 'direct_documentary_trace',
        badge: 'Hypothesis A',
        title: 'Direct Documented Mechanism / Filing Chain',
        detail:
          entityNames.length > 0
            ? `Test formal records linking ${entityNames.join(', ')} (filings, contracts, decisions, stated reasons).`
            : 'Focus first on primary records, dates, contracts, filings, and explicit actor statements.',
      },
      {
        id: 'contextual_alignment',
        badge: 'Hypothesis B',
        title: 'Independent Convergence / Alternative Policy Drivers',
        detail:
          'Test whether overlapping timelines or outcomes reflect routine alignment, public merit, or unrelated factors.',
      },
    ];
  }, [activeCase.corpusAnalysis?.clusters, activeCase.entities]);

  const [disambigChoice, setDisambigChoice] = useState<string | null>(null);
  const [customFramingNote, setCustomFramingNote] = useState('');

  const handleToggleTimelineStatus = (id: string, status: 'accepted' | 'eliminated') => {
    setTimelineCandidates((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status } : c))
    );
  };

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memoryFragment.trim()) return;
    setMemoryFragments((prev) => [...prev, memoryFragment.trim()]);
    setMemoryFragment('');
  };

  const handleFinishWizard = () => {
    const newAcceptedEvents: TimelineEvent[] = timelineCandidates
      .filter((c) => c.status === 'accepted' && !c.alreadyInTimeline)
      .map((c, idx) => ({
        id: 'ev_' + Date.now() + '_' + idx,
        date: c.date,
        title: c.event,
        actors: activeCase.entities.slice(0, 3).map((e) => e.name).join(', ') || 'Verify actors',
        url: '',
        source: c.sourceRef || 'Structured Analyst Interview',
        notes: `Accepted during structured debrief (${inquiryTopic || activeCase.title}).${
          memoryFragments.length ? ` Leads: ${memoryFragments.join('; ')}` : ''
        }`,
        createdAt: new Date().toISOString(),
      }));

    const selectedThread = framingOptions.find((o) => o.id === disambigChoice);
    const fragmentLeads = memoryFragments.map((frag, idx) => ({
      id: 'lead_wiz_' + Date.now() + '_' + idx,
      question: frag,
      triggerEvidence: `Structured Debrief (${inquiryTopic || activeCase.title})`,
      rationale: selectedThread
        ? `Test under framing: ${selectedThread.title}${customFramingNote ? ` · ${customFramingNote}` : ''}`
        : customFramingNote || 'Verify against independent primary records.',
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    }));

    onUpdateCase((c) => ({
      ...c,
      events: [...c.events, ...newAcceptedEvents],
      generatedLeads: [...fragmentLeads, ...(c.generatedLeads || [])],
      userNotes: [
        c.userNotes || '',
        selectedThread ? `[Debrief Framing] ${selectedThread.title}: ${customFramingNote || selectedThread.detail}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      audit: [
        {
          at: new Date().toISOString(),
          s: `Completed Structured Debrief Wizard (${newAcceptedEvents.length} new timeline event(s), ${fragmentLeads.length} research lead(s)).`,
        },
        ...c.audit,
      ],
    }));

    onCompleteWizard();
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl shadow-lg space-y-5">
      {/* Wizard Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-zinc-800 pb-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100">
              Structured Investigation Debrief & Timeline Filter
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Step {step} of 4 · Filter sourced milestones, capture leads, and test competing hypotheses
            </p>
          </div>
        </div>

        <div className="flex gap-1.5 shrink-0">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`w-7 h-2 rounded-full transition-colors ${
                step === s ? 'bg-blue-600' : step > s ? 'bg-emerald-500' : 'bg-stone-200 dark:bg-zinc-700'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Step 1: Core Topic */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              1. Which specific claim, dynamic, or decision are you focusing on?
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Confirm or refine the working question for this debrief pass.
            </p>
          </div>

          <textarea
            rows={3}
            value={inquiryTopic}
            onChange={(e) => setInquiryTopic(e.target.value)}
            placeholder="Describe the claim, actor sequence, or policy decision under review..."
            className="w-full px-3 py-2.5 text-sm bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors min-h-[42px]"
            >
              <span>Next: Timeline Review</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Timeline Elimination ([✓] / [X]) */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              2. Review sourced & entered timeline milestones
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Accept verified dates from retrieved documents or add your own dated milestones.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              placeholder="Date (e.g. 2024-05-12)"
              className="sm:w-40 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md min-h-[40px]"
            />
            <input
              type="text"
              value={customEventText}
              onChange={(e) => setCustomEventText(e.target.value)}
              placeholder="Add dated event or milestone..."
              className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md min-h-[40px]"
            />
            <button
              type="button"
              onClick={handleAddCustomTimelineCandidate}
              disabled={!customDate.trim() || !customEventText.trim()}
              className="px-4 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md disabled:opacity-40 whitespace-nowrap min-h-[40px]"
            >
              Add Event
            </button>
          </div>

          {timelineCandidates.length === 0 ? (
            <div className="p-4 rounded-lg border border-dashed border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800/50 text-xs text-stone-600 dark:text-zinc-400 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                No dated milestones exist in this dossier or its retrieved sources yet. Add a milestone above, or ingest sources first so SCAVENGER extracts dated sentences automatically.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {timelineCandidates.map((cand) => (
                <div
                  key={cand.id}
                  className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    cand.status === 'accepted'
                      ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                      : cand.status === 'eliminated'
                      ? 'bg-red-50 dark:bg-red-950/20 border-red-300 dark:border-red-800 opacity-60 line-through'
                      : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700'
                  }`}
                >
                  <div className="space-y-0.5 text-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {cand.date}
                      </span>
                      {cand.sourceRef && (
                        <span className="text-[11px] text-stone-500 dark:text-zinc-400 truncate max-w-full">
                          · {cand.sourceRef}
                        </span>
                      )}
                    </div>
                    <div className="text-stone-800 dark:text-zinc-200 break-words">
                      {cand.event}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleToggleTimelineStatus(cand.id, 'accepted')}
                      className={`p-2 rounded-md border transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center ${
                        cand.status === 'accepted'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-zinc-900 text-emerald-600 border-stone-300 dark:border-zinc-700 hover:bg-emerald-50'
                      }`}
                      title="Accept this timeline milestone"
                      aria-label="Accept milestone"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTimelineStatus(cand.id, 'eliminated')}
                      className={`p-2 rounded-md border transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center ${
                        cand.status === 'eliminated'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white dark:bg-zinc-900 text-red-600 border-stone-300 dark:border-zinc-700 hover:bg-red-50'
                      }`}
                      title="Eliminate incorrect milestone"
                      aria-label="Eliminate milestone"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 min-h-[42px]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors min-h-[42px]"
            >
              <span>Next: Research Leads</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Memory Brainstorming / Unverified Leads */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              3. Capture clues, names, dates, or questions to cross-reference
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Every fragment saved here is stored strictly as an open research lead until primary records confirm it.
            </p>
          </div>

          <form onSubmit={handleAddMemory} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={memoryFragment}
              onChange={(e) => setMemoryFragment(e.target.value)}
              placeholder="e.g. Check FEC Schedule A filings or contract number..."
              className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100 min-h-[40px]"
            />
            <button
              type="submit"
              disabled={!memoryFragment.trim()}
              className="px-4 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg hover:opacity-90 disabled:opacity-50 min-h-[40px]"
            >
              Add Lead
            </button>
          </form>

          {memoryFragments.length > 0 && (
            <div className="space-y-2 pt-2">
              <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">Queued Leads:</span>
              <div className="flex flex-wrap gap-1.5">
                {memoryFragments.map((frag, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 rounded-md text-xs max-w-full">
                    <span className="break-words">{frag}</span>
                    <button
                      type="button"
                      onClick={() => setMemoryFragments((prev) => prev.filter((_, i) => i !== idx))}
                      className="hover:text-red-600 shrink-0"
                      aria-label="Remove lead"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between gap-2 pt-4">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 min-h-[42px]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors min-h-[42px]"
            >
              <span>Next: Hypothesis Framing</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Contextual Disambiguation derived from real dossier state */}
      {step === 4 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              4. Select the competing hypothesis to test first
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Choose which evidentiary framing or alternative explanation to prioritize against primary sources.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {framingOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDisambigChoice(opt.id)}
                className={`p-4 rounded-xl border text-left space-y-1 transition-all ${
                  disambigChoice === opt.id
                    ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-600 ring-2 ring-blue-600'
                    : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 hover:border-stone-400'
                }`}
              >
                <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">{opt.badge}</div>
                <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">{opt.title}</div>
                <p className="text-[11px] text-stone-500 dark:text-zinc-400 break-words">{opt.detail}</p>
              </button>
            ))}
          </div>

          <input
            type="text"
            value={customFramingNote}
            onChange={(e) => setCustomFramingNote(e.target.value)}
            placeholder="Optional note or falsification condition for this framing..."
            className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg"
          />

          <div className="flex flex-wrap justify-between gap-2 pt-3">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800 min-h-[42px]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleFinishWizard}
              disabled={!disambigChoice}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm min-h-[42px]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save Leads & Timeline to Dossier</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

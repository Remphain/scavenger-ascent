import React, { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, HelpCircle, Lightbulb, Sparkles, Trash2, X, Zap } from 'lucide-react';
import type { InvestigationCase, TimelineEvent } from '../types/investigation';

interface NarrativeInterviewWizardProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onCompleteWizard: () => void;
}

export const NarrativeInterviewWizard: React.FC<NarrativeInterviewWizardProps> = ({
  activeCase,
  onUpdateCase,
  onCompleteWizard,
}) => {
  const [step, setStep] = useState<number>(1);
  const [inquiryTopic, setInquiryTopic] = useState(
    activeCase.question || 'Coordinated news distortion, media outlet bans, and advertising boycotts.'
  );
  const [customDate, setCustomDate] = useState('');
  const [customEventText, setCustomEventText] = useState('');

  // Step 2: Timeline hypotheses to accept [✓] or eliminate [X]
  const [timelineCandidates, setTimelineCandidates] = useState<Array<{ id: string; date: string; event: string; status: 'pending' | 'accepted' | 'eliminated' }>>([
    { id: 'tc_1', date: 'November 2022', event: 'Initial coordinated advertiser pullback from independent news platforms.', status: 'pending' },
    { id: 'tc_2', date: 'March 2023', event: 'Regulatory broadcasting restriction enacted against named investigative bureau.', status: 'pending' },
    { id: 'tc_3', date: 'August 2023', event: 'Platform algorithm update demoting source aggregator indexing.', status: 'pending' },
    { id: 'tc_4', date: 'January 2024', event: 'Alternative media funding freeze announced by institutional grantmakers.', status: 'pending' },
  ]);

  const handleAddCustomTimelineCandidate = () => {
    if (!customDate.trim() || !customEventText.trim()) return;
    setTimelineCandidates((prev) => [
      { id: 'tc_' + Date.now(), date: customDate.trim(), event: customEventText.trim(), status: 'accepted' },
      ...prev,
    ]);
    setCustomDate('');
    setCustomEventText('');
  };

  // Step 3: Fragmented memory notes ("no matter how small")
  const [memoryFragment, setMemoryFragment] = useState('');
  const [memoryFragments, setMemoryFragments] = useState<string[]>([]);

  // Step 4: Contextual disambiguation ("Are you talking about this or that?")
  const [disambigChoice, setDisambigChoice] = useState<string | null>(null);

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
    // Add accepted timeline items to activeCase events
    const acceptedEvents: TimelineEvent[] = timelineCandidates
      .filter((c) => c.status === 'accepted')
      .map((c) => ({
        id: 'ev_' + Date.now() + Math.random(),
        date: c.date,
        title: c.event,
        actors: 'Named in narrative distortion analysis',
        url: '',
        source: 'Guided Narrative Interview Wizard',
        notes: `Accepted during guided interview (${inquiryTopic}). Memory fragments: ${memoryFragments.join('; ')}`,
        createdAt: new Date().toISOString(),
      }));

    onUpdateCase((c) => ({
      ...c,
      events: [...c.events, ...acceptedEvents],
      audit: [
        { at: new Date().toISOString(), s: `Completed Guided Narrative Interview wizard (${acceptedEvents.length} timeline milestones locked).` },
        ...c.audit,
      ],
    }));

    onCompleteWizard();
  };

  return (
    <div className="max-w-3xl mx-auto p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl shadow-lg space-y-6">
      {/* Wizard Header */}
      <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-zinc-100">
              Guided Narrative Distortion & Timeline Interviewer
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Step {step} of 4 · Interactive evidentiary compilation and disambiguation
            </p>
          </div>
        </div>

        <div className="flex gap-1.5">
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
              1. What form of narrative distortion or news restriction are you investigating?
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Describe the dynamic (e.g. advertising boycotts, platform censorship, de-platforming, or outlet bans).
            </p>
          </div>

          <textarea
            rows={3}
            value={inquiryTopic}
            onChange={(e) => setInquiryTopic(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <div className="flex justify-end pt-2">
            <button
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <span>Next: Timeline Elimination</span>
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
              2. When did these events occur? (Eliminate or verify timeline milestones)
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Click <span className="text-emerald-600 font-bold">[✓]</span> to accept valid milestones or <span className="text-red-600 font-bold">[✕]</span> to eliminate incorrect ones.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              placeholder="Date (e.g. 2024-05-12)"
              className="sm:w-36 px-2.5 py-1.5 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <input
              type="text"
              value={customEventText}
              onChange={(e) => setCustomEventText(e.target.value)}
              placeholder="Add your own dated event or milestone..."
              className="flex-1 px-2.5 py-1.5 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <button
              type="button"
              onClick={handleAddCustomTimelineCandidate}
              disabled={!customDate.trim() || !customEventText.trim()}
              className="px-3 py-1.5 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md disabled:opacity-40 whitespace-nowrap"
            >
              Add Event
            </button>
          </div>

          <div className="space-y-2.5">
            {timelineCandidates.map((cand) => (
              <div
                key={cand.id}
                className={`p-3.5 rounded-lg border flex items-center justify-between gap-4 transition-colors ${
                  cand.status === 'accepted'
                    ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                    : cand.status === 'eliminated'
                    ? 'bg-red-50 dark:bg-red-950/20 border-red-300 dark:border-red-800 opacity-60 line-through'
                    : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700'
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {cand.date}
                  </div>
                  <div className="text-stone-800 dark:text-zinc-200">
                    {cand.event}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleToggleTimelineStatus(cand.id, 'accepted')}
                    className={`p-2 rounded-md border transition-colors ${
                      cand.status === 'accepted'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-zinc-900 text-emerald-600 border-stone-300 dark:border-zinc-700 hover:bg-emerald-50'
                    }`}
                    title="Accept this timeline milestone"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleToggleTimelineStatus(cand.id, 'eliminated')}
                    className={`p-2 rounded-md border transition-colors ${
                      cand.status === 'eliminated'
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-white dark:bg-zinc-900 text-red-600 border-stone-300 dark:border-zinc-700 hover:bg-red-50'
                    }`}
                    title="Eliminate incorrect milestone"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-between pt-2">
            <button
              onClick={() => setStep(1)}
              className="px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              Back
            </button>
            <button
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <span>Next: Memory Fragments</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Memory Brainstorming ("no matter how small") */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              3. Jot down anything you can remember — no matter how small
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Fragments, names, dates, quotes, or organizations. SCAV will cross-reference them against scavenged sources.
            </p>
          </div>

          <form onSubmit={handleAddMemory} className="flex gap-2">
            <input
              type="text"
              value={memoryFragment}
              onChange={(e) => setMemoryFragment(e.target.value)}
              placeholder="e.g. A leaked memo mentioning 'Project Blackout'..."
              className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={!memoryFragment.trim()}
              className="px-4 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg hover:opacity-90 disabled:opacity-50"
            >
              Add Fragment
            </button>
          </form>

          {memoryFragments.length > 0 && (
            <div className="space-y-2 pt-2">
              <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">Recorded Memory Fragments:</span>
              <div className="flex flex-wrap gap-1.5">
                {memoryFragments.map((frag, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 rounded-md text-xs">
                    {frag}
                    <button
                      onClick={() => setMemoryFragments((prev) => prev.filter((_, i) => i !== idx))}
                      className="hover:text-red-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between pt-4">
            <button
              onClick={() => setStep(2)}
              className="px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              Back
            </button>
            <button
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <span>Next: Context Disambiguation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Contextual Disambiguation ("Are you talking about this or that?") */}
      {step === 4 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              4. Contextual Disambiguation — Which entity or vector fits your notes?
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Based on scavenged documentary sources, SCAV identified two parallel threads. Confirm which one you mean:
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => setDisambigChoice('thread_a')}
              className={`p-4 rounded-xl border text-left space-y-1 transition-all ${
                disambigChoice === 'thread_a'
                  ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-600 ring-2 ring-blue-600'
                  : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 hover:border-stone-400'
              }`}
            >
              <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">Thread A</div>
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">Corporate & Institutional Advertising Pullback</div>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">Coordinated brand withdrawals following activist board pressure.</p>
            </button>

            <button
              onClick={() => setDisambigChoice('thread_b')}
              className={`p-4 rounded-xl border text-left space-y-1 transition-all ${
                disambigChoice === 'thread_b'
                  ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-600 ring-2 ring-blue-600'
                  : 'bg-stone-50 dark:bg-zinc-800 border-stone-200 dark:border-zinc-700 hover:border-stone-400'
              }`}
            >
              <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">Thread B</div>
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">Direct Regulatory Licensing Revocation</div>
              <p className="text-[11px] text-stone-500 dark:text-zinc-400">State agency actions against independent broadcasters.</p>
            </button>
          </div>

          <div className="flex justify-between pt-4">
            <button
              onClick={() => setStep(3)}
              className="px-4 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              Back
            </button>
            <button
              onClick={handleFinishWizard}
              disabled={!disambigChoice}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Lock Into Dossier & Proceed</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

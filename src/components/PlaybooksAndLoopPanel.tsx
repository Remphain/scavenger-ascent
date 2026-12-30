import React, { useState } from 'react';
import { Check, Play, X } from 'lucide-react';
import {
  consumeBudget,
  getBudgetSummary,
  loadBudgetState,
  loadDecisionLog,
  loadPlaybooks,
  loadUpgradeProposals,
  logDecision,
  savePlaybooks,
  saveUpgradeProposals,
  suggestPlaybookForInput,
  type PlaybookDefinition,
  type UpgradeProposalCard,
} from '../lib/spine.ts';
import {
  PACK_STORAGE_KEY,
  validateDeclarativePack,
  type DeclarativePack,
} from '../lib/declarativePacks.ts';
import { loadMemoryVault } from '../lib/scavMemoryEngine.ts';
import { loadImprovementLoopState } from '../lib/scavImprovementLoop.ts';
import { uid } from '../lib/scav.ts';

export const PlaybooksAndLoopPanel: React.FC = () => {
  const [playbooks, setPlaybooks] = useState<PlaybookDefinition[]>(() => loadPlaybooks());
  const [input, setInput] = useState('');
  const [suggested, setSuggested] = useState<{
    match: PlaybookDefinition | null;
    question: string | null;
    steps: string[];
  } | null>(null);
  const [editingSteps, setEditingSteps] = useState(false);
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [proposalNotice, setProposalNotice] = useState<string | null>(null);
  const [proposals, setProposals] = useState<UpgradeProposalCard[]>(() => loadUpgradeProposals());
  const [budget, setBudget] = useState(() => loadBudgetState());
  const [decisions, setDecisions] = useState(() => loadDecisionLog());

  const budgetSummary = getBudgetSummary(budget);

  const refreshLogs = () => {
    setBudget(loadBudgetState());
    setDecisions(loadDecisionLog());
  };

  const handleSuggest = () => {
    const res = suggestPlaybookForInput(input, playbooks);
    setEditingSteps(false);
    setPlanNotice(null);
    setSuggested({
      match: res.match,
      question: res.question,
      steps: res.match ? [...res.match.steps] : [],
    });
  };

  const handleApproveRun = () => {
    if (!suggested?.match) return;
    logDecision('user', 'playbooks', `Approved (GO) "${suggested.match.name}" with ${suggested.steps.length} step(s).`);
    setPlanNotice(`Plan logged: "${suggested.match.name}". Follow each step inside its room; nothing runs outside the app.`);
    refreshLogs();
  };

  const handleStopPlan = () => {
    if (suggested?.match) {
      logDecision('user', 'playbooks', `Stopped (STOP) plan "${suggested.match.name}".`);
    }
    setSuggested(null);
    setPlanNotice('Plan stopped before running.');
    refreshLogs();
  };

  const runSelfImprovementProposal = () => {
    const currentSummary = getBudgetSummary(loadBudgetState());
    if (currentSummary.exhausted) {
      setProposalNotice(currentSummary.message);
      logDecision('app', 'budget', 'Stopped cleanly: 0 of 20 session AI calls remaining. Proposal not run.');
      refreshLogs();
      return;
    }

    const nextBudget = consumeBudget('self_improvement', 1);
    setBudget(nextBudget);

    // Derive proposal dynamically from real quarantined vault actions (sorted by area fit score)
    // or the latest unaddressed Step 1 failure in the improvement loop.
    const vault = loadMemoryVault();
    const loop = loadImprovementLoopState();
    const existingTitles = new Set(proposals.map((p) => p.title));

    const rankedCandidates = [...vault.quarantinedActions]
      .filter((c) => c.status === 'quarantined_untrusted')
      .sort((a, b) => (b.genreAssessment?.fitScore ?? 0) - (a.genreAssessment?.fitScore ?? 0));
    const topCandidate = rankedCandidates.find(
      (c) => !existingTitles.has(`Proposal: ${c.sourceTitle.slice(0, 72)}`)
    );
    const latestFailure = loop.failures.find(
      (f) => !existingTitles.has(`Proposal: Fix "${f.expected.slice(0, 56)}"`)
    );

    let prop: UpgradeProposalCard;
    if (topCandidate) {
      const ga = topCandidate.genreAssessment;
      const areaHome = ga?.primaryGenre.appHome || 'General Playbook Review';
      const signals = ga?.matchedSignals?.slice(0, 4).join(', ') || 'manual inspection';
      prop = {
        id: `prop_${uid()}`,
        createdAt: new Date().toISOString(),
        playbookId: 'pb_evidence_line',
        title: `Proposal: ${topCandidate.sourceTitle.slice(0, 72)}`,
        diff: `+ ${topCandidate.suggestedChange}`,
        citations: [
          {
            id: topCandidate.recordId,
            title: `Vault record ${topCandidate.recordId}${topCandidate.extractedDate ? ` (${topCandidate.extractedDate})` : ''}`,
            url: topCandidate.extractedUrls[0] || '',
            status: 'quarantined_untrusted',
          },
        ],
        replaySummary: `Selected from ${rankedCandidates.length} quarantined vault item(s) · Area fit: ${ga?.fitScore ?? 0}/100 (${ga?.primaryGenre.shortLabel || 'unclassified'}) · Helps in: ${areaHome}.`,
        whatImproved: `Surfaces matched signals (${signals}) in ${areaHome} without auto-activating untrusted text.`,
        whatMightBreak: topCandidate.injectionFlags.length
          ? `Caution: source triggered injection flags (${topCandidate.injectionFlags.join(', ')}). Review carefully before approving.`
          : 'Adds one checklist step to the target playbook; review wording before approving.',
        couldNotTest: 'Live server AI critique accuracy and external source re-fetch (offline replay only).',
        budgetCost: '1 session unit (counted against the 20-call session limit).',
        status: 'pending_approval',
      };
    } else if (latestFailure) {
      prop = {
        id: `prop_${uid()}`,
        createdAt: new Date().toISOString(),
        playbookId: 'pb_evidence_line',
        title: `Proposal: Fix "${latestFailure.expected.slice(0, 56)}"`,
        diff: `+ Verify expected outcome before closing: ${latestFailure.expected} (observed: ${latestFailure.actual})`,
        citations: [
          {
            id: latestFailure.recordId || latestFailure.id,
            title: `Loop failure ${latestFailure.id} (record ${latestFailure.recordId})`,
            url: '',
            status: 'logged_failure',
          },
        ],
        replaySummary: `Grounded in Step 1 failure log (${loop.failures.length} recorded failure(s)) and ${decisions.length} decision log entr(y/ies).`,
        whatImproved: 'Addresses a documented failure from your own workspace ledger.',
        whatMightBreak: 'Adds an extra verification step to the playbook checklist.',
        couldNotTest: 'Automated regression outside the 7 Fixed Tests.',
        budgetCost: '1 session unit (counted against the 20-call session limit).',
        status: 'pending_approval',
      };
    } else {
      prop = {
        id: `prop_${uid()}`,
        createdAt: new Date().toISOString(),
        playbookId: 'pb_evidence_line',
        title: 'Proposal: Require explicit dated false-statement check prompt in Step 0',
        diff: '+ Add reminder beside each actor in Step 0 to check specific dated statements that later proved false (equal weight across all sides).',
        citations: [],
        replaySummary: `No unreviewed vault candidates or logged failures found. Observed ${decisions.length} local decision log entr(y/ies).`,
        whatImproved: 'Clearer side-by-side fairness check on Step 0 before claims are graded.',
        whatMightBreak: 'Slightly taller Step 0 table on small phones.',
        couldNotTest: 'Live server AI critique accuracy and external gateway retraction feed (offline).',
        budgetCost: '1 session unit (counted against the 20-call session limit).',
        status: 'pending_approval',
      };
    }

    const next = [prop, ...proposals];
    setProposals(next);
    saveUpgradeProposals(next);
    logDecision('loop', 'upgrade_centre', `Created proposal "${prop.title}" (waiting for owner approval).`);
    setProposalNotice(
      topCandidate
        ? `Drafted proposal from highest-fit quarantined vault item (${topCandidate.genreAssessment?.fitScore ?? 0}/100). Nothing was installed.`
        : latestFailure
          ? 'Drafted proposal from latest Step 1 logged failure. Nothing was installed.'
          : 'Proposal drafted and queued for your approval. Nothing was installed.'
    );
    refreshLogs();
  };

  const decideProposal = (id: string, status: 'approved' | 'rejected') => {
    const target = proposals.find((p) => p.id === id);
    const next = proposals.map((p) => (p.id === id ? { ...p, status } : p));
    setProposals(next);
    saveUpgradeProposals(next);

    if (status === 'approved' && target) {
      if (target.packPayload && target.packPayload.length > 0) {
        try {
          const rawExisting = localStorage.getItem(PACK_STORAGE_KEY);
          const existing: DeclarativePack[] = rawExisting ? JSON.parse(rawExisting) : [];
          const installedList: DeclarativePack[] = [];
          for (const rawItem of target.packPayload) {
            const valid = validateDeclarativePack(rawItem);
            installedList.push({
              ...valid,
              enabled: true,
              installedAt: new Date().toISOString(),
            });
          }
          const installedIds = new Set(installedList.map((p) => p.id));
          const merged = [...installedList, ...existing.filter((p) => !installedIds.has(p.id))];
          localStorage.setItem(PACK_STORAGE_KEY, JSON.stringify(merged));
          window.dispatchEvent(new Event('scavenger-packs-updated'));
          logDecision(
            'user',
            'upgrade_centre',
            `Owner approved & installed ${installedList.length} pack(s) from "${target.title}".`
          );
          setProposalNotice(
            `Approved and installed ${installedList.length} pack(s) from "${target.title}".`
          );
        } catch (err: any) {
          logDecision(
            'app',
            'upgrade_centre',
            `Could not install approved pack from "${target.title}": ${err?.message || 'invalid pack'}`
          );
          setProposalNotice(
            `Approved, but pack install failed (${err?.message || 'invalid pack payload'}). Nothing was changed.`
          );
        }
      } else {
        const stepToAdd = target.diff.replace(/^\+\s*/, '').trim() || target.title;
        const updatedPlaybooks = playbooks.map((pb) =>
          pb.id === target.playbookId
            ? {
                ...pb,
                steps: pb.steps.includes(stepToAdd) ? pb.steps : [...pb.steps, stepToAdd],
              }
            : pb
        );
        setPlaybooks(updatedPlaybooks);
        savePlaybooks(updatedPlaybooks);
        logDecision('user', 'upgrade_centre', `Owner approved playbook proposal "${target.title}".`);
        setProposalNotice(`Approved and added step to playbook "${target.title}".`);
      }
    } else if (status === 'rejected') {
      logDecision('user', 'upgrade_centre', `Owner rejected proposal "${target?.title || id}".`);
      setProposalNotice(`Rejected "${target?.title || id}". Nothing was installed.`);
    }
    refreshLogs();
  };

  return (
    <div className="space-y-5">
      {/* Playbook Router */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Playbooks (the app suggests a plan)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            No plan runs until you tap GO. Failed steps are reported plainly; the app never acts outside itself or posts anything.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe what you want to check (e.g. contested claim, policy clause, paper)..."
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] min-h-[44px]"
          />
          <button
            type="button"
            onClick={handleSuggest}
            className="px-4 py-2 rounded-lg bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] min-h-[44px]"
          >
            Suggest plan
          </button>
        </div>

        {suggested && (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-3 text-xs">
            {suggested.question ? (
              <p className="font-medium text-slate-900 dark:text-white">{suggested.question}</p>
            ) : (
              <>
                <div className="font-semibold text-slate-900 dark:text-white">
                  Suggested plan: {suggested.match?.name}
                </div>
                <p className="text-slate-600 dark:text-slate-300">{suggested.match?.purpose}</p>
                {editingSteps ? (
                  <textarea
                    value={suggested.steps.join('\n')}
                    onChange={(e) =>
                      setSuggested({
                        ...suggested,
                        steps: e.target.value.split('\n').filter(Boolean),
                      })
                    }
                    className="w-full min-h-[120px] p-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D]"
                  />
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-slate-700 dark:text-slate-200">
                    {suggested.steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleApproveRun}
                    className="min-h-[40px] px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    GO
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSteps((v) => !v)}
                    className="min-h-[40px] px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    {editingSteps ? 'Done editing' : 'EDIT'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStopPlan}
                    className="min-h-[40px] px-4 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                    STOP
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {planNotice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300">{planNotice}</p>
        )}
      </section>

      {/* Budget Governor: 20 AI calls per session maximum, warning at 5 remaining, clean stop at 0 */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Budget governor (20 AI calls per session max)
          </h3>
          <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
            Remaining: {budgetSummary.remaining} / {budgetSummary.cap}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono-tabular">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
            User-work spend: {budgetSummary.userWorkUsed}
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
            Self-improvement spend: {budgetSummary.selfImprovementUsed}
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39]">
            Total counted: {budgetSummary.totalUsed} / {budgetSummary.cap}
          </div>
        </div>
        {budgetSummary.message && (
          <div
            className={`p-3 rounded-lg border text-xs ${
              budgetSummary.exhausted
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 font-medium'
                : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
            }`}
          >
            {budgetSummary.message}
          </div>
        )}
      </section>

      {/* Self-Improvement Loop -> Proposal Cards */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Self-improvement loop (proposals only)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              OBSERVE → SEARCH → EXTRACT diff → REPLAY → optional SHADOW → COMPARE → PROPOSE.
              Constitution is immutable. Nothing installs until you click Approve &amp; Install.
            </p>
          </div>
          <button
            type="button"
            disabled={budgetSummary.exhausted}
            onClick={runSelfImprovementProposal}
            className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-[#2962FF] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Draft test proposal (opt-in)
          </button>
        </div>

        {proposalNotice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            {proposalNotice}
          </p>
        )}

        {proposals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No proposals queued yet. Draft an opt-in proposal above or send suggestions from APK Builder / Diagnosis.
          </p>
        ) : (
          <div className="space-y-3">
            {proposals.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{p.title}</span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">{p.status}</span>
                </div>
                <pre className="p-2 rounded bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] text-[11px] whitespace-pre-wrap">
                  {p.diff}
                </pre>
                <div className="space-y-0.5 text-slate-600 dark:text-slate-300">
                  <div><strong>Replay:</strong> {p.replaySummary}</div>
                  <div><strong>What improved:</strong> {p.whatImproved}</div>
                  <div><strong>What might break:</strong> {p.whatMightBreak}</div>
                  <div><strong>Could not be tested:</strong> {p.couldNotTest}</div>
                  <div><strong>Budget cost:</strong> {p.budgetCost}</div>
                  <div><strong>Citations:</strong> {p.citations.length ? p.citations.map((c) => c.title).join(', ') : 'none (local rule diff only)'}</div>
                </div>
                {p.status === 'pending_approval' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => decideProposal(p.id, 'approved')}
                      className="min-h-[38px] px-3 py-1 rounded bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {p.packPayload?.length ? 'Approve & Install Pack' : 'Approve in Upgrade Centre'}
                    </button>
                    <button
                      type="button"
                      onClick={() => decideProposal(p.id, 'rejected')}
                      className="min-h-[38px] px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Readable decision log */}
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Readable decision log ({decisions.length})
        </h3>
        {decisions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No decisions logged yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-[#2A2E39]/70 text-xs max-h-60 overflow-y-auto">
            {decisions.slice(0, 20).map((d) => (
              <li key={d.id} className="py-1.5 flex items-start justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-200">
                  <strong>{d.area}:</strong> {d.summary}
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                  {new Date(d.at).toLocaleTimeString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

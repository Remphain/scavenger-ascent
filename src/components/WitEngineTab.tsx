import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Flame,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { InvestigationCase, TabKey } from '../types/investigation';
import { analyzeWitClaimApi } from '../lib/api';
import { emitModuleBusEvent, WIT_HANDOFF_CLAIM_KEY } from '../lib/selfLearningEngine';
import { uid } from '../lib/scav.ts';

interface WitCorrectionItem {
  id: string;
  category:
    | 'location'
    | 'age_dob'
    | 'identity'
    | 'timeline'
    | 'event_loc'
    | 'organisation'
    | 'numerical'
    | 'general';
  originalClaim: string;
  inaccurateDetail: string;
  correctedDetail: string;
  explanation: string;
  witObservation: string;
  confidence: number;
  intentNote: string;
  sourceTitle: string;
  sourceUrl: string;
  createdAt: string;
}

interface WitEngineTabProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onNavigate?: (tab: TabKey) => void;
}

const SAMPLE_PROBES: Array<{ label: string; category: WitCorrectionItem['category']; claim: string }> = [
  {
    label: 'Timeline transition slip',
    category: 'timeline',
    claim: 'The new board chair signed the January 2022 audit even though they only took office in December 2022.',
  },
  {
    label: 'Seat / city confusion',
    category: 'location',
    claim: 'Parliamentary committee hearings on the national energy regulator were filed from the Cape Town harbor annex in July 2023.',
  },
  {
    label: 'Rounded age / date figure',
    category: 'age_dob',
    claim: 'The founding director (born March 1974) was reported as 45 years old at the September 2020 AGM.',
  },
];

export const WitEngineTab: React.FC<WitEngineTabProps> = ({ activeCase, onUpdateCase, onNavigate }) => {
  const [claimInput, setClaimInput] = useState('');
  const [selectedCategory, setSelectedCategory] =
    useState<WitCorrectionItem['category']>('location');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeCorrections, setActiveCorrections] = useState<WitCorrectionItem[]>(
    () => (activeCase as any).witCorrections || []
  );

  useEffect(() => {
    setActiveCorrections((activeCase as any).witCorrections || []);
    setErrorMsg(null);
    try {
      const pending = localStorage.getItem(WIT_HANDOFF_CLAIM_KEY);
      if (pending) {
        setClaimInput(pending);
        setSelectedCategory('timeline');
        localStorage.removeItem(WIT_HANDOFF_CLAIM_KEY);
      }
    } catch {}
  }, [activeCase.id, (activeCase as any).witCorrections]);

  const handleRunWitAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimInput.trim()) return;
    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      const newItem = await analyzeWitClaimApi(activeCase, claimInput.trim(), selectedCategory);
      const updated = [newItem, ...activeCorrections];
      setActiveCorrections(updated);
      onUpdateCase((c) => ({
        ...c,
        witCorrections: updated,
        audit: [
          {
            at: new Date().toISOString(),
            s: `WIT Engine inspected claim in [${selectedCategory}]`,
          },
          ...c.audit,
        ],
      }));
      void emitModuleBusEvent({
        fromModule: 'wit_engine',
        toModule: 'chronology_and_evidence',
        kind: 'wit.checked',
        caseId: activeCase.id,
        summary: `WIT checked [${selectedCategory}] claim (${Math.round((newItem.confidence || 0) * 100)}% match): ${newItem.witObservation || newItem.correctedDetail}`,
      });
      setClaimInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'WIT analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteCorrection = (id: string) => {
    const updated = activeCorrections.filter((x) => x.id !== id);
    setActiveCorrections(updated);
    onUpdateCase((c) => ({ ...c, witCorrections: updated }));
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
            <Wand2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
              WIT Engine — Factual Detail Correction &amp; Intent Separation
            </h1>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              Tests specific statements for date, location, identity, or numerical slips against your dossier while distinguishing honest inaccuracy from intentional deception.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleRunWitAnalysis} className="space-y-4 pt-3 border-t border-stone-200 dark:border-zinc-800">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 dark:text-zinc-300 mb-1">
                Enter statement or factual detail to inspect against dossier sources ({activeCase.docs.length} docs)
              </label>
              <input
                type="text"
                value={claimInput}
                onChange={(e) => setClaimInput(e.target.value)}
                placeholder="e.g. The meeting took place in Durban on July 2023..."
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-zinc-300 mb-1">
                Factual Category
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as any)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="location">Geographic Location</option>
                <option value="age_dob">Age &amp; Date of Birth</option>
                <option value="identity">Name &amp; Identity</option>
                <option value="timeline">Historical Date &amp; Timeline</option>
                <option value="event_loc">Event Location &amp; Occurrence</option>
                <option value="organisation">Organisation &amp; Affiliation</option>
                <option value="numerical">Numerical &amp; Measurement</option>
                <option value="general">General Factual Info</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-stone-500 dark:text-zinc-400">Practice examples:</span>
              {SAMPLE_PROBES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setClaimInput(s.claim);
                    setSelectedCategory(s.category);
                  }}
                  className="px-2.5 py-1 border border-stone-200 dark:border-zinc-700 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={isAnalyzing || !claimInput.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isAnalyzing ? 'Running WIT Analysis...' : 'Inspect & Correct Fact'}
            </button>
          </div>
        </form>
      </div>

      {/* Corrections List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
            Factual Verification Ledger ({activeCorrections.length})
          </h2>
          <span className="text-xs text-stone-500 dark:text-zinc-400">
            Distinguishes honest error from documented deception
          </span>
        </div>

        {activeCorrections.length === 0 ? (
          <div className="p-8 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg text-center space-y-2">
            <Wand2 className="w-7 h-7 text-stone-400 mx-auto" />
            <div className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
              No factual checks run in "{activeCase.title}" yet
            </div>
            <p className="text-xs text-stone-500 dark:text-zinc-400 max-w-md mx-auto">
              Enter any claim or click one of the Practice Examples above to test how WIT separates factual slips from coordinated intent.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeCorrections.map((item) => (
              <div
                key={item.id}
                className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono uppercase font-semibold text-amber-700 dark:text-amber-400">
                      {item.category.replace('_', ' ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-stone-500">
                      Confidence: {(item.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono-tabular text-stone-400">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCorrection(item.id)}
                      className="p-1 text-stone-400 hover:text-red-600 rounded"
                      aria-label="Remove factual entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-zinc-800/60 border border-stone-200 dark:border-zinc-700 flex items-start gap-3">
                  <Flame className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-stone-800 dark:text-zinc-200">
                      WIT Observation
                    </div>
                    <div className="text-sm italic font-medium text-amber-700 dark:text-amber-400 mt-0.5">
                      "{item.witObservation}"
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-md space-y-1">
                    <div className="font-semibold text-red-800 dark:text-red-300">
                      Original Claim (Flagged Detail)
                    </div>
                    <p className="text-stone-700 dark:text-zinc-300">"{item.originalClaim}"</p>
                    <div className="text-red-600 dark:text-red-400 font-mono text-[11px] pt-1">
                      Inaccurate: {item.inaccurateDetail}
                    </div>
                  </div>

                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 rounded-md space-y-1">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                      Verified Correction
                    </div>
                    <p className="text-stone-700 dark:text-zinc-300">{item.correctedDetail}</p>
                    <div className="text-emerald-700 dark:text-emerald-400 text-[11px] pt-1">
                      {item.explanation}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-md bg-stone-100 dark:bg-zinc-800/40 border border-stone-200 dark:border-zinc-700 text-xs text-stone-600 dark:text-zinc-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-stone-800 dark:text-zinc-200">
                      Rigorous Distinction:{' '}
                    </span>
                    {item.intentNote}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-zinc-800 text-xs text-stone-500 dark:text-zinc-400">
                  <span className="truncate">
                    Source:{' '}
                    {item.sourceUrl ? (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-blue-600"
                      >
                        {item.sourceTitle}
                      </a>
                    ) : (
                      item.sourceTitle || 'Corpus comparison'
                    )}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const yearMatch = item.correctedDetail.match(/\b(19\d\d|20\d\d)(?:-\d{2}-\d{2})?\b/);
                        const dateStr = yearMatch ? yearMatch[0] : new Date().toISOString().slice(0, 10);
                        onUpdateCase((c) => ({
                          ...c,
                          events: [
                            {
                              id: 'ev_' + uid(),
                              date: dateStr,
                              title: `WIT Check (${item.category}): ${item.inaccurateDetail.slice(0, 50)}`,
                              actors: '',
                              url: item.sourceUrl || '',
                              source: item.sourceTitle || 'WIT Engine comparison',
                              notes: `${item.correctedDetail} — ${item.explanation}`,
                              createdAt: new Date().toISOString(),
                            },
                            ...c.events,
                          ],
                          audit: [
                            {
                              at: new Date().toISOString(),
                              s: `[WIT -> Chronology] Logged dated verification "${dateStr}" to timeline.`,
                            },
                            ...c.audit,
                          ],
                        }));
                        onNavigate?.('chronology');
                      }}
                      className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800 font-medium text-stone-700 dark:text-zinc-300 whitespace-nowrap"
                    >
                      Log to Chronology →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

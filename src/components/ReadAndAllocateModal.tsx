import React, { useState } from 'react';
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clipboard,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  classifyAndAllocateDocument,
  type AllocationResult,
} from '../lib/readAndAllocateEngine.ts';
import type { SourceDoc, TabKey } from '../types/investigation.ts';
import {
  emitModuleBusEvent,
  recordUserLearningSignal,
} from '../lib/selfLearningEngine.ts';

const RESEARCH_REPOSITORIES = [
  {
    id: 'arxiv',
    name: 'arXiv.org',
    tag: 'AI & Math Preprints',
    field: 'cs.CL · econ.GN · cs.SI · q-fin.RM',
    prompt: 'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction))',
    url:
      'https://arxiv.org/search/?query=' +
      encodeURIComponent(
        'cat:cs.CL AND ("claim verification" AND ("evidence retrieval" OR contradiction))'
      ) +
      '&searchtype=all',
  },
  {
    id: 'pwc',
    name: 'Papers With Code',
    tag: 'ML Code & Benchmarks',
    field: 'Machine Learning Benchmarks & Open Code',
    prompt: 'fact verification evidence retrieval benchmark',
    url:
      'https://paperswithcode.com/search?q=' +
      encodeURIComponent('fact verification evidence retrieval benchmark'),
  },
  {
    id: 'openalex',
    name: 'OpenAlex',
    tag: '250M+ Papers',
    field: 'Global Peer-Reviewed Works · Policy & Economics',
    prompt: 'public procurement conflict of interest beneficial ownership',
    url:
      'https://openalex.org/works?filter=default.search:' +
      encodeURIComponent('public procurement conflict of interest beneficial ownership'),
  },
  {
    id: 's2',
    name: 'Semantic Scholar',
    tag: 'AI TL;DR Summaries',
    field: 'Computer Science · Social Sciences · Citation Graphs',
    prompt: 'evidence retrieval fact checking contradiction detection',
    url:
      'https://www.semanticscholar.org/search?q=' +
      encodeURIComponent('evidence retrieval fact checking contradiction detection'),
  },
  {
    id: 'hf',
    name: 'Hugging Face Daily Papers',
    tag: 'Daily Trending Papers',
    field: 'Transformers · Reasoning · Document Grounding',
    prompt: 'verification reasoning grounding',
    url:
      'https://huggingface.co/papers?q=' +
      encodeURIComponent('verification reasoning grounding'),
  },
  {
    id: 'distill',
    name: 'Distill.pub',
    tag: 'Visual ML Explanations',
    field: 'Interpretability · Attention & Attribution',
    prompt: 'attention attribution interpretability',
    url:
      'https://scholar.google.com/scholar?q=' +
      encodeURIComponent('site:distill.pub attention interpretability'),
  },
];

interface ReadAndAllocateModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingDocs: SourceDoc[];
  onAllocateToWorkspace: (doc: {
    title: string;
    text: string;
    provider: string;
    category: string;
    targetSpace: string;
  }) => void;
  onNavigate: (tab: TabKey, opts?: any) => void;
}

export const ReadAndAllocateModal: React.FC<ReadAndAllocateModalProps> = ({
  isOpen,
  onClose,
  existingDocs,
  onAllocateToWorkspace,
  onNavigate,
}) => {
  const [selectedDocId, setSelectedDocId] = useState<string>(existingDocs[0]?.id || '');
  const [customTitle, setCustomTitle] = useState('');
  const [customText, setCustomText] = useState('');
  const [isReading, setIsReading] = useState(false);
  const [result, setResult] = useState<(AllocationResult & { title: string }) | null>(null);
  const [reposMinimized, setReposMinimized] = useState(false);
  const [expandedRepos, setExpandedRepos] = useState<Record<string, boolean>>({});
  const [copiedRepoId, setCopiedRepoId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRunAllocate = () => {
    setIsReading(true);
    setResult(null);
    setTimeout(() => {
      let docTitle = customTitle.trim();
      let docText = customText.trim();
      let provider = 'Read & Allocate Upload';

      if (!docTitle && selectedDocId) {
        const found = existingDocs.find((d) => d.id === selectedDocId);
        if (found) {
          docTitle = found.title;
          docText = found.text;
          provider = found.provider;
        }
      }

      if (!docTitle) {
        docTitle = 'Untitled Document';
      }

      const allocation = classifyAndAllocateDocument({
        title: docTitle,
        text: docText,
        provider,
      });

      setResult({
        ...allocation,
        title: docTitle,
      });
      setIsReading(false);
    }, 400);
  };

  const handleConfirmDeposit = () => {
    if (!result) return;
    let category = 'manual';
    if (result.targetSpace === 'school') category = 'institutional';
    else if (result.targetSpace === 'university') category = 'academic';
    else if (result.targetSpace === 'self_improvement') category = 'institutional';
    else category = 'primary_record';

    onAllocateToWorkspace({
      title: result.title,
      text: customText || existingDocs.find((d) => d.id === selectedDocId)?.text || 'Read & Allocate processed content.',
      provider: result.subCategory,
      category,
      targetSpace: result.targetSpace,
    });

    // Trigger self-learning engine update & nervous bus emission
    void recordUserLearningSignal('topic', result.subCategory);
    void emitModuleBusEvent({
      fromModule: 'ReadAndAllocate',
      toModule: 'SelfImprovementGraph',
      kind: 'document.added',
      summary: `Read & allocated "${result.title}" to ${result.spaceLabel} (${result.subCategory})`,
    });

    // Navigate to respective space
    if (result.targetSpace === 'school') {
      onNavigate('upgrades', { upgradeSubTab: 'school' });
    } else if (result.targetSpace === 'university') {
      onNavigate('upgrades', { upgradeSubTab: 'university' });
    } else if (result.targetSpace === 'self_improvement') {
      onNavigate('upgrades', { upgradeSubTab: 'nervous_system' });
    } else {
      onNavigate('sources');
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl space-y-0">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#2A2E39] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <Brain className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Read &amp; Allocate Intelligent Reader
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Let the engine read documents and auto-route them to School, University, Investigation, or Self-Improvement.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {existingDocs.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Choose an existing vault document or paste text below
              </label>
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg"
              >
                <option value="">-- Paste custom text or select from vault --</option>
                {existingDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.provider})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Or enter custom title &amp; content to read
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Document title or subject..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg mb-2"
            />
            <textarea
              rows={4}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Paste article, curriculum notes, legal text, or machine learning research here..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-[#2A2E39] rounded-lg"
            />
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50/70 dark:bg-[#131722]/60 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                Find papers to feed the engine (Expand for Field &amp; Exact Prompt)
              </span>
              <div className="flex items-center gap-1.5">
                {!reposMinimized && (
                  <button
                    type="button"
                    onClick={() => {
                      const allOpen = RESEARCH_REPOSITORIES.every((r) => expandedRepos[r.id]);
                      if (allOpen) {
                        setExpandedRepos({});
                      } else {
                        const next: Record<string, boolean> = {};
                        RESEARCH_REPOSITORIES.forEach((r) => {
                          next[r.id] = true;
                        });
                        setExpandedRepos(next);
                      }
                    }}
                    className="px-2 py-1 text-[10px] font-medium rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-blue-500"
                  >
                    {RESEARCH_REPOSITORIES.every((r) => expandedRepos[r.id])
                      ? 'Minimize all'
                      : 'Expand all'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReposMinimized((v) => !v)}
                  aria-expanded={!reposMinimized}
                  className="inline-flex items-center gap-0.5 px-2 py-1 text-[10px] font-medium rounded border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 hover:border-blue-500"
                >
                  {reposMinimized ? (
                    <>
                      Expand <ChevronDown className="w-3 h-3" />
                    </>
                  ) : (
                    <>
                      Minimize <ChevronUp className="w-3 h-3" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {!reposMinimized && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RESEARCH_REPOSITORIES.map((repo) => {
                  const isOpen = Boolean(expandedRepos[repo.id]);
                  const isCopied = copiedRepoId === repo.id;
                  return (
                    <div
                      key={repo.id}
                      className="rounded-lg border border-slate-200 dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRepos((prev) => ({ ...prev, [repo.id]: !prev[repo.id] }))
                        }
                        aria-expanded={isOpen}
                        className="w-full p-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-[#131722]/60 transition-colors min-h-[40px]"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {repo.name}
                          </div>
                          <div className="text-[10px] text-blue-600 dark:text-blue-400 truncate">
                            {repo.tag}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                          {isOpen ? 'Minimize' : 'Expand'}
                          {isOpen ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-2.5 pb-2.5 pt-2 border-t border-slate-100 dark:border-[#2A2E39] space-y-2 text-[11px]">
                          <div className="text-slate-700 dark:text-slate-300">
                            <span className="font-semibold">Field:</span> {repo.field}
                          </div>
                          <div className="p-2 rounded border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] font-mono-tabular text-[10px] text-slate-800 dark:text-slate-200 break-words select-all">
                            {repo.prompt}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(repo.prompt).catch(() => {});
                                setCopiedRepoId(repo.id);
                                window.setTimeout(() => setCopiedRepoId(null), 1800);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-blue-500"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" /> Copied
                                </>
                              ) : (
                                <>
                                  <Clipboard className="w-3 h-3" /> Copy prompt
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomTitle((prev) => prev.trim() || `${repo.name} — ${repo.field}`)
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-blue-500"
                            >
                              Use as title
                            </button>
                            <a
                              href={repo.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2962FF] text-white font-medium hover:bg-blue-700"
                            >
                              Open search <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              type="button"
              disabled={isReading || (!selectedDocId && !customText.trim())}
              onClick={handleRunAllocate}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#2962FF] text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {isReading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Reading &amp; Analyzing Document...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Read &amp; Allocate Document
                </>
              )}
            </button>
          </div>

          {result && (
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/20 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-900 dark:text-blue-200">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Allocation Decision: {result.spaceLabel}</span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono-tabular bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300">
                  {Math.round(result.confidence * 100)}% match
                </span>
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                <div><strong>Sub-Category:</strong> {result.subCategory}</div>
                <div><strong>AI Summary:</strong> {result.summary}</div>
              </div>
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmDeposit}
                  className="flex-1 px-3 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                >
                  Confirm &amp; Deposit to Space
                </button>
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  Download,
  GraduationCap,
  Languages,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { InvestigationCase, SourceDoc } from '../types/investigation.ts';
import {
  adreConvoActionApi,
  adreGlossaryActionApi,
  clearAdreAlertsApi,
  fetchAdreStateApi,
  forageAdreSourcesApi,
  runAdreChatApi,
  runAdreTutorApi,
  updateAdrePrefsApi,
  type AdreWorkspaceClientState,
} from '../lib/api.ts';
import { computePubKey, uid } from '../lib/scav.ts';

interface AdreWorkspaceTabProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
}

const ADAPTER_OPTIONS = [
  { id: 'openalex', label: 'OpenAlex (Scholarly Works)' },
  { id: 'crossref', label: 'Crossref (DOI Registry)' },
  { id: 'gutendex', label: 'Project Gutenberg (Gutendex PD)' },
  { id: 'ia', label: 'Internet Archive (Catalog)' },
];

const ADRE_LANGUAGES = [
  'English',
  'isiXhosa',
  'isiZulu',
  'isiNdebele',
  'Sesotho',
  'Setswana',
  'Sepedi',
  'Tshivenda',
  'Xitsonga',
  'siSwati',
  'Other',
];

const ADRE_DISCIPLINES = [
  'Mathematics',
  'English',
  'Science',
  'Social Sciences',
  'History',
  'Geography',
  'Languages',
  'Business & Finance',
  'Law (general concepts)',
  'Engineering (concepts)',
  'Health (general concepts)',
  'Arts',
  'Computer Science',
];

const ADRE_STUDY_LEVELS = [
  'Grade 1-3',
  'Grade 4-6',
  'Grade 7-9',
  'Grade 10-12',
  'University / College',
  'Continuing learning',
];

const CAPABILITY_MATRIX: Array<[string, string]> = [
  ['ADRE Forage Metadata Harvesting', 'Operational via server OpenAlex, Crossref, Gutendex & Internet Archive adapters'],
  ['Copyright Zone Triage (Zone 1 vs Zone 2)', 'Operational — enforces strictest PD/CC0/CC-BY quarantine before study use'],
  ['Andre Non-Professional Tutor + Safety Boundary', 'Operational — deterministic emergency/personal advice block + server AI routing'],
  ['Multi-Conversation Epistemic ADRE Chat', 'Operational — server-routed AI with opt-in case excerpts & no fabricated outputs'],
  ['Bilingual Translation Glossary (Immutable Original)', 'Operational — preserves original text separately; requires speaker verification'],
  ['Full-text Autonomous Extraction from Forage Leads', 'Leads require explicit promotion to case Sources Archive before ingestion'],
];

export const AdreWorkspaceTab: React.FC<AdreWorkspaceTabProps> = ({ activeCase, onUpdateCase }) => {
  const [subTab, setSubTab] = useState<'forage' | 'tutor' | 'chat' | 'status'>('forage');
  const [state, setState] = useState<AdreWorkspaceClientState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Forage form
  const [forageTopic, setForageTopic] = useState('');
  const [selectedAdapters, setSelectedAdapters] = useState<string[]>(['openalex', 'crossref']);
  const [isForaging, setIsForaging] = useState(false);
  const [zoneFilter, setZoneFilter] = useState<'all' | 'zone1' | 'zone2'>('all');

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  // Tutor state
  const [tutorInput, setTutorInput] = useState('');
  const [isTutoring, setIsTutoring] = useState(false);

  // Glossary form
  const [glLang, setGlLang] = useState('isiXhosa');
  const [glOrig, setGlOrig] = useState('');
  const [glTr, setGlTr] = useState('');
  const [glConf, setGlConf] = useState<'low' | 'medium' | 'high'>('low');
  const [glVerified, setGlVerified] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  useEffect(() => {
    void fetchAdreStateApi()
      .then((res) => {
        setState(res.state);
        if (res.state.prefs.lastTopic) setForageTopic(res.state.prefs.lastTopic);
        if (res.state.prefs.lastAdapters?.length) setSelectedAdapters(res.state.prefs.lastAdapters);
      })
      .catch((err) => setErrorMsg(err?.message || 'Failed to load ADRE workspace.'))
      .finally(() => setLoading(false));
  }, []);

  const downloadJson = (obj: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(u), 3000);
  };

  const handleForage = async () => {
    if (!forageTopic.trim() || selectedAdapters.length === 0) return;
    setIsForaging(true);
    setErrorMsg(null);
    try {
      const res = await forageAdreSourcesApi(forageTopic.trim(), selectedAdapters);
      setState(res.state);
    } catch (err: any) {
      setErrorMsg(err?.message || 'ADRE forage failed.');
    } finally {
      setIsForaging(false);
    }
  };

  const promoteLeadToSources = (lead: AdreWorkspaceClientState['sources'][number]) => {
    const doc: SourceDoc = {
      id: 'adre_' + uid(),
      title: lead.title,
      url: lead.url,
      date: lead.date,
      text: `${lead.title}. Origin: ${lead.origin} (${lead.cls}). Access: ${lead.access}. Zoning: ${lead.zone}. Retrieval: metadata only — inspect original source before citing.`,
      ret: 'headline',
      root: lead.origin,
      provider: `ADRE Forage (${lead.origin})`,
      category: lead.origin.includes('OpenAlex') || lead.origin.includes('Crossref') ? 'academic' : 'institutional',
      pubKey: computePubKey({ url: lead.url, title: lead.title, date: lead.date }),
      ingestedAt: new Date().toISOString(),
      extracted: false,
    };
    onUpdateCase((c) => ({
      ...c,
      docs: c.docs.some((d) => d.pubKey === doc.pubKey) ? c.docs : [doc, ...c.docs],
      audit: [
        {
          at: new Date().toISOString(),
          s: `[ADRE Forage -> Sources] Promoted unverified metadata lead "${lead.title}" (${lead.zone}).`,
        },
        ...c.audit,
      ],
    }));
  };

  const handleSendChat = async () => {
    if (!chatInput.trim() || !state) return;
    setIsChatting(true);
    setErrorMsg(null);
    try {
      const docExcerpts = state.prefs.sendDocs
        ? activeCase.docs.slice(0, 6).map((d) => ({ title: d.title, excerpt: d.text.slice(0, 1000) }))
        : [];
      const res = await runAdreChatApi({
        convoId: state.activeConvoId,
        message: chatInput.trim(),
        personality: state.prefs.personality,
        sendDocs: state.prefs.sendDocs,
        docExcerpts,
      });
      setState(res.state);
      setChatInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Chat failed.');
    } finally {
      setIsChatting(false);
    }
  };

  const handleSendTutor = async () => {
    if (!tutorInput.trim() || !state) return;
    setIsTutoring(true);
    setErrorMsg(null);
    try {
      const res = await runAdreTutorApi({
        message: tutorInput.trim(),
        level: state.prefs.tutorLevel,
        discipline: state.prefs.tutorDiscipline,
      });
      setState(res.state);
      setTutorInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Tutor query failed.');
    } finally {
      setIsTutoring(false);
    }
  };

  const activeConvo = state?.convos.find((c) => c.id === state.activeConvoId) || state?.convos[0];
  const filteredSources = (state?.sources || []).filter((s) => {
    if (zoneFilter === 'zone1') return s.zone.startsWith('Zone 1');
    if (zoneFilter === 'zone2') return s.zone.startsWith('Zone 2');
    return true;
  });
  const unreadAlerts = state?.alerts.filter((a) => !a.read).length || 0;

  if (loading && !state) {
    return (
      <div className="p-8 text-center text-xs text-stone-500 dark:text-zinc-400">
        Loading ADRE Studio &amp; Forage Workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header & Sub-Navigation */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
              ADRE v11.4 — Public Forage, Safety-Guarded Tutor &amp; Epistemic Chat
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1">
              Harvests OpenAlex, Crossref, Gutendex &amp; Internet Archive leads with strict copyright quarantine, runs the Andre non-professional tutor, and maintains immutable bilingual glossaries.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['forage', 'ADRE Forage', Search],
                ['tutor', 'Andre Tutor', GraduationCap],
                ['chat', 'ADRE Chat', MessageSquare],
                ['status', `Status & Glossary (${unreadAlerts})`, BookOpen],
              ] as const
            ).map(([k, lbl, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border ${
                  subTab === k
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-md text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}
      </section>

      {/* 1. ADRE FORAGE */}
      {subTab === 'forage' && state && (
        <div className="space-y-5">
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Public Metadata Forage (Zone 1 Reusable vs Zone 2 Copyright Quarantine)
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Catalog hits are logged strictly as <strong>unverified metadata leads</strong>. Works without public-domain, CC0, or CC-BY licence strings are isolated into Zone 2 quarantine.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={forageTopic}
                onChange={(e) => setForageTopic(e.target.value)}
                placeholder="Enter topic, historical work, policy, or screenplay keyword..."
                className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <button
                type="button"
                disabled={isForaging || !forageTopic.trim()}
                onClick={() => void handleForage()}
                className="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                {isForaging ? 'Foraging Catalogues...' : 'Forage Now'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedAdapters(['gutendex', 'ia']);
                  if (!forageTopic.trim()) setForageTopic('screenplay');
                }}
                className="px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Screenplay Preset (PD)
              </button>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-stone-700 dark:text-zinc-300">
              {ADAPTER_OPTIONS.map((ad) => (
                <label key={ad.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedAdapters.includes(ad.id)}
                    onChange={(e) => {
                      setSelectedAdapters((prev) =>
                        e.target.checked ? [...prev, ad.id] : prev.filter((x) => x !== ad.id)
                      );
                    }}
                  />
                  {ad.label}
                </label>
              ))}
            </div>
          </section>

          {/* Recent Forage Jobs */}
          {state.jobs.length > 0 && (
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                Recent Forage Jobs ({state.jobs.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {state.jobs.slice(0, 6).map((j) => (
                  <div
                    key={j.id}
                    className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded flex justify-between items-center gap-2"
                  >
                    <div>
                      <div className="font-medium text-stone-800 dark:text-zinc-200">
                        {j.topic} ({j.status})
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono-tabular">
                        Scanned {j.found} · Added {j.added} · {j.adapters.join(', ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Source Register */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                ADRE Source Register ({filteredSources.length})
              </div>
              <div className="flex items-center gap-2 text-xs">
                {(['all', 'zone1', 'zone2'] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoneFilter(z)}
                    className={`px-2.5 py-1 rounded border ${
                      zoneFilter === z
                        ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'border-stone-300 dark:border-zinc-700'
                    }`}
                  >
                    {z === 'all' ? 'All Zones' : z === 'zone1' ? 'Zone 1 Reusable' : 'Zone 2 Quarantine'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    downloadJson(
                      { schema: 'scavenger.adre.source-register', sources: state.sources },
                      'adre_source_register.json'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded"
                >
                  <Download className="w-3 h-3" /> Export Register JSON
                </button>
              </div>
            </div>

            {filteredSources.length === 0 ? (
              <p className="text-xs text-stone-500">
                No source leads foraged yet. Enter a topic above to run live catalogue harvesting.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {filteredSources.slice(0, 50).map((s) => {
                  const isZone1 = s.zone.startsWith('Zone 1');
                  return (
                    <div key={s.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-stone-900 dark:text-zinc-100">
                            {s.title}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              isZone1
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {s.zone}
                          </span>
                        </div>
                        <div className="text-stone-500 dark:text-zinc-400">
                          {s.origin} · {s.cls} · {s.access} · {s.status} ({s.retrieval})
                        </div>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400 hover:underline break-all"
                        >
                          {s.url}
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => promoteLeadToSources(s)}
                        className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800 shrink-0"
                      >
                        Add Lead to Case Sources →
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. ANDRE TUTOR */}
      {subTab === 'tutor' && state && (
        <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
          <div className="p-3.5 rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span>
              <strong>Educational Information Only:</strong> Andre explains academic concepts and quizzes you at your chosen level. It never provides medical diagnosis, emergency help, legal counsel, or personal financial advice — deterministic safety boundaries intercept and redirect any such queries before reaching any model.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                Study Level
              </label>
              <select
                value={state.prefs.tutorLevel}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({ tutorLevel: e.target.value });
                  setState(res.state);
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_STUDY_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                Academic Discipline
              </label>
              <select
                value={state.prefs.tutorDiscipline}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({ tutorDiscipline: e.target.value });
                  setState(res.state);
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
            {state.tutorMsgs.length === 0 ? (
              <p className="text-xs text-stone-500">
                Ask Andre to explain a concept, set a quiz question, or walk through a study problem.
              </p>
            ) : (
              state.tutorMsgs.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-md text-xs ${
                    m.role === 'user'
                      ? 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900'
                      : m.safetyKind
                        ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex justify-between font-semibold mb-1 text-[11px] text-stone-500">
                    <span>{m.role === 'user' ? 'Learner' : `Andre (${m.provider || 'Tutor'})`}</span>
                    <span className="font-mono-tabular">{m.at.slice(11, 19)}</span>
                  </div>
                  <div className="whitespace-pre-wrap text-stone-800 dark:text-zinc-200">{m.text}</div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={tutorInput}
              onChange={(e) => setTutorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendTutor();
                }
              }}
              placeholder="Ask a conceptual study question, or type: quiz me on linear equations"
              className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <button
              type="button"
              disabled={isTutoring || !tutorInput.trim()}
              onClick={() => void handleSendTutor()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {isTutoring ? 'Thinking...' : 'Ask Tutor'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await runAdreTutorApi({ action: 'clear' });
                setState(res.state);
              }}
              className="px-3 py-2 text-xs border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              Clear Thread
            </button>
          </div>
        </section>
      )}

      {/* 3. ADRE CHAT */}
      {subTab === 'chat' && state && (
        <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                Active Conversation
              </label>
              <div className="flex gap-1.5">
                <select
                  value={activeConvo?.id || ''}
                  onChange={async (e) => {
                    const res = await adreConvoActionApi('select', { convoId: e.target.value });
                    setState(res.state);
                  }}
                  className="flex-1 px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
                >
                  {state.convos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await adreConvoActionApi('create');
                    setState(res.state);
                  }}
                  className="px-2.5 py-2 border border-stone-300 dark:border-zinc-700 rounded-md"
                  title="New conversation"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                ADRE Personality (Style Only)
              </label>
              <select
                value={state.prefs.personality}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({
                    personality: e.target.value as AdreWorkspaceClientState['prefs']['personality'],
                  });
                  setState(res.state);
                }}
                className="w-full px-2.5 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {(['Analyst', 'Guide', 'Sentinel', 'Conversationalist'] as const).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={state.prefs.sendDocs}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({ sendDocs: e.target.checked });
                  setState(res.state);
                }}
              />
              <span>Include active case document excerpts ({activeCase.docs.length} available)</span>
            </label>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
            {(activeConvo?.msgs || []).length === 0 ? (
              <p className="text-xs text-stone-500">
                No messages in this conversation yet. ADRE Chat strictly preserves epistemic guardrails and never infers coordination from co-appearance.
              </p>
            ) : (
              activeConvo!.msgs.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-md text-xs ${
                    m.role === 'user'
                      ? 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900'
                      : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex justify-between font-semibold mb-1 text-[11px] text-stone-500">
                    <span>{m.role === 'user' ? 'You' : `ADRE (${m.provider || state.prefs.personality})`}</span>
                    <span className="font-mono-tabular">{m.at.slice(11, 19)}</span>
                  </div>
                  <div className="whitespace-pre-wrap text-stone-800 dark:text-zinc-200">{m.text}</div>
                </div>
              ))
            )}
          </div>

          <div className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendChat();
                }
              }}
              placeholder="Ask ADRE to evaluate a source chain, anomaly, or methodological check..."
              className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <button
              type="button"
              disabled={isChatting || !chatInput.trim()}
              onClick={() => void handleSendChat()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {isChatting ? 'Sending...' : 'Send'}
            </button>
          </div>
        </section>
      )}

      {/* 4. STATUS, ALERTS & TRANSLATION GLOSSARY */}
      {subTab === 'status' && state && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Honest Implementation Matrix */}
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                ADRE Module Capability Matrix
              </div>
              <div className="divide-y divide-stone-200 dark:divide-zinc-800 text-xs">
                {CAPABILITY_MATRIX.map(([cap, st]) => (
                  <div key={cap} className="py-2">
                    <div className="font-medium text-stone-800 dark:text-zinc-200">{cap}</div>
                    <div className="text-stone-500 dark:text-zinc-400">{st}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Alerts Feed */}
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-amber-600" />
                  ADRE Alerts ({state.alerts.length})
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await clearAdreAlertsApi();
                      setState(res.state);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-zinc-700 rounded"
                  >
                    <Trash2 className="w-3 h-3" /> Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadJson(state, 'adre_workspace_backup.json')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-zinc-700 rounded"
                  >
                    <Download className="w-3 h-3" /> Export Backup
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {state.alerts.length === 0 ? (
                  <p className="text-stone-500">No active alerts.</p>
                ) : (
                  state.alerts.slice(0, 20).map((al) => (
                    <div key={al.id} className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span className="uppercase">{al.kind}</span>
                        <span className="font-mono-tabular text-stone-500">{al.at.slice(0, 19)}</span>
                      </div>
                      <div className="text-stone-700 dark:text-zinc-300 mt-0.5">{al.text}</div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Bilingual Glossary (Immutable Original) */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Languages className="w-4 h-4 text-blue-600" />
                  Bilingual Translation Glossary (Original Kept Immutable)
                </h3>
                <p className="text-xs text-stone-500 dark:text-zinc-400">
                  Original-language passages remain separate and unaltered. Draft translations carry unverified status until checked by a competent human speaker.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <select
                value={glLang}
                onChange={(e) => setGlLang(e.target.value)}
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <input
                value={glOrig}
                onChange={(e) => setGlOrig(e.target.value)}
                placeholder="Original source term or excerpt *"
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <input
                value={glTr}
                onChange={(e) => setGlTr(e.target.value)}
                placeholder="Translation *"
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <select
                value={glConf}
                onChange={(e) => setGlConf(e.target.value as 'low' | 'medium' | 'high')}
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="low">Confidence: Low</option>
                <option value="medium">Confidence: Medium</option>
                <option value="high">Confidence: High</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={glVerified}
                  onChange={(e) => setGlVerified(e.target.checked)}
                />
                <span>Verified by a competent speaker</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isTranslating || !glOrig.trim()}
                  onClick={async () => {
                    setIsTranslating(true);
                    setErrorMsg(null);
                    try {
                      const res = await adreGlossaryActionApi({
                        action: 'translate_assist',
                        orig: glOrig.trim(),
                        targetLang: glLang,
                      });
                      setState(res.state);
                      setGlOrig('');
                      setGlTr('');
                    } catch (err: any) {
                      setErrorMsg(err?.message || 'AI draft translation failed.');
                    } finally {
                      setIsTranslating(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  {isTranslating ? 'Drafting...' : 'AI Draft Translation (Unverified)'}
                </button>
                <button
                  type="button"
                  disabled={!glOrig.trim() || !glTr.trim()}
                  onClick={async () => {
                    const res = await adreGlossaryActionApi({
                      action: 'add',
                      lang: glLang,
                      orig: glOrig.trim(),
                      tr: glTr.trim(),
                      conf: glConf,
                      verified: glVerified,
                    });
                    setState(res.state);
                    setGlOrig('');
                    setGlTr('');
                    setGlVerified(false);
                  }}
                  className="px-4 py-1.5 font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-40"
                >
                  Add Glossary Entry
                </button>
              </div>
            </div>

            {state.glossary.length > 0 && (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800 text-xs pt-2">
                {state.glossary.map((g) => (
                  <div key={g.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-zinc-100">{g.lang}:</span>{' '}
                        <span className="font-medium text-stone-800 dark:text-zinc-200">{g.orig}</span>{' '}
                        <span aria-hidden="true">→</span>{' '}
                        <span className="text-blue-700 dark:text-blue-400 font-medium">{g.tr}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono-tabular">
                        Confidence: {g.conf} · {g.verified ? 'Speaker-Verified' : 'UNVERIFIED'}
                        {g.translatedBy ? ` · ${g.translatedBy}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adreGlossaryActionApi({ action: 'toggle_verify', id: g.id });
                        setState(res.state);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] shrink-0 ${
                        g.verified
                          ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                          : 'border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {g.verified ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                      {g.verified ? 'Verified' : 'Verify Translation'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  Flame,
  Mic,
  MicOff,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { InvestigationCase, InvestigationHypothesis } from '../types/investigation.ts';
import {
  TEA_ROOM_STORAGE_KEY,
  getSelectedLibraryCountryCode,
  listStoredLibraryFiles,
  saveTextToLibrary,
} from '../lib/libraryStore.ts';
import { analyzeWitClaimApi, getRuntimeMode } from '../lib/api.ts';
import { WIT_HANDOFF_CLAIM_KEY } from '../lib/selfLearningEngine.ts';
import { OFFLINE_SERVER_MESSAGE } from '../lib/version.ts';
import { logDecision, type EvidenceGradeLabel } from '../lib/spine.ts';

interface Props {
  activeCase: InvestigationCase | null;
  onUpdateCase?: (updater: (c: InvestigationCase) => InvestigationCase) => void;
}

type WitCategory =
  | 'location'
  | 'age_dob'
  | 'identity'
  | 'timeline'
  | 'event_loc'
  | 'organisation'
  | 'numerical'
  | 'general';

interface MatchedSourceSnippet {
  sourceName: string;
  origin: 'Case Source' | 'Library';
  excerpt: string;
}

interface TeaClaimRecord {
  id: string;
  statement: string;
  category: WitCategory;
  flagTone: 'pants_on_fire' | 'spicy_exaggeration' | 'multi_root_match' | 'unproven';
  grade: EvidenceGradeLabel;
  ratingLabel: string;
  explanation: string;
  detailFlags: string[];
  matchedSources: MatchedSourceSnippet[];
  sourceType: 'speech' | 'typed' | 'audio_file';
  timestamp: string;
  aiCheckNote?: string;
}

const WIT_CATEGORIES: Array<{ value: WitCategory; label: string }> = [
  { value: 'general', label: 'General claim' },
  { value: 'timeline', label: 'Timeline / dates' },
  { value: 'location', label: 'Location / seat' },
  { value: 'age_dob', label: 'Age / date of birth' },
  { value: 'identity', label: 'Identity / role' },
  { value: 'event_loc', label: 'Event location' },
  { value: 'organisation', label: 'Organisation' },
  { value: 'numerical', label: 'Number / amount' },
];

const STOP_WORDS = new Set([
  'about', 'after', 'again', 'always', 'another', 'because', 'before', 'being',
  'between', 'could', 'every', 'everyone', 'first', 'from', 'have', 'into',
  'knows', 'maybe', 'might', 'more', 'most', 'never', 'only', 'other', 'over',
  'should', 'since', 'some', 'such', 'than', 'that', 'their', 'them', 'then',
  'there', 'these', 'they', 'this', 'those', 'through', 'under', 'very',
  'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your',
]);

function extractKeywords(statement: string): string[] {
  const words = statement
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 12);
}

function buildExcerpt(text: string, keywords: string[]): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const lower = normalized.toLowerCase();
  let hitIdx = -1;
  for (const kw of keywords) {
    const idx = lower.indexOf(kw);
    if (idx >= 0) {
      hitIdx = idx;
      break;
    }
  }
  if (hitIdx < 0) {
    return normalized.slice(0, 170) + (normalized.length > 170 ? '…' : '');
  }
  const start = Math.max(0, hitIdx - 60);
  const end = Math.min(normalized.length, hitIdx + 140);
  return `${start > 0 ? '…' : ''}${normalized.slice(start, end)}${end < normalized.length ? '…' : ''}`;
}

/**
 * Offline WIT line-by-line slip detector (simple rules, no AI or server required).
 */
function runOfflineWitChecks(statement: string, category: WitCategory): string[] {
  const flags: string[] = [];
  const lower = statement.toLowerCase();

  // Check multiple years that may indicate a timeline / before-after slip
  const years = Array.from(statement.matchAll(/\b(19|20)\d{2}\b/g)).map((m) => Number(m[0]));
  if (years.length >= 2) {
    const unique = Array.from(new Set(years));
    if (unique.length >= 2 && /\b(before|after|already|only took|signed|prior to|even though)\b/.test(lower)) {
      flags.push(
        `Timeline check: statement mentions years ${unique.join(', ')} with sequence wording. Verify which date actually happened first in primary records.`
      );
    }
  }

  // Age vs birth-year quick check (rough flag, never a verdict)
  const birthMatch = statement.match(/\bborn\b[^0-9]{0,20}\b((19|20)\d{2})\b/i);
  const ageMatch = statement.match(/\b(\d{1,3})\s+years?\s+old\b/i);
  if (birthMatch && ageMatch && years.length >= 2) {
    const birthYear = Number(birthMatch[1]);
    const statedAge = Number(ageMatch[1]);
    const refYear = years.find((y) => y !== birthYear);
    if (refYear && Math.abs(refYear - birthYear - statedAge) > 1) {
      flags.push(
        `Age / DOB flag: born ${birthYear} and event year ${refYear} differ by ${refYear - birthYear} years, while statement says ${statedAge} years old. Check exact months and records.`
      );
    }
  }

  // Rounded / sweeping numeric wording
  if (category === 'numerical' || /\b(\d+%|\$\d+|\d+\s?(million|billion|thousand))\b/i.test(statement)) {
    if (/\b(exact|exactly|always|every|100%|all)\b/i.test(lower)) {
      flags.push(
        'Number flag: exact or absolute wording next to a figure. Confirm denominator, date range, and original table (marked "not-checked" until primary file is read).'
      );
    }
  }

  // Location / seat / venue slip prompt
  if (category === 'location' || category === 'event_loc') {
    flags.push(
      'Location check: confirm the exact city, building, or office seat from an official filing — different branches often share an organisation name.'
    );
  }

  // Identity / organisation role prompt
  if (category === 'identity' || category === 'organisation') {
    flags.push(
      'Identity / role check: check whether the person actually held that title on the stated date, and keep background separate from the claim itself.'
    );
  }

  return flags;
}

function loadStoredClaims(): TeaClaimRecord[] {
  try {
    const raw = localStorage.getItem(TEA_ROOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((c: any) => {
      const legacyVerdict = c.verdict || c.flagTone || 'unproven';
      const flagTone: TeaClaimRecord['flagTone'] =
        legacyVerdict === 'solid_tea' || legacyVerdict === 'multi_root_match'
          ? 'multi_root_match'
          : legacyVerdict === 'pants_on_fire'
          ? 'pants_on_fire'
          : legacyVerdict === 'spicy_exaggeration'
          ? 'spicy_exaggeration'
          : 'unproven';
      const grade: EvidenceGradeLabel =
        c.grade === 'supported (multiple roots)' ||
        c.grade === 'disputed' ||
        c.grade === 'unproven (so far)'
          ? c.grade
          : flagTone === 'multi_root_match'
          ? 'supported (multiple roots)'
          : flagTone === 'pants_on_fire'
          ? 'disputed'
          : 'unproven (so far)';
      return {
        id: String(c.id || `tea_${Date.now()}`),
        statement: String(c.statement || ''),
        category: (c.category as WitCategory) || 'general',
        flagTone,
        grade,
        ratingLabel: String(c.ratingLabel || 'Needs check (not-checked)'),
        explanation: String(c.explanation || ''),
        detailFlags: Array.isArray(c.detailFlags) ? c.detailFlags : [],
        matchedSources: Array.isArray(c.matchedSources) ? c.matchedSources : [],
        sourceType: c.sourceType || 'typed',
        timestamp: String(c.timestamp || ''),
        aiCheckNote: c.aiCheckNote ? String(c.aiCheckNote) : undefined,
      };
    });
  } catch {
    return [];
  }
}

function saveStoredClaims(claims: TeaClaimRecord[]): void {
  try {
    localStorage.setItem(TEA_ROOM_STORAGE_KEY, JSON.stringify(claims));
  } catch {
    // Ignore storage quota errors
  }
}

export const TeaRoomTab: React.FC<Props> = ({ activeCase, onUpdateCase }) => {
  const [claimInput, setClaimInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<WitCategory>('general');
  const [isRecording, setIsRecording] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [claims, setClaims] = useState<TeaClaimRecord[]>(() => loadStoredClaims());
  const [analyzing, setAnalyzing] = useState(false);
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [cardNotice, setCardNotice] = useState<Record<string, string>>({});
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    saveStoredClaims(claims);
  }, [claims]);

  useEffect(() => {
    try {
      const pending = localStorage.getItem(WIT_HANDOFF_CLAIM_KEY);
      if (pending) {
        setClaimInput(pending);
        setSelectedCategory('timeline');
        localStorage.removeItem(WIT_HANDOFF_CLAIM_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    const reload = () => setClaims(loadStoredClaims());
    window.addEventListener('scav-tea-updated', reload);
    window.addEventListener('scav-full-backup-restored', reload);
    return () => {
      window.removeEventListener('scav-tea-updated', reload);
      window.removeEventListener('scav-full-backup-restored', reload);
    };
  }, []);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setClaimInput(transcript);
      };
      rec.onerror = () => {
        setIsRecording(false);
      };
      rec.onend = () => {
        setIsRecording(false);
      };
      recognitionRef.current = rec;
    }
  }, []);

  const toggleSpeechRecording = () => {
    setMicNotice(null);
    if (!recognitionRef.current) {
      setMicNotice(
        'Voice typing is not supported in this browser. Type or paste the claim directly into the box above.'
      );
      return;
    }
    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch {
        setIsRecording(false);
        setMicNotice('Could not start microphone capture. Check browser permissions or type the claim.');
      }
    }
  };

  const evaluateClaim = async (
    text: string,
    source: 'speech' | 'typed' | 'audio_file' = 'typed'
  ) => {
    const clean = text.trim();
    if (!clean) return;
    setAnalyzing(true);
    setMicNotice(null);

    try {
      const keywords = extractKeywords(clean);
      const minHits = keywords.length >= 3 ? 2 : 1;
      const matches: MatchedSourceSnippet[] = [];

      for (const doc of activeCase?.docs || []) {
        const corpus = `${doc.title || ''} ${doc.text || ''}`.toLowerCase();
        const hits = keywords.filter((kw) => corpus.includes(kw));
        if (hits.length >= minHits) {
          matches.push({
            sourceName: doc.title || doc.provider || 'Saved case source',
            origin: 'Case Source',
            excerpt: buildExcerpt(doc.text || doc.title || '', hits),
          });
        }
      }

      const libraryFiles = await listStoredLibraryFiles();
      for (const lf of libraryFiles) {
        if (!lf.text) continue;
        const corpus = `${lf.name} ${lf.text}`.toLowerCase();
        const hits = keywords.filter((kw) => corpus.includes(kw));
        if (hits.length >= minHits) {
          matches.push({
            sourceName: lf.name,
            origin: 'Library',
            excerpt: buildExcerpt(lf.text, hits),
          });
        }
      }

      const distinctSourceNames = new Set(matches.map((m) => m.sourceName.toLowerCase()));
      const rootCount = distinctSourceNames.size;
      const detailFlags = runOfflineWitChecks(clean, selectedCategory);

      const lower = clean.toLowerCase();
      const hasHyperbole =
        /\b(cure|cures|never|always|guarantee|guarantees|secretly|magic|100%|everyone knows|proves everything)\b/.test(
          lower
        );
      const hasRumorSpin = /\b(maybe|rumor|rumour|could|might|allegedly|supposedly|they say)\b/.test(
        lower
      );

      let flagTone: TeaClaimRecord['flagTone'] = 'unproven';
      let grade: EvidenceGradeLabel = 'unproven (so far)';
      let ratingLabel = 'Unproven (so far) · not-checked';
      let explanation = '';

      if (rootCount >= 2 && !hasHyperbole && !hasRumorSpin) {
        flagTone = 'multi_root_match';
        grade = 'supported (multiple roots)';
        ratingLabel = `Flag: matches ${rootCount} saved sources`;
        explanation = `Matching terms appear in ${rootCount} saved documents. Confirm in Evidence Line whether those documents come from truly independent origins.`;
      } else if (rootCount >= 1 && hasHyperbole) {
        flagTone = 'spicy_exaggeration';
        grade = 'disputed';
        ratingLabel = 'Pants-on-fire warning · watch big words';
        explanation = `Related text appears in ${rootCount} saved source${
          rootCount === 1 ? '' : 's'
        }, but sweeping words ("always", "never", "100%", "guarantee") go beyond normal records.`;
      } else if (rootCount === 1) {
        flagTone = 'spicy_exaggeration';
        grade = 'unproven (so far)';
        ratingLabel = 'Single-source flag — look for another root';
        explanation =
          'Matched 1 saved document only. One article is never enough; find a second independent origin before relying on this.';
      } else if (hasHyperbole) {
        flagTone = 'pants_on_fire';
        grade = 'disputed';
        ratingLabel = 'Pants on fire flag · big claim, no saved match';
        explanation =
          'No matching text found in your active case or Library, and the statement uses sweeping absolute words. This is a flag to check, not a verdict.';
      } else if (hasRumorSpin) {
        flagTone = 'spicy_exaggeration';
        grade = 'unproven (so far)';
        ratingLabel = 'Rumor / guesswork wording';
        explanation =
          'Reads like hearsay ("maybe", "rumor", "could", "allegedly") and no matching saved document was found yet.';
      } else {
        flagTone = 'unproven';
        grade = 'unproven (so far)';
        ratingLabel = 'Unproven (so far) · not-checked';
        explanation =
          activeCase?.docs.length || libraryFiles.length
            ? 'No saved case sources or Library files matched this statement closely. Add primary records via Sources or Library first.'
            : 'No saved sources are loaded yet. Add documents in Sources or Library, then re-check this statement.';
      }

      const rec: TeaClaimRecord = {
        id: `tea_${Date.now().toString(36)}`,
        statement: clean,
        category: selectedCategory,
        flagTone,
        grade,
        ratingLabel,
        explanation,
        detailFlags,
        matchedSources: matches.slice(0, 6),
        sourceType: source,
        timestamp: new Date().toLocaleTimeString(),
      };
      setClaims((prev) => [rec, ...prev]);
      logDecision(
        'app',
        'tea_room',
        `Tea Room checked "${clean.slice(0, 48)}" -> flag "${grade}" (${rootCount} saved matches).`
      );
      setClaimInput('');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleOptionalServerAiCheck = async (c: TeaClaimRecord) => {
    const mode = getRuntimeMode();
    if (mode !== 'server' || !activeCase) {
      setClaims((prev) =>
        prev.map((item) =>
          item.id === c.id
            ? {
                ...item,
                aiCheckNote: !activeCase
                  ? 'Open or create an investigation case first, and note: optional AI check needs a server.'
                  : OFFLINE_SERVER_MESSAGE,
              }
            : item
        )
      );
      return;
    }

    setAiBusyId(c.id);
    try {
      const res = await analyzeWitClaimApi(activeCase, c.statement, c.category);
      const summary = `${res.witObservation || res.explanation || 'Server returned no note.'} (Flag only — confirm against primary records.)`;
      setClaims((prev) =>
        prev.map((item) => (item.id === c.id ? { ...item, aiCheckNote: summary } : item))
      );
      logDecision('app', 'tea_room', `Optional server AI check ran for Tea Room claim "${c.statement.slice(0, 40)}".`);
    } catch {
      setClaims((prev) =>
        prev.map((item) =>
          item.id === c.id ? { ...item, aiCheckNote: OFFLINE_SERVER_MESSAGE } : item
        )
      );
    } finally {
      setAiBusyId(null);
    }
  };

  const handleSaveClaimToLibrary = async (c: TeaClaimRecord) => {
    const cc = getSelectedLibraryCountryCode();
    const lines = [
      `Tea Room & WIT Claim Flag (${c.ratingLabel})`,
      `Grade vocabulary: ${c.grade}`,
      `Category: ${c.category}`,
      `Checked: ${c.timestamp}`,
      '',
      'Statement:',
      `"${c.statement}"`,
      '',
      'Note (flag, not a verdict):',
      c.explanation,
      '',
      ...(c.detailFlags.length > 0
        ? ['Line-by-line detail flags:', ...c.detailFlags.map((f) => `- ${f}`), '']
        : []),
      ...(c.matchedSources.length > 0
        ? [
            'Matched Saved Sources:',
            ...c.matchedSources.map(
              (m, i) => `${i + 1}. [${m.origin}] ${m.sourceName}\n   "${m.excerpt}"`
            ),
          ]
        : ['Matched Saved Sources: None yet']),
    ].join('\n');

    const safeTitle = c.statement.slice(0, 42).replace(/[^a-z0-9 _-]+/gi, '').trim() || c.id;
    const saved = await saveTextToLibrary(`Claim Flag — ${safeTitle}.txt`, lines, cc);
    setCardNotice((prev) => ({
      ...prev,
      [c.id]: saved ? 'Saved to Library -> Other.' : 'Already saved in Library.',
    }));
  };

  const handleAddToEvidence = (c: TeaClaimRecord) => {
    if (!activeCase || !onUpdateCase) {
      setCardNotice((prev) => ({
        ...prev,
        [c.id]: 'Open or start an investigation first to save this flag into Evidence.',
      }));
      return;
    }
    const now = new Date().toISOString();
    const hyp: InvestigationHypothesis = {
      id: `hyp_${Date.now().toString(36)}`,
      title: `Tea Room flag [${c.category}]: ${c.statement.slice(0, 48)}${c.statement.length > 48 ? '…' : ''}`,
      statement: `${c.statement} — [${c.grade}] ${c.explanation}${
        c.detailFlags.length ? ` | Detail checks: ${c.detailFlags.join(' ')}` : ''
      }`,
      status: c.grade === 'disputed' ? 'contested' : c.grade === 'supported (multiple roots)' ? 'supported' : 'active',
      createdAt: now,
      updatedAt: now,
    };
    onUpdateCase((prev) => ({
      ...prev,
      hypotheses: [hyp, ...(prev.hypotheses || [])],
      audit: [
        {
          at: now,
          s: `Saved Tea Room / WIT flag ("${c.grade}", ${c.matchedSources.length} saved match${
            c.matchedSources.length === 1 ? '' : 'es'
          }) — flag only, not a verdict.`,
        },
        ...prev.audit,
      ],
    }));
    logDecision('user', 'tea_room', `Saved Tea Room flag to Evidence for "${activeCase.title}" (${c.grade}).`);
    setCardNotice((prev) => ({
      ...prev,
      [c.id]: `Saved as a flag in "${activeCase.title}" Evidence.`,
    }));
  };

  const handleDeleteClaim = (id: string) => {
    setClaims((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-2">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-amber-500 text-white shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              Tea Room &amp; Claim Checker (with WIT)
            </h1>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Speak or paste a claim for playful &ldquo;pants on fire&rdquo; flags plus line-by-line WIT checks on dates, ages, places, roles, and numbers. Works offline with simple rules — every output is a <strong>flag</strong>, never a verdict.
            </p>
          </div>
        </div>
        {!activeCase && (
          <p className="text-[11px] text-amber-900 dark:text-amber-200 border-t border-amber-200 dark:border-amber-900/40 pt-2">
            No investigation is open right now. You can still check claims offline against your Library, and save notes to Library. Open or start a case to save flags straight into Evidence.
          </p>
        )}
      </div>

      {/* Input Console */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="tea-claim-input"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1"
            >
              Speak, paste, or type a statement to check
            </label>
            <textarea
              id="tea-claim-input"
              value={claimInput}
              onChange={(e) => setClaimInput(e.target.value)}
              placeholder="Example: The director (born March 1974) was 45 at the September 2020 meeting..."
              className="w-full min-h-[88px] p-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label
              htmlFor="wit-category-select"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1"
            >
              Detail focus (WIT)
            </label>
            <select
              id="wit-category-select"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as WitCategory)}
              className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white"
            >
              {WIT_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Picks which offline slip check to run alongside saved-source matching.
            </p>
          </div>
        </div>

        {micNotice && (
          <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{micNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={toggleSpeechRecording}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors min-h-[40px] ${
              isRecording
                ? 'bg-rose-600 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isRecording ? 'Listening… (Tap to stop)' : 'Speak Claim'}
          </button>
          <button
            type="button"
            disabled={analyzing || !claimInput.trim()}
            onClick={() => void evaluateClaim(claimInput, isRecording ? 'speech' : 'typed')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 flex items-center gap-1.5 min-h-[40px]"
          >
            {analyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {analyzing ? 'Checking offline…' : 'Check Claim (Offline Rules)'}
          </button>
        </div>
      </div>

      {/* Claims Feed */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-amber-500" />
            Checked Claims ({claims.length})
          </h2>
          {activeCase && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Checking against Library + {activeCase.docs.length} saved source
              {activeCase.docs.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {claims.length === 0 ? (
          <div className="p-6 rounded-xl bg-white dark:bg-[#1E222D] border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1.5">
            <Search className="w-5 h-5 text-slate-400 mx-auto" />
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              No claims checked yet
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Type, paste, or speak a statement above to run playful exaggeration flags and WIT detail checks offline.
            </p>
          </div>
        ) : (
          claims.map((c) => {
            const toneClass =
              c.flagTone === 'pants_on_fire'
                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800'
                : c.flagTone === 'spicy_exaggeration'
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800'
                : c.flagTone === 'multi_root_match'
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';

            return (
              <div
                key={c.id}
                className="p-4 rounded-xl bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${toneClass}`}>
                      {c.ratingLabel}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Grade flag: <strong>{c.grade}</strong> · {c.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 font-mono-tabular">
                      {c.sourceType.toUpperCase()} · {c.timestamp}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteClaim(c.id)}
                      aria-label="Remove checked claim"
                      className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <blockquote className="text-xs italic text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#131722] p-3 rounded-lg border-l-2 border-amber-500">
                  &ldquo;{c.statement}&rdquo;
                </blockquote>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>Flag note:</strong> {c.explanation}
                </p>

                {c.detailFlags.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      WIT line-by-line detail flags
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {c.detailFlags.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {c.aiCheckNote && (
                  <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 text-[11px] text-slate-800 dark:text-amber-100">
                    <strong>Optional AI check:</strong> {c.aiCheckNote}
                  </div>
                )}

                {c.matchedSources.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Matching Saved Sources ({c.matchedSources.length})
                    </div>
                    <div className="space-y-1.5">
                      {c.matchedSources.map((ms, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#131722] border border-slate-200 dark:border-slate-800 text-[11px] space-y-0.5"
                        >
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            [{ms.origin}] {ms.sourceName}
                          </div>
                          {ms.excerpt && (
                            <div className="text-slate-600 dark:text-slate-400">{ms.excerpt}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSaveClaimToLibrary(c)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#2962FF] hover:text-[#2962FF] min-h-[34px]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Save to Library
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddToEvidence(c)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 min-h-[34px]"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Save Flag to Evidence
                  </button>
                  <button
                    type="button"
                    disabled={aiBusyId === c.id}
                    onClick={() => void handleOptionalServerAiCheck(c)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400 disabled:opacity-50 min-h-[34px]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiBusyId === c.id ? 'Checking server…' : 'Optional AI Check (needs server)'}
                  </button>
                  {cardNotice[c.id] && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {cardNotice[c.id]}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

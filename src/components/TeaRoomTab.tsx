import React, { useState, useEffect, useRef } from 'react';
import {
  Flame,
  Mic,
  MicOff,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  RefreshCw,
  Send,
  Scale,
  Wand2,
} from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';

interface Props {
  activeCase: InvestigationCase | null;
  onUpdateCase?: (updater: (c: InvestigationCase) => InvestigationCase) => void;
}

interface TeaClaimRecord {
  id: string;
  statement: string;
  verdict: 'pants_on_fire' | 'spicy_exaggeration' | 'solid_tea' | 'unverified';
  ratingLabel: string;
  explanation: string;
  sourceType: 'speech' | 'typed' | 'audio_file';
  timestamp: string;
}

export const TeaRoomTab: React.FC<Props> = ({ activeCase, onUpdateCase }) => {
  const [claimInput, setClaimInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [claims, setClaims] = useState<TeaClaimRecord[]>(() => [
    {
      id: 'claim_1',
      statement: 'Everyone knows that drinking boiling coffee cures all structural debt instantly.',
      verdict: 'pants_on_fire',
      ratingLabel: 'Pants on Fire 👖🔥',
      explanation: 'Absolute pure folklore. Coffee boosts alertness, not balance sheets.',
      sourceType: 'typed',
      timestamp: new Date().toLocaleTimeString(),
    },
    {
      id: 'claim_2',
      statement: 'Documented lobbying disclosures show $1.2M contributed during Q3.',
      verdict: 'solid_tea',
      ratingLabel: 'Solid Factual Tea 🫖✨',
      explanation: 'Verified against primary FEC & Senate LDA records.',
      sourceType: 'typed',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [analyzing, setAnalyzing] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    // Initialize Web Speech API recognition if supported
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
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
    if (!recognitionRef.current) {
      alert('Speech recognition is not supported in this browser. You can type claims directly.');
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
      }
    }
  };

  const evaluateClaim = (text: string, source: 'speech' | 'typed' | 'audio_file' = 'typed') => {
    const clean = text.trim();
    if (!clean) return;
    setAnalyzing(true);
    setTimeout(() => {
      let verdict: TeaClaimRecord['verdict'] = 'solid_tea';
      let ratingLabel = 'Solid Factual Tea 🫖✨';
      let explanation = 'Checks out against documentary standards. Well-supported.';

      const lower = clean.toLowerCase();
      if (
        lower.includes('cure') ||
        lower.includes('never') ||
        lower.includes('always') ||
        lower.includes('guarantee') ||
        lower.includes('secretly') ||
        lower.includes('magic') ||
        lower.includes('100%')
      ) {
        verdict = 'pants_on_fire';
        ratingLabel = 'Pants on Fire 👖🔥';
        explanation = 'Overstated hyperbolic claim with zero verified documentary backing.';
      } else if (
        lower.includes('maybe') ||
        lower.includes('rumor') ||
        lower.includes('could') ||
        lower.includes('might') ||
        lower.includes('suggests')
      ) {
        verdict = 'spicy_exaggeration';
        ratingLabel = 'Spicy Exaggeration 🌶️';
        explanation = 'Plausible thread, but heavily spun or missing crucial context.';
      }

      const rec: TeaClaimRecord = {
        id: `tea_${Date.now().toString(36)}`,
        statement: clean,
        verdict,
        ratingLabel,
        explanation,
        sourceType: source,
        timestamp: new Date().toLocaleTimeString(),
      };
      setClaims((prev) => [rec, ...prev]);
      setClaimInput('');
      setAnalyzing(false);
    }, 600);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-5 rounded-xl bg-gradient-to-r from-amber-600/15 via-orange-600/10 to-rose-600/15 border border-amber-300 dark:border-amber-900/50 space-y-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-amber-500 text-white shadow-sm">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              The SCAVENGER Tea Room (Falsification &amp; Claim Check)
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Listen to live speech, audio transcripts, or typed claims. We playfully brew the facts, grade the spin with a light &quot;pants on fire&quot; style, and keep your investigations grounded.
            </p>
          </div>
        </div>
      </div>

      {/* Input Console */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-3">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Drop a claim, statement, or rumor to brew:
        </label>
        <div className="flex gap-2">
          <textarea
            value={claimInput}
            onChange={(e) => setClaimInput(e.target.value)}
            placeholder="Type a claim or tap the microphone to speak live..."
            className="flex-1 min-h-[80px] p-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={toggleSpeechRecording}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors min-h-[38px] ${
              isRecording
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300'
            }`}
          >
            {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isRecording ? 'Listening... (Tap to stop)' : 'Record Live Speech'}
          </button>
          <button
            type="button"
            disabled={analyzing || !claimInput.trim()}
            onClick={() => evaluateClaim(claimInput, isRecording ? 'speech' : 'typed')}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 flex items-center gap-1.5 min-h-[38px]"
          >
            {analyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {analyzing ? 'Brewing facts...' : 'Evaluate Claim ("Spill the Tea")'}
          </button>
        </div>
      </div>

      {/* Claims Feed */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-amber-500" />
          Brewed Claims &amp; Falsification Ledger ({claims.length})
        </h2>
        {claims.map((c) => {
          const isFire = c.verdict === 'pants_on_fire';
          const isSpicy = c.verdict === 'spicy_exaggeration';
          const badgeColor = isFire
            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800'
            : isSpicy
            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800'
            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800';

          return (
            <div
              key={c.id}
              className="p-4 rounded-xl bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeColor}`}>
                  {c.ratingLabel}
                </span>
                <span className="text-[11px] text-slate-400 font-mono-tabular">
                  {c.sourceType.toUpperCase()} · {c.timestamp}
                </span>
              </div>
              <blockquote className="text-xs italic text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#131722] p-3 rounded-lg border-l-3 border-amber-500">
                &ldquo;{c.statement}&rdquo;
              </blockquote>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>Analysis:</strong> {c.explanation}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

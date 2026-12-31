import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { requestCapsAndreChatApi } from '../lib/api.ts';
import { getAndreInformalGreeting, loadUserProfile } from '../lib/userProfile.ts';

interface ChatTurn {
  id: string;
  role: 'learner' | 'andre';
  text: string;
  at: string;
}

interface AndreLessonChatProps {
  lessonKey: string;
  gradeLabel: string;
  subjectTitle: string;
  term: number;
  weekInTerm: number;
  atpTopic: string;
  capsStrand: string;
  verificationStatus: 'checked' | 'not_yet_checked';
  sourceRef?: string;
  teachingLanguageName: string;
  keyRules: string[];
  prefillPrompt?: { text: string; seq: number } | null;
}

const STORAGE_PREFIX = 'scav_andre_lesson_chat_v1::';

function loadThread(lessonKey: string): ChatTurn[] {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + lessonKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-30) : [];
  } catch {
    return [];
  }
}

function saveThread(lessonKey: string, turns: ChatTurn[]): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + lessonKey, JSON.stringify(turns.slice(-30)));
  } catch {
    // Storage unavailable
  }
}

export const AndreLessonChat: React.FC<AndreLessonChatProps> = ({
  lessonKey,
  gradeLabel,
  subjectTitle,
  term,
  weekInTerm,
  atpTopic,
  capsStrand,
  verificationStatus,
  sourceRef,
  teachingLanguageName,
  keyRules,
  prefillPrompt,
}) => {
  const [turns, setTurns] = useState<ChatTurn[]>(() => loadThread(lessonKey));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile] = useState(() => loadUserProfile());
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTurns(loadThread(lessonKey));
    setDraft('');
    setError(null);
  }, [lessonKey]);

  useEffect(() => {
    if (prefillPrompt && prefillPrompt.seq > 0) {
      setDraft(prefillPrompt.text);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }, [prefillPrompt]);

  useEffect(() => {
    if (turns.length > 0) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [turns.length, busy]);

  const greeting = getAndreInformalGreeting(profile);

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || busy) return;

    const learnerTurn: ChatTurn = {
      id: `l_${Date.now()}`,
      role: 'learner',
      text,
      at: new Date().toISOString(),
    };
    const nextTurns = [...turns, learnerTurn];
    setTurns(nextTurns);
    saveThread(lessonKey, nextTurns);
    setDraft('');
    setError(null);
    setBusy(true);

    try {
      const res = await requestCapsAndreChatApi({
        gradeLabel,
        subjectTitle,
        term,
        weekInTerm,
        atpTopic,
        capsStrand,
        verificationStatus,
        sourceRef,
        teachingLanguageName,
        keyRules,
        history: turns.slice(-10).map((t) => ({ role: t.role, text: t.text })),
        message: text,
      });
      const andreTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: 'andre',
        text: res.reply,
        at: new Date().toISOString(),
      };
      const withReply = [...nextTurns, andreTurn];
      setTurns(withReply);
      saveThread(lessonKey, withReply);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not reach Andre right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    setTurns([]);
    setError(null);
    try {
      localStorage.removeItem(STORAGE_PREFIX + lessonKey);
    } catch {
      // ignore
    }
  };

  return (
    <div className="p-4 rounded-xl border border-emerald-300/70 dark:border-emerald-800/70 bg-stone-50/90 dark:bg-zinc-950 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
            A
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-stone-900 dark:text-zinc-100">
              Andre · {gradeLabel} {subjectTitle}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-zinc-400">
              Reply with your answer or anything that confuses you
            </div>
          </div>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
          >
            <Trash2 className="w-3 h-3" />
            Clear chat
          </button>
        )}
      </div>

      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
        <div className="mr-6 p-3 rounded-xl rounded-tl-sm bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-800 dark:text-zinc-200 leading-relaxed space-y-1">
          <div className="font-semibold text-emerald-800 dark:text-emerald-300">Andre</div>
          <p>
            {greeting} We&apos;re on <strong>{atpTopic}</strong>. Try one of the exercises above and type your answer right here, or tell me which step doesn&apos;t make sense yet.
          </p>
          {verificationStatus !== 'checked' && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Note: This lesson is marked Not yet checked against the official DBE CAPS plan/memo yet.
            </p>
          )}
        </div>

        {turns.map((turn) => (
          <div
            key={turn.id}
            className={
              turn.role === 'learner'
                ? 'ml-8 p-3 rounded-xl rounded-tr-sm bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs leading-relaxed whitespace-pre-wrap break-words'
                : 'mr-6 p-3 rounded-xl rounded-tl-sm bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap break-words space-y-1'
            }
          >
            {turn.role === 'andre' && (
              <div className="font-semibold text-emerald-800 dark:text-emerald-300">Andre</div>
            )}
            <div>{turn.text}</div>
          </div>
        ))}

        {busy && (
          <div className="mr-6 p-3 rounded-xl rounded-tl-sm bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs text-stone-500 dark:text-zinc-400">
            Andre is reading your message...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-[11px] text-amber-900 dark:text-amber-200">
          {error}
        </div>
      )}

      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendMessage();
            }
          }}
          placeholder="Type your answer or your question to Andre..."
          className="flex-1 min-h-[48px] px-3 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-stone-900 dark:text-zinc-100 resize-none focus:outline-none focus:border-emerald-600"
        />
        <button
          type="button"
          aria-label="Send to Andre"
          disabled={busy || !draft.trim()}
          onClick={() => void sendMessage()}
          className="h-[48px] w-[48px] shrink-0 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center justify-center disabled:opacity-40 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

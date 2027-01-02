const EVO_LEDGER_KEY = 'evo_ledger';
const EVO_LESSONS_KEY = 'evo_lessons';
const EVO_MARKS_KEY = 'evo_marks';
const EVO_CHECKPOINTS_KEY = 'evo_checkpoints';
const PACKS_KEY = 'scavenger_declarative_packs_v1';
const MAX_LEDGER = 200;
const MAX_CHECKPOINTS = 10;

export interface EvoLedgerRecord {
  id: string;
  created_at: string;
  trigger: {
    type: 'failure';
    source: string;
    summary: string;
    signature: string;
    evidence_ref: string | null;
  };
  observation: {
    what_happened: string;
    expected: string;
    confidence: number;
  };
  hypothesis: {
    cause: string;
    proposed_change: string;
    scope: string;
    risk: 'low' | 'medium';
  };
  memory_update: {
    should_remember: boolean;
    lesson: string | null;
  };
}

export interface EvoLesson {
  signature: string;
  lesson: string;
  at: string;
}

export interface EvoCheckpoint {
  id: string;
  label: string;
  at: string;
  packs: string | null;
}

export interface EvoMark {
  packId: string;
  previousId: string | null;
  at: number;
}

function readArr<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeArr<T>(key: string, value: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function signatureOf(msg: string): string {
  return String(msg || '').replace(/[0-9]+/g, '#').slice(0, 120);
}

let recording = false;

export function recordEvoError(source: string, message: string, where?: string): void {
  if (recording) return;
  recording = true;
  try {
    const ledger = readArr<EvoLedgerRecord>(EVO_LEDGER_KEY);
    const sig = signatureOf(message);
    const same = ledger.filter((r) => r.trigger.signature === sig).length;
    const confidence = Math.min(0.9, 0.3 + 0.2 * same);
    const now = new Date().toISOString();

    const rec: EvoLedgerRecord = {
      id: `upg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      created_at: now,
      trigger: {
        type: 'failure',
        source,
        summary: String(message).slice(0, 300),
        signature: sig,
        evidence_ref: where || null,
      },
      observation: {
        what_happened: String(message).slice(0, 300),
        expected: 'No error',
        confidence,
      },
      hypothesis: {
        cause: same >= 2 ? `Repeating fault (${same + 1} times)` : 'Single occurrence, cause unknown',
        proposed_change: 'Review error details or restore an earlier pack checkpoint.',
        scope: 'app',
        risk: same >= 2 ? 'medium' : 'low',
      },
      memory_update: {
        should_remember: same >= 2,
        lesson: same >= 2 ? `Error "${sig}" keeps recurring` : null,
      },
    };

    ledger.push(rec);
    writeArr(EVO_LEDGER_KEY, ledger.slice(-MAX_LEDGER));

    if (rec.memory_update.should_remember && rec.memory_update.lesson) {
      const lessons = readArr<EvoLesson>(EVO_LESSONS_KEY);
      if (!lessons.some((l) => l.signature === sig)) {
        lessons.push({ signature: sig, lesson: rec.memory_update.lesson, at: now });
        writeArr(EVO_LESSONS_KEY, lessons);
      }
    }
  } catch {
    // Ignore watcher errors
  } finally {
    recording = false;
  }
}

export function getEvoLedger(): EvoLedgerRecord[] {
  return readArr<EvoLedgerRecord>(EVO_LEDGER_KEY);
}

export function getEvoLessons(): EvoLesson[] {
  return readArr<EvoLesson>(EVO_LESSONS_KEY);
}

export function getEvoCheckpoints(): Array<{ id: string; label: string; at: string }> {
  return readArr<EvoCheckpoint>(EVO_CHECKPOINTS_KEY).map(({ id, label, at }) => ({
    id,
    label,
    at,
  }));
}

export function createCheckpoint(label = 'Manual checkpoint'): string {
  let packs: string | null = null;
  try {
    packs = localStorage.getItem(PACKS_KEY);
  } catch {
    packs = null;
  }
  const checkpoints = readArr<EvoCheckpoint>(EVO_CHECKPOINTS_KEY);
  const id = `ckpt_${Date.now().toString(36)}`;
  checkpoints.push({
    id,
    label,
    at: new Date().toISOString(),
    packs,
  });
  writeArr(EVO_CHECKPOINTS_KEY, checkpoints.slice(-MAX_CHECKPOINTS));
  return id;
}

export function rollbackToCheckpoint(id?: string): {
  ok: boolean;
  message: string;
} {
  const checkpoints = readArr<EvoCheckpoint>(EVO_CHECKPOINTS_KEY);
  const target = id ? checkpoints.find((c) => c.id === id) : checkpoints[checkpoints.length - 1];
  if (!target) {
    return { ok: false, message: 'No checkpoint available to restore.' };
  }
  try {
    if (target.packs === null) {
      localStorage.removeItem(PACKS_KEY);
    } else {
      localStorage.setItem(PACKS_KEY, target.packs);
    }
    const lessons = readArr<EvoLesson>(EVO_LESSONS_KEY);
    lessons.push({
      signature: `rollback:${target.id}`,
      lesson: `Rolled back packs to ${target.label || target.id}`,
      at: new Date().toISOString(),
    });
    writeArr(EVO_LESSONS_KEY, lessons);
    window.dispatchEvent(new Event('scavenger-packs-updated'));
    return {
      ok: true,
      message: `Restored checkpoint "${target.label || target.id}".`,
    };
  } catch {
    return { ok: false, message: 'Could not restore checkpoint due to storage error.' };
  }
}

export function clearEvoLedger(): void {
  writeArr(EVO_LEDGER_KEY, []);
  writeArr(EVO_LESSONS_KEY, []);
}

export function exportEvoLedgerJson(): void {
  const payload = {
    ledger: readArr<EvoLedgerRecord>(EVO_LEDGER_KEY),
    lessons: readArr<EvoLesson>(EVO_LESSONS_KEY),
    marks: readArr<EvoMark>(EVO_MARKS_KEY),
    checkpoints: getEvoCheckpoints(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'evo-ledger.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function evaluateLatestMark(): {
  status: 'no_mark' | 'too_early' | 'ok' | 'rollback_recommended';
  packId?: string;
  errorsBefore?: number;
  errorsAfter?: number;
} {
  const marks = readArr<EvoMark>(EVO_MARKS_KEY);
  if (!marks.length) return { status: 'no_mark' };
  const last = marks[marks.length - 1];
  const now = Date.now();
  const windowMs = Math.min(now - last.at, 24 * 3600 * 1000);
  if (windowMs < 60 * 1000) return { status: 'too_early', packId: last.packId };

  const ledger = readArr<EvoLedgerRecord>(EVO_LEDGER_KEY);
  const countInRange = (from: number, to: number) =>
    ledger.filter((r) => {
      const t = Date.parse(r.created_at);
      return t >= from && t < to;
    }).length;

  const before = countInRange(last.at - windowMs, last.at);
  const after = countInRange(last.at, last.at + windowMs);
  return {
    status: after > before ? 'rollback_recommended' : 'ok',
    packId: last.packId,
    errorsBefore: before,
    errorsAfter: after,
  };
}

export function markPack(packId: string, previousId: string | null = null): string {
  createCheckpoint(`before ${packId}`);
  const marks = readArr<EvoMark>(EVO_MARKS_KEY);
  marks.push({ packId, previousId: previousId || null, at: Date.now() });
  writeArr(EVO_MARKS_KEY, marks);
  return 'marked';
}

export function autoRollbackIfWorse() {
  const evaluation = evaluateLatestMark();
  if (evaluation.status === 'rollback_recommended') {
    const rollback = rollbackToCheckpoint();
    return { ...evaluation, rollback };
  }
  return evaluation;
}

export interface EvoGlobalApi {
  ledger: typeof getEvoLedger;
  lessons: typeof getEvoLessons;
  mark: typeof markPack;
  evaluate: typeof evaluateLatestMark;
  checkpoint: typeof createCheckpoint;
  checkpoints: typeof getEvoCheckpoints;
  rollback: typeof rollbackToCheckpoint;
  autoRollbackIfWorse: typeof autoRollbackIfWorse;
  exportJSON: typeof exportEvoLedgerJson;
}

let watcherInstalled = false;

export function installEvoWatcher(): () => void {
  if (watcherInstalled || typeof window === 'undefined') {
    return () => {};
  }
  watcherInstalled = true;

  const onError = (e: ErrorEvent) => {
    recordEvoError('window.error', e.message || 'Unknown error', `${e.filename || ''}:${e.lineno || ''}`);
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    const reason = e.reason as { message?: string } | string | undefined;
    const msg = typeof reason === 'string' ? reason : reason?.message || String(reason || 'Promise rejection');
    recordEvoError('promise', msg, 'promise');
  };

  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    try {
      const joined = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
      recordEvoError('console.error', joined, 'console');
    } catch {
      // Ignore watcher failures
    }
    return originalConsoleError.apply(console, args);
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  (window as Window & { EVO?: EvoGlobalApi }).EVO = {
    ledger: getEvoLedger,
    lessons: getEvoLessons,
    mark: markPack,
    evaluate: evaluateLatestMark,
    checkpoint: createCheckpoint,
    checkpoints: getEvoCheckpoints,
    rollback: rollbackToCheckpoint,
    autoRollbackIfWorse,
    exportJSON: exportEvoLedgerJson,
  };

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    console.error = originalConsoleError;
    watcherInstalled = false;
  };
}


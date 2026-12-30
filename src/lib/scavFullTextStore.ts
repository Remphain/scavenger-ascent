// Local IndexedDB Full-Text Store for SCAV Memory Vault
// Stores complete extracted text for large PDFs and documents (no 40-page or 80,000-character cap)
// without overflowing the ~5 MB browser localStorage quota.
// Falls back cleanly to an in-memory Map in non-browser environments.

const DB_NAME = 'scav_full_text_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'records_full_text';

export interface StoredFullTextEntry {
  key: string;
  text: string;
  charCount: number;
  pageCount?: number;
  savedAt: string;
}

const memoryFallback = new Map<string, StoredFullTextEntry>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openFullTextDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function saveFullText(
  key: string,
  text: string,
  pageCount?: number
): Promise<boolean> {
  if (!key) return false;
  const entry: StoredFullTextEntry = {
    key,
    text,
    charCount: text.length,
    pageCount,
    savedAt: new Date().toISOString(),
  };
  memoryFallback.set(key, entry);

  const db = await openFullTextDb();
  if (!db) return false;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveManyFullTexts(
  entries: Array<{ key: string; text: string; pageCount?: number }>
): Promise<number> {
  const valid = entries.filter((e) => e.key && e.text.length > 0);
  if (valid.length === 0) return 0;

  const now = new Date().toISOString();
  for (const e of valid) {
    memoryFallback.set(e.key, {
      key: e.key,
      text: e.text,
      charCount: e.text.length,
      pageCount: e.pageCount,
      savedAt: now,
    });
  }

  const db = await openFullTextDb();
  if (!db) return valid.length;

  return new Promise<number>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const e of valid) {
        store.put({
          key: e.key,
          text: e.text,
          charCount: e.text.length,
          pageCount: e.pageCount,
          savedAt: now,
        });
      }
      tx.oncomplete = () => resolve(valid.length);
      tx.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function loadFullText(key: string): Promise<StoredFullTextEntry | null> {
  if (!key) return null;
  const cached = memoryFallback.get(key);
  if (cached) return cached;

  const db = await openFullTextDb();
  if (!db) return null;

  return new Promise<StoredFullTextEntry | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const res = (req.result as StoredFullTextEntry | undefined) || null;
        if (res) memoryFallback.set(key, res);
        resolve(res);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getFullTextStats(): Promise<{ count: number; totalChars: number }> {
  const db = await openFullTextDb();
  if (!db) {
    let totalChars = 0;
    for (const v of memoryFallback.values()) totalChars += v.charCount;
    return { count: memoryFallback.size, totalChars };
  }

  return new Promise<{ count: number; totalChars: number }>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredFullTextEntry[]) || [];
        let totalChars = 0;
        for (const r of rows) totalChars += r.charCount || r.text?.length || 0;
        resolve({ count: rows.length, totalChars });
      };
      req.onerror = () => resolve({ count: 0, totalChars: 0 });
    } catch {
      resolve({ count: 0, totalChars: 0 });
    }
  });
}

export const OFFLOAD_THRESHOLD_CHARS = 12_000;

/**
 * Offloads oversized SourceDoc.text payloads into IndexedDB and returns a lightweight
 * copy safe to persist in the ~5 MB browser localStorage quota without losing searchable previews.
 */
export function compactCasesForLocalStorage<
  TCase extends {
    docs: Array<{
      id: string;
      text: string;
      pageCount?: number;
      fullTextStoredId?: string;
      fullTextCharCount?: number;
    }>;
  },
>(cases: TCase[]): { compactedCases: TCase[]; offloadedCount: number } {
  const pendingWrites: Array<{ key: string; text: string; pageCount?: number }> = [];
  let offloadedCount = 0;

  const compactedCases = cases.map((c) => {
    let changed = false;
    const nextDocs = c.docs.map((d) => {
      if (d.text && d.text.length > OFFLOAD_THRESHOLD_CHARS) {
        const key = d.fullTextStoredId || `doc_${d.id}`;
        pendingWrites.push({ key, text: d.text, pageCount: d.pageCount });
        changed = true;
        offloadedCount += 1;
        return {
          ...d,
          text: d.text.slice(0, OFFLOAD_THRESHOLD_CHARS),
          fullTextStoredId: key,
          fullTextCharCount: Math.max(d.fullTextCharCount || 0, d.text.length),
        };
      }
      return d;
    });
    return changed ? { ...c, docs: nextDocs } : c;
  });

  if (pendingWrites.length > 0) {
    void saveManyFullTexts(pendingWrites).catch(() => {});
  }

  return { compactedCases, offloadedCount };
}

/**
 * Hydrates any SourceDocs whose full text was offloaded to IndexedDB back into working state.
 */
export async function rehydrateCasesFromIndexedDB<
  TCase extends {
    docs: Array<{
      id: string;
      text: string;
      pageCount?: number;
      fullTextStoredId?: string;
      fullTextCharCount?: number;
    }>;
  },
>(cases: TCase[]): Promise<{ cases: TCase[]; hydratedCount: number }> {
  let hydratedCount = 0;
  const out: TCase[] = [];

  for (const c of cases) {
    let changed = false;
    const nextDocs = await Promise.all(
      c.docs.map(async (d) => {
        if (!d.fullTextStoredId) return d;
        const stored = await loadFullText(d.fullTextStoredId);
        if (stored && stored.text && stored.text.length > (d.text?.length || 0)) {
          changed = true;
          hydratedCount += 1;
          return {
            ...d,
            text: stored.text,
            pageCount: d.pageCount ?? stored.pageCount,
            fullTextCharCount: stored.charCount,
          };
        }
        return d;
      })
    );
    out.push(changed ? { ...c, docs: nextDocs } : c);
  }

  return { cases: out, hydratedCount };
}


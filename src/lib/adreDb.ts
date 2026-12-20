import type {
  AdreLearningHistoryEntry,
  AdreNarrativeProfile,
  AdreStudioDocument,
} from '../types/adre.ts';

const DB_NAME = 'scav_adre_studio_db';
const DB_VERSION = 1;
const STORE_KEY = 'studio_snapshot_v2';
const LEGACY_LS_KEY = 'adre_studio_v1_data';
const FALLBACK_LS_KEY = 'scav_adre_studio_fallback_v2';

export interface AdreStudioSnapshot {
  version: 2;
  documents: AdreStudioDocument[];
  profilesByDocId: Record<string, AdreNarrativeProfile>;
  activeDocId: string | 'all_cross_source' | null;
  history: AdreLearningHistoryEntry[];
  updatedAt: string;
}

export function createEmptyStudioSnapshot(): AdreStudioSnapshot {
  return {
    version: 2,
    documents: [],
    profilesByDocId: {},
    activeDocId: null,
    history: [],
    updatedAt: new Date().toISOString(),
  };
}

function openAdreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('workspace')) {
        db.createObjectStore('workspace');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function tryMigrateLegacyV1(): Partial<AdreStudioSnapshot> | null {
  try {
    const raw = localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const docs: AdreStudioDocument[] = Array.isArray(parsed.documents)
      ? parsed.documents.map((d: any) => ({
          id: String(d.id || `doc_${Date.now()}`),
          name: String(d.name || 'Migrated Document'),
          format: String(d.format || 'TXT'),
          sizeBytes: Number(d.sizeBytes || 0),
          ingestedAt: String(d.ingestedAt || new Date().toISOString()),
          status: d.status === 'ready' ? 'ready' : 'waiting',
          progressLabel: 'Migrated from v0.1.0 localStorage',
          pageCount: Number(d.pageCount || 1),
          charCount: Number(d.charCount || String(d.extractedText || '').length),
          extractedText: String(d.extractedText || ''),
          safetyStatus: d.safetyStatus === 'safety_ok' ? 'safety_ok' : 'unscanned',
          hasInMemorySource: false,
        }))
      : [];
    return {
      documents: docs,
      profilesByDocId: parsed.profilesByDocId || {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    // Skip silently if corrupt (Handover Section 15.5 item 8)
    return null;
  }
}

export async function loadAdreStudioSnapshot(): Promise<{
  snapshot: AdreStudioSnapshot;
  storageBackend: 'indexeddb' | 'localstorage';
  migratedLegacy: boolean;
}> {
  const base = createEmptyStudioSnapshot();
  try {
    const db = await openAdreDb();
    const record = await new Promise<AdreStudioSnapshot | undefined>((resolve, reject) => {
      const tx = db.transaction('workspace', 'readonly');
      const store = tx.objectStore('workspace');
      const req = store.get(STORE_KEY);
      req.onsuccess = () => resolve(req.result as AdreStudioSnapshot | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (record && typeof record === 'object' && Array.isArray(record.documents)) {
      const cleanedDocs = record.documents.map((d) => ({
        ...d,
        // After reload, live File objects are no longer in memory
        hasInMemorySource: false,
      }));
      return {
        snapshot: {
          ...base,
          ...record,
          documents: cleanedDocs,
        },
        storageBackend: 'indexeddb',
        migratedLegacy: false,
      };
    }

    // First load — check legacy localStorage v1 migration
    const migrated = tryMigrateLegacyV1();
    if (migrated && (migrated.documents?.length || 0) > 0) {
      const snap: AdreStudioSnapshot = {
        ...base,
        ...migrated,
        documents: migrated.documents || [],
        profilesByDocId: migrated.profilesByDocId || {},
        history: [
          {
            id: `hist_mig_${Date.now()}`,
            at: new Date().toISOString(),
            level: 'info',
            action: 'ingest',
            detail: `Migrated ${migrated.documents?.length || 0} v0.1.0 localStorage document(s) into IndexedDB.`,
          },
          ...(migrated.history || []),
        ],
      };
      await saveAdreStudioSnapshot(snap);
      return { snapshot: snap, storageBackend: 'indexeddb', migratedLegacy: true };
    }

    return { snapshot: base, storageBackend: 'indexeddb', migratedLegacy: false };
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AdreStudioSnapshot;
        return {
          snapshot: {
            ...base,
            ...parsed,
            documents: (parsed.documents || []).map((d) => ({ ...d, hasInMemorySource: false })),
          },
          storageBackend: 'localstorage',
          migratedLegacy: false,
        };
      }
    } catch {
      // ignore
    }
    return { snapshot: base, storageBackend: 'localstorage', migratedLegacy: false };
  }
}

export async function saveAdreStudioSnapshot(snapshot: AdreStudioSnapshot): Promise<void> {
  const payload: AdreStudioSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
    // Persist without transient File handle flag set to true
    documents: snapshot.documents.map((d) => ({
      ...d,
      hasInMemorySource: false,
    })),
  };

  try {
    const db = await openAdreDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('workspace', 'readwrite');
      const store = tx.objectStore('workspace');
      const req = store.put(payload, STORE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(payload));
    } catch {
      // Storage full
    }
  }
}

export async function clearAdreStudioDb(): Promise<void> {
  const empty = createEmptyStudioSnapshot();
  await saveAdreStudioSnapshot(empty);
}

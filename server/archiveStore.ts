import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { InvestigationCase, InvestigationStatus } from '../src/types/investigation.ts';
import {
  isArchivedStatus,
  normalizeInvestigationCase,
} from '../src/lib/caseLifecycle.ts';

export interface WorkspacePointerState {
  schemaVersion: number;
  activeCaseId: string | null;
  updatedAt: string;
}

export interface VerifiedSaveResult {
  ok: true;
  verified: true;
  caseData: InvestigationCase;
  integrityHash: string;
  version: number;
  backupFile: string | null;
  savedAt: string;
}

export interface BackupRecordInfo {
  filename: string;
  version: number;
  savedAt: string;
  sizeBytes: number;
  integrityHash?: string;
}

export interface ArchiveStoreOptions {
  dataRoot?: string;
  simulateWriteFailure?: boolean;
}

function sanitizeIdentifier(raw: string, label = 'identifier'): string {
  const clean = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean || clean.length > 120) {
    throw new Error(`Invalid ${label}.`);
  }
  return clean;
}

function resolveInside(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, ...segments);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal rejected by storage confinement policy.');
  }
  return target;
}

export function computeCanonicalCaseHash(c: InvestigationCase): string {
  const { integrityHash: _omit, ...rest } = c;
  void _omit;
  const serialized = JSON.stringify(rest);
  return crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
}

export function validateInvestigationPayload(raw: unknown): InvestigationCase {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Investigation payload must be a structured object.');
  }
  const obj = raw as Partial<InvestigationCase>;
  if (!obj.id || typeof obj.id !== 'string') {
    throw new Error('Investigation id is required.');
  }
  sanitizeIdentifier(obj.id, 'case identifier');
  if (typeof obj.title !== 'string') {
    throw new Error('Investigation title must be a string.');
  }
  return normalizeInvestigationCase(obj as Partial<InvestigationCase> & { id: string });
}

export class ArchiveStore {
  private readonly dataRoot: string;
  private readonly casesDir: string;
  private readonly backupsDir: string;
  private readonly deletedDir: string;
  private readonly workspaceFile: string;
  private simulateWriteFailure: boolean;

  constructor(options: ArchiveStoreOptions = {}) {
    this.dataRoot = path.resolve(options.dataRoot || path.resolve(process.cwd(), 'data'));
    this.casesDir = resolveInside(this.dataRoot, 'cases');
    this.backupsDir = resolveInside(this.dataRoot, 'archive_backups');
    this.deletedDir = resolveInside(this.backupsDir, '_deleted');
    this.workspaceFile = resolveInside(this.dataRoot, 'workspace_state.json');
    this.simulateWriteFailure = Boolean(options.simulateWriteFailure);
  }

  public setSimulateWriteFailure(enabled: boolean): void {
    this.simulateWriteFailure = enabled;
  }

  public async ensureDirs(): Promise<void> {
    await fs.mkdir(this.casesDir, { recursive: true });
    await fs.mkdir(this.backupsDir, { recursive: true });
    await fs.mkdir(this.deletedDir, { recursive: true });
  }

  private caseFilePath(caseId: string): string {
    const cleanId = sanitizeIdentifier(caseId, 'case identifier');
    return resolveInside(this.casesDir, `${cleanId}.json`);
  }

  private caseBackupDir(caseId: string): string {
    const cleanId = sanitizeIdentifier(caseId, 'case identifier');
    return resolveInside(this.backupsDir, cleanId);
  }

  public async readWorkspacePointer(): Promise<WorkspacePointerState> {
    await this.ensureDirs();
    try {
      const raw = await fs.readFile(this.workspaceFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorkspacePointerState>;
      return {
        schemaVersion: 1,
        activeCaseId:
          typeof parsed.activeCaseId === 'string' && parsed.activeCaseId.trim()
            ? sanitizeIdentifier(parsed.activeCaseId, 'active case id')
            : null,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {
      return {
        schemaVersion: 1,
        activeCaseId: null,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  public async writeWorkspacePointer(activeCaseId: string | null): Promise<WorkspacePointerState> {
    await this.ensureDirs();
    const state: WorkspacePointerState = {
      schemaVersion: 1,
      activeCaseId: activeCaseId ? sanitizeIdentifier(activeCaseId, 'active case id') : null,
      updatedAt: new Date().toISOString(),
    };
    const tmp = `${this.workspaceFile}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
    await fs.rename(tmp, this.workspaceFile);

    // Read-back verification
    const readBack = JSON.parse(await fs.readFile(this.workspaceFile, 'utf8')) as WorkspacePointerState;
    if (readBack.activeCaseId !== state.activeCaseId) {
      throw new Error('Workspace state verification mismatch after write.');
    }
    return readBack;
  }

  /**
   * Saves a case atomically, optionally creates a versioned backup snapshot,
   * and verifies integrity via read-back + SHA-256 verification before returning.
   */
  public async verifiedSaveCase(
    input: unknown,
    opts: {
      createBackup?: boolean;
      targetStatus?: InvestigationStatus;
      action?: 'saved' | 'paused' | 'archived' | 'completed' | 'reopened' | 'created' | 'migrated' | 'recovered';
      summary?: string;
    } = {}
  ): Promise<VerifiedSaveResult> {
    await this.ensureDirs();

    if (this.simulateWriteFailure) {
      throw new Error('Simulated persistent storage failure: save verification aborted.');
    }

    let normalized = validateInvestigationPayload(input);
    const now = new Date().toISOString();

    if (opts.targetStatus || opts.action) {
      const nextStatus: InvestigationStatus = opts.targetStatus || normalized.status || 'ACTIVE';
      const nextVersion = (normalized.version || 1) + 1;
      const summary =
        opts.summary ||
        `Investigation marked ${nextStatus} (v${nextVersion})`;
      normalized = {
        ...normalized,
        status: nextStatus,
        updatedAt: now,
        archivedAt:
          nextStatus === 'ARCHIVED'
            ? now
            : nextStatus === 'REOPENED' || nextStatus === 'ACTIVE'
            ? null
            : normalized.archivedAt ?? null,
        completedAt:
          nextStatus === 'COMPLETED'
            ? now
            : nextStatus === 'REOPENED'
            ? null
            : normalized.completedAt ?? null,
        reopenedAt: nextStatus === 'REOPENED' ? now : normalized.reopenedAt ?? null,
        version: nextVersion,
        versionHistory: [
          {
            version: nextVersion,
            at: now,
            action: opts.action || 'saved',
            status: nextStatus,
            summary,
          },
          ...(normalized.versionHistory || []),
        ].slice(0, 100),
        audit: [{ at: now, s: summary }, ...(normalized.audit || [])].slice(0, 500),
      };
    } else {
      normalized = {
        ...normalized,
        updatedAt: normalized.updatedAt || now,
      };
    }

    const integrityHash = computeCanonicalCaseHash(normalized);
    if (normalized.versionHistory && normalized.versionHistory.length > 0) {
      normalized.versionHistory[0] = {
        ...normalized.versionHistory[0],
        integrityHash,
      };
    }
    const finalPayload: InvestigationCase = {
      ...normalized,
      integrityHash,
    };
    const finalHash = computeCanonicalCaseHash(finalPayload);
    const serialized = JSON.stringify({ ...finalPayload, integrityHash: finalHash }, null, 2);

    const filePath = this.caseFilePath(finalPayload.id);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

    await fs.writeFile(tmpPath, serialized, 'utf8');
    await fs.rename(tmpPath, filePath);

    // Mandatory read-back verification before confirming save
    const rawReadBack = await fs.readFile(filePath, 'utf8');
    const parsedBack = JSON.parse(rawReadBack) as InvestigationCase;
    const verifiedHash = computeCanonicalCaseHash(parsedBack);

    if (
      parsedBack.id !== finalPayload.id ||
      parsedBack.version !== finalPayload.version ||
      verifiedHash !== parsedBack.integrityHash ||
      verifiedHash !== finalHash
    ) {
      throw new Error('Persistent storage read-back integrity verification failed.');
    }

    let backupFile: string | null = null;
    if (opts.createBackup || isArchivedStatus(parsedBack.status)) {
      const bDir = this.caseBackupDir(parsedBack.id);
      await fs.mkdir(bDir, { recursive: true });
      const safeStamp = now.replace(/[:.]/g, '-');
      const bName = `v${parsedBack.version || 1}_${safeStamp}.json`;
      const bPath = resolveInside(bDir, bName);
      await fs.writeFile(bPath, rawReadBack, 'utf8');
      backupFile = bName;

      // Retain most recent 25 backups per case
      const existingBackups = (await fs.readdir(bDir)).filter((f) => f.endsWith('.json')).sort();
      if (existingBackups.length > 25) {
        const toPrune = existingBackups.slice(0, existingBackups.length - 25);
        for (const old of toPrune) {
          await fs.unlink(resolveInside(bDir, old)).catch(() => {});
        }
      }
    }

    return {
      ok: true,
      verified: true,
      caseData: parsedBack,
      integrityHash: verifiedHash,
      version: parsedBack.version || 1,
      backupFile,
      savedAt: now,
    };
  }

  public async loadCase(caseId: string): Promise<InvestigationCase | null> {
    try {
      const filePath = this.caseFilePath(caseId);
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<InvestigationCase> & { id: string };
      if (!parsed || !parsed.id) return null;
      return normalizeInvestigationCase(parsed);
    } catch {
      return null;
    }
  }

  /**
   * Lists all cases on disk, automatically migrating legacy unversioned case files
   * non-destructively (preserving every field and recording a migration snapshot).
   */
  public async listAndMigrateCases(): Promise<InvestigationCase[]> {
    await this.ensureDirs();
    const entries = await fs.readdir(this.casesDir);
    const cases: InvestigationCase[] = [];

    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      const fullPath = resolveInside(this.casesDir, entry);
      try {
        const raw = await fs.readFile(fullPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<InvestigationCase> & { id?: string };
        if (!parsed || !parsed.id) continue;

        const needsMigration =
          !parsed.status ||
          typeof parsed.version !== 'number' ||
          !parsed.integrityHash ||
          !Array.isArray(parsed.versionHistory);

        if (needsMigration) {
          const migrated = normalizeInvestigationCase(
            parsed as Partial<InvestigationCase> & { id: string }
          );
          try {
            const saved = await this.verifiedSaveCase(migrated, {
              createBackup: true,
            });
            cases.push(saved.caseData);
          } catch {
            cases.push(migrated);
          }
        } else {
          cases.push(normalizeInvestigationCase(parsed as Partial<InvestigationCase> & { id: string }));
        }
      } catch {
        // Attempt fallback recovery from latest valid backup if primary file was corrupted
        const baseId = entry.replace(/\.json$/, '');
        try {
          const recovered = await this.recoverLatestBackup(baseId);
          if (recovered) cases.push(recovered);
        } catch {
          // Ignore unrecoverable entry
        }
      }
    }

    return cases.sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
  }

  public async listBackups(caseId: string): Promise<BackupRecordInfo[]> {
    const bDir = this.caseBackupDir(caseId);
    try {
      const files = (await fs.readdir(bDir)).filter((f) => f.endsWith('.json')).sort().reverse();
      const out: BackupRecordInfo[] = [];
      for (const f of files) {
        const p = resolveInside(bDir, f);
        try {
          const stat = await fs.stat(p);
          const parsed = JSON.parse(await fs.readFile(p, 'utf8')) as InvestigationCase;
          out.push({
            filename: f,
            version: parsed.version || 1,
            savedAt: parsed.updatedAt || stat.mtime.toISOString(),
            sizeBytes: stat.size,
            integrityHash: parsed.integrityHash,
          });
        } catch {
          // Skip corrupt backup
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  public async recoverLatestBackup(
    caseId: string,
    specificFilename?: string
  ): Promise<InvestigationCase | null> {
    const bDir = this.caseBackupDir(caseId);
    const files = specificFilename
      ? [sanitizeIdentifier(specificFilename.replace(/\.json$/, ''), 'backup') + '.json']
      : (await fs.readdir(bDir).catch(() => [])).filter((f) => f.endsWith('.json')).sort().reverse();

    for (const f of files) {
      const p = resolveInside(bDir, f);
      try {
        const raw = await fs.readFile(p, 'utf8');
        const parsed = JSON.parse(raw) as InvestigationCase;
        if (!parsed || !parsed.id) continue;
        const normalized = normalizeInvestigationCase(parsed);
        const saved = await this.verifiedSaveCase(normalized, {
          createBackup: false,
          targetStatus: normalized.status || 'ARCHIVED',
          action: 'recovered',
          summary: `Recovered investigation "${normalized.title}" from backup ${f}.`,
        });
        return saved.caseData;
      } catch {
        // Try earlier backup
      }
    }
    return null;
  }

  public async permanentlyDeleteCase(caseId: string, confirmToken: string): Promise<void> {
    if (confirmToken !== 'DELETE_PERMANENT') {
      throw new Error('Explicit confirmation token DELETE_PERMANENT is required for permanent deletion.');
    }
    await this.ensureDirs();
    const filePath = this.caseFilePath(caseId);
    // Archive a last-resort recovery copy under _deleted before unlinking primary record
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const snapName = `${sanitizeIdentifier(caseId, 'case identifier')}_${Date.now()}.json`;
      await fs.writeFile(resolveInside(this.deletedDir, snapName), raw, 'utf8');
      await fs.unlink(filePath);
    } catch {
      // Ignore if already absent
    }
    const ptr = await this.readWorkspacePointer();
    if (ptr.activeCaseId === caseId) {
      await this.writeWorkspacePointer(null);
    }
  }
}

export const defaultArchiveStore = new ArchiveStore();

import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ArchiveStore } from '../server/archiveStore.ts';
import {
  analyzeResumptionState,
  createIsolatedCleanCase,
  normalizeInvestigationCase,
} from '../src/lib/caseLifecycle.ts';
import type { InvestigationCase, InvestigationStatus } from '../src/types/investigation.ts';

async function runTests() {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'scavenger-archive-test-'));
  let store = new ArchiveStore({ dataRoot: tempRoot });

  // Mount an isolated Express server mirroring server.ts archive routes
  const buildHttpApp = (activeStore: ArchiveStore) => {
    const app = express();
    app.use(express.json({ limit: '4mb' }));

    app.get('/api/workspace/state', async (_req, res) => {
      try {
        const [pointer, cases] = await Promise.all([
          activeStore.readWorkspacePointer(),
          activeStore.listAndMigrateCases(),
        ]);
        res.json({ activeCaseId: pointer.activeCaseId, updatedAt: pointer.updatedAt, cases });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || 'error' });
      }
    });

    app.post('/api/workspace/active', async (req, res) => {
      try {
        const activeCaseId =
          req.body?.activeCaseId === null || req.body?.activeCaseId === ''
            ? null
            : String(req.body?.activeCaseId || '').trim();
        const pointer = await activeStore.writeWorkspacePointer(activeCaseId);
        res.json({ ok: true, ...pointer });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'error' });
      }
    });

    app.post('/api/vault/cases/verified', async (req, res) => {
      try {
        const payload = req.body?.caseData as InvestigationCase;
        const saved = await activeStore.verifiedSaveCase(payload, {
          createBackup: Boolean(req.body?.createBackup),
          targetStatus: req.body?.targetStatus as InvestigationStatus | undefined,
          action: req.body?.action,
          summary: req.body?.summary ? String(req.body.summary) : undefined,
        });
        let pointer = await activeStore.readWorkspacePointer();
        if (req.body?.clearActiveWorkspace === true) {
          pointer = await activeStore.writeWorkspacePointer(null);
        } else if (typeof req.body?.setActiveCaseId === 'string') {
          pointer = await activeStore.writeWorkspacePointer(req.body.setActiveCaseId);
        }
        res.json({ ...saved, activeCaseId: pointer.activeCaseId });
      } catch (err: any) {
        res.status(500).json({ ok: false, verified: false, error: err?.message || 'save failed' });
      }
    });

    app.get('/api/vault/cases/:id/backups', async (req, res) => {
      const backups = await activeStore.listBackups(req.params.id);
      res.json({ backups });
    });

    app.post('/api/vault/cases/:id/recover', async (req, res) => {
      const recovered = await activeStore.recoverLatestBackup(
        req.params.id,
        req.body?.filename ? String(req.body.filename) : undefined
      );
      if (!recovered) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.json({ ok: true, caseData: recovered });
    });

    app.delete('/api/vault/cases/:id', async (req, res) => {
      try {
        const confirmToken = String(req.query?.confirm || req.body?.confirm || '');
        await activeStore.permanentlyDeleteCase(req.params.id, confirmToken);
        res.json({ ok: true });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'delete rejected' });
      }
    });

    return app;
  };

  let server: http.Server | null = null;

  try {
    // Copy existing real production case into tempRoot/cases to verify non-destructive migration
    const realCasePath = path.resolve(process.cwd(), 'data', 'cases', 'case_mxo7vgs3y8hay.json');
    let realCaseOriginalCount = 0;
    try {
      const rawReal = await fs.readFile(realCasePath, 'utf8');
      const parsedReal = JSON.parse(rawReal);
      realCaseOriginalCount = Array.isArray(parsedReal.docs) ? parsedReal.docs.length : 0;
      await store.ensureDirs();
      await fs.writeFile(
        path.join(tempRoot, 'cases', 'case_mxo7vgs3y8hay.json'),
        rawReal,
        'utf8'
      );
    } catch {
      // Optional if not present
    }

    server = http.createServer(buildHttpApp(store));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const jsonReq = async (urlPath: string, method = 'GET', body?: unknown) => {
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      return { status: res.status, data };
    };

    // Test 13 (pre-check): Non-destructive migration of existing real case
    const initialWorkspace = await jsonReq('/api/workspace/state');
    assert.equal(initialWorkspace.status, 200);
    const migratedReal = initialWorkspace.data.cases.find(
      (c: InvestigationCase) => c.id === 'case_mxo7vgs3y8hay'
    );
    if (realCaseOriginalCount > 0) {
      assert.ok(migratedReal, 'Existing case_mxo7vgs3y8hay must be preserved during migration');
      assert.equal(migratedReal.docs.length, realCaseOriginalCount, 'All source docs preserved');
      assert.ok(migratedReal.integrityHash, 'Migrated case gets SHA-256 integrityHash');
      assert.equal(migratedReal.status, 'ACTIVE');
      console.log(`PASS [T13] Existing real case migrated non-destructively (${migratedReal.docs.length} docs preserved)`);
    }

    // Create Investigation A with rich state (sources, entities, edges, squeeze, hypotheses, leads, notes, attachments)
    const caseA = createIsolatedCleanCase('Alpha Investigation', 'What documented steps link Vendor X to Policy 9?');
    caseA.folder = 'Procurement';
    caseA.domainClassifications = ['Public Procurement', 'Regulatory'];
    caseA.userNotes = 'Initial researcher note on Alpha.';
    caseA.attachments = [
      {
        id: 'att_1',
        name: 'tender-spec.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        addedAt: new Date().toISOString(),
        note: 'Section 4 amendment',
      },
    ];
    caseA.hypotheses = [
      {
        id: 'hyp_1',
        title: 'Vendor Clause Request Hypothesis',
        statement: 'Vendor X requested clause 4b prior to committee vote.',
        status: 'active',
        confidence: 0.65,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    caseA.generatedLeads = [
      {
        id: 'lead_1',
        question: 'Obtain committee attendance register for 2025-02-14',
        triggerEvidence: 'Treasury Tender Notice',
        rationale: 'Establish meeting sequence',
        status: 'open',
        createdAt: new Date().toISOString(),
      },
    ];
    caseA.docs = [
      {
        id: 'doc_a1',
        title: 'Treasury Tender Notice',
        url: 'https://example.gov/tender-9',
        provider: 'Treasury',
        root: 'example.gov',
        date: '2025-03-01',
        category: 'primary_record',
        ret: 'full',
        text: 'Vendor X submitted technical comments on clause 4b before the ministry adopted Policy 9.',
        pubKey: 'url:example.gov/tender-9',
        ingestedAt: new Date().toISOString(),
        extracted: false,
      },
    ];
    caseA.squeeze = [
      {
        id: 'sq_1',
        actor: 'Vendor X',
        interest: 'Cloud licensing carve-out',
        lobbyDate: '2025-02-10',
        lobby: 'Technical comment submission',
        publicJustification: 'Operational efficiency modernization',
        bill: 'Policy 9',
        version: 'Committee Markup v2',
        location: 'Section 4b',
        wording: 'Legacy exemption wording updated per technical filing.',
        entryDate: '2025-02-12',
        stages: 'Draft -> Committee -> Enactment',
        outcome: 'enacted',
        beneficiary: 'Documented in Clause 4b technical schedule',
        linkEvidence: 'Clause 4b wording added in committee markup.',
        counter: 'Public efficiency rationale cited by ministry.',
        createdAt: new Date().toISOString(),
      },
    ];

    const saveA = await jsonReq('/api/vault/cases/verified', 'POST', {
      caseData: caseA,
      action: 'created',
      setActiveCaseId: caseA.id,
      summary: 'Created Alpha Investigation',
    });
    assert.equal(saveA.status, 200);
    assert.equal(saveA.data.verified, true);
    assert.equal(saveA.data.activeCaseId, caseA.id);

    // Test 12: Simulated save failure MUST refuse to clear active investigation
    store.setSimulateWriteFailure(true);
    const failedClear = await jsonReq('/api/vault/cases/verified', 'POST', {
      caseData: saveA.data.caseData,
      targetStatus: 'ARCHIVED',
      action: 'archived',
      createBackup: true,
      clearActiveWorkspace: true,
    });
    assert.equal(failedClear.status, 500);
    assert.equal(failedClear.data.verified, false);
    const ptrAfterFail = await jsonReq('/api/workspace/state');
    assert.equal(ptrAfterFail.data.activeCaseId, caseA.id, 'Active case must NOT clear when save fails');
    store.setSimulateWriteFailure(false);
    console.log('PASS [T12] Simulated save failure blocked CLEAR ACTIVE INVESTIGATION');

    // Test 1 & 2: Verify CLEAR ACTIVE INVESTIGATION archives Case A & creates isolated Clean Slate
    const clearRes = await jsonReq('/api/vault/cases/verified', 'POST', {
      caseData: saveA.data.caseData,
      targetStatus: 'ARCHIVED',
      action: 'archived',
      createBackup: true,
      clearActiveWorkspace: true,
      summary: 'Verified & archived Alpha before Clean Slate reset',
    });
    assert.equal(clearRes.status, 200);
    assert.equal(clearRes.data.verified, true);
    assert.equal(clearRes.data.caseData.status, 'ARCHIVED');
    assert.ok(clearRes.data.backupFile, 'Versioned backup created on archive');
    assert.equal(clearRes.data.activeCaseId, null, 'Active workspace cleared to Clean Slate (null)');
    console.log('PASS [T1-T2] Case A verified-archived and active workspace reset to Clean Slate');

    // Test 3 & 8: Start completely unrelated Case B in Clean Slate; verify strict isolation
    const caseB = createIsolatedCleanCase('Beta Investigation', 'How did Fisheries Quota B change in 2024?');
    caseB.docs = [
      {
        id: 'doc_b1',
        title: 'Fisheries Gazette 2024',
        url: 'https://example.org/fisheries-2024',
        provider: 'Marine Authority',
        root: 'example.org',
        date: '2024-06-15',
        category: 'primary_record',
        ret: 'full',
        text: 'Fisheries Quota B adjusted seasonal catch limits by 12 percent.',
        pubKey: 'url:example.org/fisheries-2024',
        ingestedAt: new Date().toISOString(),
        extracted: true,
      },
    ];
    const saveB = await jsonReq('/api/vault/cases/verified', 'POST', {
      caseData: caseB,
      action: 'created',
      setActiveCaseId: caseB.id,
    });
    assert.equal(saveB.status, 200);
    assert.equal(saveB.data.activeCaseId, caseB.id);
    assert.ok(!JSON.stringify(saveB.data.caseData).includes('Vendor X'), 'Case B has zero bleed from Case A');
    console.log('PASS [T3, T8] Case B started in clean isolated context with zero cross-contamination');

    // Test 4, 9, 10, 11: Simulate server restart / fresh ArchiveStore instance / AI & model reset
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    store = new ArchiveStore({ dataRoot: tempRoot }); // fresh store instance = full restart + zero AI memory
    server = http.createServer(buildHttpApp(store));
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const port2 = (server.address() as { port: number }).port;
    const jsonReq2 = async (urlPath: string, method = 'GET', body?: unknown) => {
      const res = await fetch(`http://127.0.0.1:${port2}${urlPath}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, data: await res.json() };
    };

    const afterRestart = await jsonReq2('/api/workspace/state');
    assert.equal(afterRestart.status, 200);
    const archivedA = afterRestart.data.cases.find((c: InvestigationCase) => c.id === caseA.id);
    assert.ok(archivedA, 'Case A survives restart');
    assert.equal(archivedA.status, 'ARCHIVED');
    assert.equal(archivedA.userNotes, 'Initial researcher note on Alpha.');
    assert.equal(archivedA.hypotheses.length, 1);
    assert.equal(archivedA.generatedLeads.length, 1);
    assert.equal(archivedA.attachments.length, 1);
    assert.equal(archivedA.squeeze.length, 1);
    console.log('PASS [T4, T9-T11] Archive survives store/server restart & AI context reset');

    // Test 5 & 6: Reopen Case A -> REOPENED status & resumption summary
    const reopenA = await jsonReq2('/api/vault/cases/verified', 'POST', {
      caseData: archivedA,
      targetStatus: 'REOPENED',
      action: 'reopened',
      createBackup: true,
      setActiveCaseId: archivedA.id,
      summary: 'Reopened Alpha for continuation',
    });
    assert.equal(reopenA.status, 200);
    assert.equal(reopenA.data.caseData.status, 'REOPENED');
    assert.ok(reopenA.data.caseData.reopenedAt);
    assert.equal(reopenA.data.activeCaseId, caseA.id);
    const resumption = analyzeResumptionState(normalizeInvestigationCase(reopenA.data.caseData));
    assert.equal(resumption.hasUnfinishedWork, true);
    assert.equal(resumption.unextractedDocs, 1);
    assert.equal(resumption.openLeads, 1);
    console.log('PASS [T5-T6] Reopened Case A with full identity, history, and unfinished-work detection');

    // Test 7: Add new findings to reopened Case A without overwriting historical records
    const reopenedDocAdded: InvestigationCase = {
      ...reopenA.data.caseData,
      docs: [
        ...reopenA.data.caseData.docs,
        {
          id: 'doc_a2',
          title: 'Committee Minutes Addendum',
          url: 'https://example.gov/minutes-2',
          provider: 'Parliamentary Clerk',
          root: 'example.gov',
          date: '2025-03-04',
          category: 'primary_record',
          ret: 'full',
          text: 'Second primary record confirming committee vote.',
          pubKey: 'url:example.gov/minutes-2',
          ingestedAt: new Date().toISOString(),
          extracted: true,
        },
      ],
    };
    const appendSave = await jsonReq2('/api/vault/cases/verified', 'POST', {
      caseData: reopenedDocAdded,
      action: 'saved',
      summary: 'Appended second primary record without overwriting original history',
    });
    assert.equal(appendSave.status, 200);
    assert.equal(appendSave.data.caseData.docs.length, 2);
    assert.ok(appendSave.data.caseData.versionHistory.length >= 4);
    console.log('PASS [T7] Appended new evidence to reopened investigation while retaining full version history');

    // Test Backup Recovery + Protected Permanent Deletion
    const backupsRes = await jsonReq2(`/api/vault/cases/${caseA.id}/backups`);
    assert.equal(backupsRes.status, 200);
    assert.ok(backupsRes.data.backups.length >= 2, 'Multiple versioned backups recorded');

    // Corrupt primary file on disk to prove automatic fallback recovery from backup
    const caseAFile = path.join(tempRoot, 'cases', `${caseA.id}.json`);
    await fs.writeFile(caseAFile, '{corrupted_json', 'utf8');
    const recoveredList = await jsonReq2('/api/workspace/state');
    const recoveredA = recoveredList.data.cases.find((c: InvestigationCase) => c.id === caseA.id);
    assert.ok(recoveredA, 'Corrupted primary file recovered automatically from latest valid backup');

    // Unconfirmed DELETE must be rejected (HTTP 400)
    const unconfirmedDel = await jsonReq2(`/api/vault/cases/${caseB.id}`, 'DELETE');
    assert.equal(unconfirmedDel.status, 400, 'Unconfirmed delete must be rejected');

    // Explicit DELETE_PERMANENT succeeds and preserves _deleted snapshot
    const confirmedDel = await jsonReq2(
      `/api/vault/cases/${caseB.id}?confirm=DELETE_PERMANENT`,
      'DELETE'
    );
    assert.equal(confirmedDel.status, 200);
    const deletedSnaps = await fs.readdir(path.join(tempRoot, 'archive_backups', '_deleted'));
    assert.ok(deletedSnaps.some((f) => f.startsWith(caseB.id)));
    console.log('PASS [Recovery & Delete Guard] Backup recovery succeeded; unconfirmed delete blocked; permanent delete kept _deleted snapshot');

    console.log('\nALL WORKSPACE, ARCHIVE, ISOLATION, AND RECOVERY ACCEPTANCE TESTS PASSED.');
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('TEST SUITE FAILED:', err);
  process.exit(1);
});

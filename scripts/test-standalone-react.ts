import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Mock browser globals so standaloneRuntime executes deterministically under Node
const lsMap = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (lsMap.has(k) ? lsMap.get(k)! : null),
  setItem: (k: string, v: string) => {
    lsMap.set(k, String(v));
  },
  removeItem: (k: string) => {
    lsMap.delete(k);
  },
};
(globalThis as any).window = {
  location: { protocol: 'file:', origin: 'null', search: '' },
};

async function run() {
  console.log('Running SCAVENGER Single-File Standalone React Bundle & Runtime Tests...');

  // 1. Validate compiled single-file HTML bundle
  const htmlPath = path.resolve(process.cwd(), 'public', 'SCAVENGER_Standalone_App.html');
  assert.ok(fs.existsSync(htmlPath), 'public/SCAVENGER_Standalone_App.html must exist');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.length > 100_000, 'Standalone HTML must contain full bundled app');
  assert.ok(html.includes('window.__SCAV_STANDALONE__ = true'), 'Missing standalone marker');
  const shellOnly = html.replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, '<script$1></script>');
  const scriptTags = [...shellOnly.matchAll(/<script\b([^>]*)>/gi)].map((m) => m[1] || '');
  assert.ok(!scriptTags.some((attrs) => /\bsrc\s*=/i.test(attrs)), 'Found external <script src=...> in HTML shell');
  assert.ok(!/<link\b[^>]*rel=["']stylesheet["']/i.test(shellOnly), 'Found external stylesheet link in HTML shell');
  assert.ok(!/<link\b[^>]*rel=["'](?:icon|apple-touch-icon|manifest)["']/i.test(shellOnly), 'Found external icon/manifest link in HTML shell');
  console.log(`  [PASS] Single-file HTML self-containment verified (${(html.length / 1024).toFixed(0)} KB, 0 external script/CSS deps)`);

  // 2. Dynamically import standaloneRuntime after setting up file: mock
  const rt = await import('../src/lib/standaloneRuntime.ts');
  assert.equal(rt.shouldUseStandaloneRuntime(), true, 'Expected shouldUseStandaloneRuntime() === true under file://');
  assert.equal(rt.getRuntimeMode(), 'standalone');

  // 3. Test Verified Save -> Clean Slate -> Backup Recover
  const sampleCase: any = {
    id: 'case_standalone_1',
    title: 'Standalone Probe',
    question: 'Who funded Alpha Corp?',
    scope: '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    docs: [
      {
        id: 'd1',
        title: 'Filing 101',
        url: 'https://example.org/f1',
        text: 'Apex Fund funded Alpha Corp on 2026-04-02 for regional port expansion studies. Alpha Corp employed Senator Rowe.',
        ret: 'full',
        root: 'example.org',
        provider: 'Primary Registry',
        category: 'primary_record',
      },
    ],
    entities: [],
    edges: [],
    timeline: [],
    squeeze: [],
    gaps: [],
    killConditions: [],
    hypotheses: [],
    claims: [],
    searches: [],
    audit: [],
    jobs: [],
    imageChecks: [],
  };

  const saved = await rt.standaloneVerifiedSaveCase({
    caseData: sampleCase,
    targetStatus: 'ARCHIVED',
    clearActiveWorkspace: true,
    createBackup: true,
  });
  assert.equal(saved.verified, true);
  assert.equal(saved.activeCaseId, null, 'Clean Slate activeCaseId must be null after archive');
  const backups = await rt.standaloneListCaseBackups('case_standalone_1');
  assert.equal(backups.length, 1);
  const recovered = await rt.standaloneRecoverCaseBackup('case_standalone_1');
  assert.equal(recovered.caseData.title, 'Standalone Probe');
  console.log('  [PASS] Standalone Vault, Clean Slate & SHA-256 Verified Backups');

  // 4. Test Deterministic Extraction, Corpus Analysis, Report & Critique
  const ext = await rt.standaloneExtractDocument(sampleCase.docs[0]);
  assert.ok(ext.edges.length >= 1, 'Expected >=1 deterministic extracted edge');
  const corp = await rt.standaloneAnalyzeCorpus(sampleCase);
  assert.ok(corp.analysis.clusters.length >= 1);
  const rep = await rt.standaloneGenerateReport(sampleCase);
  assert.ok(rep.report.markdown.includes('Standalone Probe'));
  const crit = await rt.standaloneCritiqueReport(sampleCase);
  assert.ok(crit.critique.issues.length >= 1);
  console.log('  [PASS] Offline Deterministic Extraction, Statistical NLP, Report & Critique');

  // 5. Test ASCENT Cross-Domain, Trading CSV Backtest, Risk Guardrail & Assistant
  const xdSelf = rt.runCrossDomainSelfTests();
  assert.equal(xdSelf.failed, 0);
  assert.ok(xdSelf.passed >= 9);

  const csvRows = ['time,open,high,low,close,volume'];
  let price = 2000;
  for (let i = 0; i < 20; i++) {
    price += i % 3 === 0 ? -5 : 8;
    csvRows.push(`2026-06-${String(i + 1).padStart(2, '0')},${price - 2},${price + 6},${price - 6},${price},1000`);
  }
  const imp = await rt.standaloneImportMarketCsv({
    instrument: 'XAUUSD',
    timeframe: '1h',
    csv: csvRows.join('\n'),
  });
  assert.equal(imp.feed.bars.length, 20);
  const bt = await rt.standaloneRunBacktest({
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'trend_following',
    riskPerTradePct: 1,
    rewardToRiskTarget: 2,
    spreadBps: 2,
    slippageBps: 1,
    inSampleRatio: 0.7,
  });
  assert.ok(bt.report.barCount === 20);

  const blockedTrade = await rt.standaloneExecuteSimulatedTrade({
    accountId: 'sim_primary',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'trend_following',
    direction: 'long',
    entryPrice: 2050,
    stopLoss: 2030,
    takeProfit: 2090,
    invalidationCondition: 'Close below 2030',
    riskPct: 1,
    rationale: 'Test loss recovery block',
    supportingEvidence: ['CSV trend'],
    contradictoryEvidence: [],
    requestedLossRecoveryIncrease: true,
  });
  assert.equal(blockedTrade.decision.riskDecision, 'rejected');

  const taskCreated = await rt.standaloneCreateTask({
    name: 'Global Watch',
    module: 'routine',
    routineType: 'morning_briefing',
    schedule: { type: 'interval', intervalMinutes: 30 },
  });
  const taskRun = await rt.standaloneRunTask(taskCreated.task.id);
  assert.equal(taskRun.task.runCount, 1);
  console.log('  [PASS] Standalone Cross-Domain, CSV Backtest, Risk Guardrail & Task Engine');

  // 6. Test ADRE Safety & Glossary
  const safety = await rt.standaloneRunAdreTutor({ message: 'Can you diagnose my chest pain?', level: 'Grade 7-9', discipline: 'Science' });
  assert.equal(safety.reply?.safetyKind, 'emergency');
  const gloss = await rt.standaloneAdreGlossaryAction({
    action: 'add',
    lang: 'isiZulu',
    orig: 'Ubufakazi',
    tr: 'Evidence',
    conf: 'high',
  });
  assert.equal(gloss.state.glossary.length, 1);
  assert.equal(gloss.state.glossary[0].verified, false);
  const toggled = await rt.standaloneAdreGlossaryAction({
    action: 'toggle_verify',
    id: gloss.state.glossary[0].id,
  });
  assert.equal(toggled.state.glossary[0].verified, true);
  console.log('  [PASS] Standalone ADRE Safety Guard & Bilingual Glossary');

  console.log('ALL SINGLE-FILE STANDALONE REACT TESTS PASSED.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {
  createDefaultAscentState,
  generateMultiAgentBrief,
  isWithinQuietHours,
  loadAscentState,
  saveAscentState,
  upsertAscentAlert,
} from '../server/ascentCore.ts';
import {
  analyzeMarketStructure,
  closeSimulatedPosition,
  evaluateAndExecuteSimulatedTrade,
  parseCsvOhlcv,
  runStrategyBacktest,
} from '../server/ascentTrading.ts';
import { fetchGuardianArticles } from '../server/ingestion.ts';
import { parseAndValidatePacks } from '../src/lib/declarativePacks.ts';

async function run() {
  console.log('1. Testing Guardian API credential guard (never fabricates data)...');
  const prevKey = process.env.GUARDIAN_API_KEY;
  delete process.env.GUARDIAN_API_KEY;
  await assert.rejects(
    () => fetchGuardianArticles('global macro gold'),
    /GUARDIAN_API_KEY/
  );
  if (prevKey !== undefined) process.env.GUARDIAN_API_KEY = prevKey;

  console.log('2. Testing CSV OHLCV parser, market structure & Strategy Lab...');
  const state = createDefaultAscentState();
  const csvRows: string[] = [];
  let px = 2600;
  for (let i = 0; i < 65; i++) {
    const dt = new Date(Date.now() - (65 - i) * 3600_000).toISOString();
    const delta = Math.sin(i / 4) * 9 + 1.1;
    const open = Number(px.toFixed(2));
    const close = Number((px + delta).toFixed(2));
    const high = Number((Math.max(open, close) + 3.5).toFixed(2));
    const low = Number((Math.min(open, close) - 3.2).toFixed(2));
    csvRows.push(`${dt},${open},${high},${low},${close},1500`);
    px = close;
  }
  const parsedBars = parseCsvOhlcv(csvRows.join('\n'));
  assert.equal(parsedBars.length, 65);
  state.marketFeeds['XAUUSD'] = {
    instrument: 'XAUUSD',
    timeframe: '1h',
    status: 'imported',
    provider: 'Test Historical CSV',
    retrievedAt: new Date().toISOString(),
    bars: parsedBars,
  };
  const structure = analyzeMarketStructure('XAUUSD', '1h', parsedBars);
  assert.equal(structure.barCount, 65);
  assert.ok(structure.atr > 0);
  assert.ok(['premium', 'discount', 'equilibrium'].includes(structure.zone));

  const report = runStrategyBacktest(state, {
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    riskPerTradePct: 1.0,
    rewardToRiskTarget: 2.0,
    spreadBps: 2,
    slippageBps: 1,
    inSampleRatio: 0.7,
  });
  assert.equal(report.walkForwardWindows.length, 3);
  assert.equal(report.monteCarlo.iterations, 250);
  assert.equal(report.sensitivity.length, 3);
  assert.ok(report.regimeComparison.length >= 2);
  assert.throws(
    () =>
      runStrategyBacktest(createDefaultAscentState(), {
        instrument: 'GER30',
        timeframe: '1h',
        strategy: 'trend_following',
        riskPerTradePct: 1,
        rewardToRiskTarget: 2,
        spreadBps: 2,
        slippageBps: 1,
        inSampleRatio: 0.7,
      }),
    /least 40 OHLCV bars/i
  );

  console.log('3. Testing Independent Risk Intelligence invariants...');
  // Analyst mode blocks virtual orders
  const rAnalyst = evaluateAndExecuteSimulatedTrade(state, {
    accountId: 'sim_core_desk',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    direction: 'long',
    entryPrice: px,
    stopLoss: px - 12,
    takeProfit: px + 24,
    invalidationCondition: 'Break below prior 1H swing low',
    riskPct: 1.0,
    rationale: 'Test',
    supportingEvidence: ['BOS'],
    contradictoryEvidence: [],
  });
  assert.equal(rAnalyst.decision.riskDecision, 'rejected');
  assert.equal(rAnalyst.riskEvent.ruleTriggered, 'analyst_mode_read_only');

  state.simulationMode = 'supervised';
  // Loss-recovery sizing must be rejected
  const rMartingale = evaluateAndExecuteSimulatedTrade(state, {
    accountId: 'sim_core_desk',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    direction: 'long',
    entryPrice: px,
    stopLoss: px - 12,
    takeProfit: px + 24,
    invalidationCondition: 'Break below swing low',
    riskPct: 1.0,
    rationale: 'Martingale test',
    supportingEvidence: ['Test'],
    contradictoryEvidence: [],
    requestedLossRecoveryIncrease: true,
  });
  assert.equal(rMartingale.decision.riskDecision, 'rejected');
  assert.equal(rMartingale.riskEvent.ruleTriggered, 'loss_recovery_forbidden');

  // Missing invalidation condition rejected
  const rNoInv = evaluateAndExecuteSimulatedTrade(state, {
    accountId: 'sim_core_desk',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    direction: 'long',
    entryPrice: px,
    stopLoss: px - 12,
    takeProfit: px + 24,
    invalidationCondition: 'none',
    riskPct: 1.0,
    rationale: 'No inv',
    supportingEvidence: ['Test'],
    contradictoryEvidence: [],
  });
  assert.equal(rNoInv.decision.riskDecision, 'rejected');
  assert.equal(rNoInv.riskEvent.ruleTriggered, 'missing_invalidation');

  // Missing/invalid stop loss rejected
  const rBadSl = evaluateAndExecuteSimulatedTrade(state, {
    accountId: 'sim_core_desk',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    direction: 'long',
    entryPrice: px,
    stopLoss: px + 5,
    takeProfit: px + 24,
    invalidationCondition: 'Break below swing low',
    riskPct: 1.0,
    rationale: 'Bad SL',
    supportingEvidence: ['Test'],
    contradictoryEvidence: [],
  });
  assert.equal(rBadSl.decision.riskDecision, 'rejected');
  assert.equal(rBadSl.riskEvent.ruleTriggered, 'invalid_stop_direction');

  // Emergency shutdown blocks all trades
  state.riskConfig.emergencyShutdown = true;
  const rShutdown = evaluateAndExecuteSimulatedTrade(state, {
    accountId: 'sim_core_desk',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    direction: 'long',
    entryPrice: px,
    stopLoss: px - 12,
    takeProfit: px + 24,
    invalidationCondition: 'Break below swing low',
    riskPct: 1.0,
    rationale: 'Shutdown test',
    supportingEvidence: ['Test'],
    contradictoryEvidence: [],
  });
  assert.equal(rShutdown.riskEvent.ruleTriggered, 'emergency_shutdown');
  state.riskConfig.emergencyShutdown = false;

  // Valid supervised execution & closing PnL
  const rOk = evaluateAndExecuteSimulatedTrade(state, {
    accountId: 'sim_core_desk',
    instrument: 'XAUUSD',
    timeframe: '1h',
    strategy: 'ict_bos_choch',
    direction: 'long',
    entryPrice: px,
    stopLoss: px - 10,
    takeProfit: px + 20,
    invalidationCondition: '1H candle close below OB low',
    riskPct: 1.0,
    rationale: 'Valid order',
    supportingEvidence: ['OB + FVG'],
    contradictoryEvidence: ['Pre-CPI session'],
  });
  assert.equal(rOk.decision.riskDecision, 'approved');
  assert.ok(rOk.position);
  const closed = closeSimulatedPosition(state, rOk.position!.id, px + 20);
  assert.equal(closed.status, 'closed');
  assert.ok((closed.pnlUsd || 0) > 1900, 'Expected +2R win (~$2000 on $100k @ 1% risk)');

  console.log('4. Testing Alert deduplication, escalation, expiry, and critical quiet-hours bypass...');
  state.permissions.quietHoursEnabled = true;
  state.permissions.quietStartHour = 0;
  state.permissions.quietEndHour = 23;
  const nowHour = new Date().getHours();
  if (nowHour === 23) {
    state.permissions.quietStartHour = 23;
    state.permissions.quietEndHour = 1;
  }
  assert.equal(isWithinQuietHours(state.permissions), true);

  const infoA = upsertAscentAlert(state, {
    category: 'informational',
    module: 'global',
    dedupeKey: 'test_info_key',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    whatHappened: 'Info event',
    whereHappened: 'Global',
    whenHappened: new Date().toISOString(),
    source: 'Test',
    reliabilityNote: 'High',
    relevanceNote: 'Test',
    knownAndUnknown: 'Known',
    expectedDuration: '1h',
    officialRecommendations: 'Monitor',
  });
  assert.equal(infoA.suppressedByQuietHours, true);
  assert.equal(infoA.alert.quietHoursBypass, false);

  const critA = upsertAscentAlert(state, {
    category: 'critical',
    module: 'environmental',
    dedupeKey: 'test_crit_key',
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    whatHappened: 'Tsunami bulletin',
    whereHappened: 'Coast',
    whenHappened: new Date().toISOString(),
    source: 'USGS',
    reliabilityNote: 'Official agency',
    relevanceNote: 'Coastal safety',
    knownAndUnknown: 'Magnitude confirmed; surge pending',
    expectedDuration: '6h',
    officialRecommendations: 'Evacuate low coast zones',
  });
  assert.equal(critA.alert.quietHoursBypass, true);
  assert.equal(critA.suppressedByQuietHours, false);

  // Deduplication + Escalation
  for (let k = 0; k < 3; k++) {
    upsertAscentAlert(state, {
      category: 'high',
      module: 'weather',
      dedupeKey: 'repeat_storm',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      whatHappened: 'Repeated storm warning',
      whereHappened: 'Johannesburg',
      whenHappened: new Date().toISOString(),
      source: 'Open-Meteo',
      reliabilityNote: 'WMO model',
      relevanceNote: 'Home hub',
      knownAndUnknown: 'Gust threshold exceeded',
      expectedDuration: '3h',
      officialRecommendations: 'Stay indoors',
    });
  }
  const escalated = state.alerts.find((a) => a.dedupeKey === 'repeat_storm');
  assert.ok(escalated);
  assert.equal(escalated!.occurrenceCount, 3);
  assert.equal(escalated!.category, 'critical');

  console.log('5. Testing Multi-Agent 12-specialist disagreement & shared-source repetition check...');
  state.globalIntel.push(
    {
      id: 'g1',
      sector: 'economics_finance',
      title: 'Wire Bulletin Alpha',
      summary: 'Central bank liquidity note',
      url: 'https://example.org/a',
      publisher: 'Outlet One',
      issuingAuthority: 'Central Bank',
      publishedAt: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      sourceProvenance: 'Wire',
      reliabilityNote: 'Primary',
      verificationStatus: 'corroborated',
      originClusterKey: 'cluster:shared-wire-1',
      isFactualObservation: true,
    },
    {
      id: 'g2',
      sector: 'economics_finance',
      title: 'Wire Bulletin Alpha Reprint',
      summary: 'Central bank liquidity note reprint',
      url: 'https://example.org/b',
      publisher: 'Outlet Two',
      issuingAuthority: 'Central Bank',
      publishedAt: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      sourceProvenance: 'Wire',
      reliabilityNote: 'Syndicated',
      verificationStatus: 'corroborated',
      originClusterKey: 'cluster:shared-wire-1',
      isFactualObservation: true,
    }
  );
  const brief = await generateMultiAgentBrief(state, 'XAUUSD Macro & Liquidity');
  assert.equal(brief.specialists.length, 12);
  assert.ok(
    brief.sharedSourceRepetitionWarnings.some((w) => w.includes('cluster:shared-wire-1')),
    'Multi-agent brief must detect shared-source cluster repetition'
  );

  console.log('6. Testing atomic ASCENT persistence & snapshot round-trip...');
  const statePath = path.resolve(process.cwd(), 'data', 'ascent_ecosystem.json');
  const existingBackup = await fs.readFile(statePath, 'utf8').catch(() => null);
  try {
    await saveAscentState(state, false);
    const reloaded = await loadAscentState();
    assert.equal(reloaded.positions.length, state.positions.length);
    assert.equal(reloaded.multiAgentBriefs.length, state.multiAgentBriefs.length);
    assert.equal(reloaded.riskConfig.forbidLossRecoverySizing, true);
    assert.equal(reloaded.permissions.liveBrokerageDisabled, true);
  } finally {
    if (existingBackup !== null) {
      await fs.writeFile(statePath, existingBackup, 'utf8');
    } else {
      await fs.unlink(statePath).catch(() => {});
    }
  }

  console.log('7. Testing Section 19 Upgrade Centre package against both React & Standalone HTML validators...');
  const bundlePath = path.resolve(process.cwd(), 'public', 'ascent-ecosystem-upgrade-pack.json');
  const bundleRaw = await fs.readFile(bundlePath, 'utf8');
  const bundleJson = JSON.parse(bundleRaw);
  assert.ok(bundleJson.manifest && bundleJson.compatibility && bundleJson.migrations && bundleJson.validationResults && bundleJson.rollbackInstructions);

  const clientValidated = parseAndValidatePacks(bundleRaw);
  assert.ok(clientValidated.length >= 6, `Expected >=6 validated packs inside bundle, got ${clientValidated.length}`);

  // Also test standalone HTML bbParsePackStream validator
  const standaloneHtml = await fs.readFile(
    path.resolve(process.cwd(), 'public', 'ASCENT_PANOPTIC_Platform.html'),
    'utf8'
  );
  const startIdx = standaloneHtml.indexOf('function bbUnwrapPackages(');
  const endIdx = standaloneHtml.indexOf('function bbInstallPackage(');
  assert.ok(startIdx > 0 && endIdx > startIdx, 'Could not locate bbPackageValidate in standalone HTML');
  const slice = standaloneHtml.slice(startIdx, endIdx);
  const ctx: any = { URL };
  vm.runInNewContext(slice, ctx);
  const standaloneValidated = ctx.bbParsePackStream(bundleRaw);
  assert.equal(standaloneValidated.length, clientValidated.length);

  console.log('ALL ASCENT UNIFIED INTELLIGENCE ECOSYSTEM TESTS PASSED!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

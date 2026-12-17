import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  calculateNextRun,
  createDefaultAscentState,
  createDefaultAscentTasks,
  dispatchAscentNotification,
  executeEveningReviewRoutine,
  executeGlobalSummaryCommand,
  executeMarketAnalysisCommand,
  executeMorningBriefingRoutine,
  executeTradingPerformanceReview,
  executeWeatherMonitoringCommand,
  executeWeeklyReportRoutine,
  loadAscentState,
  processAssistantNaturalCommand,
  saveAscentState,
} from '../server/ascentCore.ts';
import { executeSingleTask, isTaskDue } from '../server/ascentScheduler.ts';
import type { AscentIntelligenceTask } from '../src/types/ascent.ts';

async function runAssistantTests() {
  console.log('=== ASCENT Interactive Assistant & Scheduler Test Suite ===');

  // Test 1: Natural-Language Commands Execution & Structured Responses
  console.log('1. Testing Natural-Language Conversational Command Intent Processing...');
  const state = createDefaultAscentState();

  const commandsToTest = [
    { cmd: 'Give me my morning intelligence briefing.', expectedIntent: 'morning_briefing' },
    { cmd: "Summarise today's important global developments.", expectedIntent: 'global_summary' },
    { cmd: 'Monitor significant weather developments in South Africa.', expectedIntent: 'weather_monitor' },
    { cmd: 'Monitor significant weather developments worldwide.', expectedIntent: 'weather_monitor' },
    { cmd: 'Check weather forecast in Tokyo and London.', expectedIntent: 'weather_monitor' },
    { cmd: 'Alert me when important developments occur.', expectedIntent: 'alert_config' },
    { cmd: 'Analyse current market conditions.', expectedIntent: 'market_analysis' },
    { cmd: 'Review my simulated trading performance.', expectedIntent: 'trading_review' },
    { cmd: "Compare this week's developments with last week's.", expectedIntent: 'comparison' },
    { cmd: 'Investigate sovereign gold reserves and preserve the findings.', expectedIntent: 'investigate' },
    { cmd: 'Prepare my weekly intelligence report.', expectedIntent: 'weekly_report' },
  ];

  for (const { cmd, expectedIntent } of commandsToTest) {
    const { message } = await processAssistantNaturalCommand(state, cmd, null);
    assert.ok(message.id, `Message must have an id for "${cmd}"`);
    assert.equal(message.sender, 'ascent');
    assert.equal(message.commandParsed?.intent, expectedIntent, `Expected intent "${expectedIntent}" for "${cmd}"`);
    assert.ok(['completed', 'scheduled'].includes(message.executionStatus || ''), `Status must be completed or scheduled`);
    assert.ok(['live', 'cached', 'historical', 'unavailable'].includes(message.dataFreshness || ''), `Freshness must be honest`);
    assert.ok(message.content.length > 20, `Message content should not be empty for "${cmd}"`);
    if (message.structuredPayload) {
      assert.ok(message.structuredPayload.sections.length > 0, `Structured payload must have sections for "${cmd}"`);
    }
  }

  // Test 2: Daily Intelligence Routine Generators (Morning, Evening, Weekly)
  console.log('2. Testing Morning, Evening, and Weekly Routine Generators...');
  const morning = await executeMorningBriefingRoutine(state);
  assert.equal(morning.structuredPayload?.routine, 'morning_briefing');
  assert.ok(morning.structuredPayload.sections.length >= 4, 'Morning briefing must have 4 core sections');
  assert.ok(morning.metrics.deskEquity > 0, 'Morning briefing must report desk equity');

  const evening = await executeEveningReviewRoutine(state);
  assert.equal(evening.structuredPayload?.routine, 'evening_review');
  assert.ok(evening.structuredPayload.sections.length >= 3, 'Evening review must have 3 core sections');

  const weekly = await executeWeeklyReportRoutine(state);
  assert.equal(weekly.structuredPayload?.routine, 'weekly_report');
  assert.ok(weekly.structuredPayload.sections.length >= 4, 'Weekly report must have 4 core sections');

  // Test 3: Intelligence Task Manager Schedule Calculations & Due Checks
  console.log('3. Testing Task Scheduling & Execution Engine...');
  const now = new Date('2026-12-16T08:00:00.000Z');

  const intervalTask: AscentIntelligenceTask = {
    id: 'test_interval_1',
    name: 'Test Interval Task',
    description: 'Interval test',
    module: 'weather',
    routineType: 'weather_monitor',
    params: {},
    schedule: { type: 'interval', intervalMinutes: 60 },
    status: 'active',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    runCount: 0,
    failureCount: 0,
    latestStatus: 'scheduled',
  };

  // Fresh task with no lastRunAt is due immediately
  assert.equal(isTaskDue(intervalTask, now), true);

  // Task run 10 minutes ago is not due (interval is 60m)
  intervalTask.lastRunAt = new Date(now.getTime() - 10 * 60_000).toISOString();
  assert.equal(isTaskDue(intervalTask, now), false);

  // Task run 65 minutes ago IS due
  intervalTask.lastRunAt = new Date(now.getTime() - 65 * 60_000).toISOString();
  assert.equal(isTaskDue(intervalTask, now), true);

  // Test single task execution
  const { task: executedTask, log } = await executeSingleTask(intervalTask, state);
  assert.equal(executedTask.runCount, 1);
  assert.equal(executedTask.latestStatus, 'completed');
  assert.ok(executedTask.latestResult?.summary, 'Task must store result summary');
  assert.ok(log.durationMs >= 0, 'Log must track execution duration');
  assert.equal(state.taskLogs[0].id, log.id);

  // Test 4: Notification Engine, In-App Delivery, Deduplication & Thresholds
  console.log('4. Testing Notification Engine & Threshold Bypass...');
  state.notifications = [];
  state.permissions.notificationMinCategory = 'high';

  // Informational alert should be filtered out by minimum threshold
  const suppressed = dispatchAscentNotification(state, {
    title: 'Informational Note',
    body: 'Minor telemetry notice',
    category: 'informational',
    module: 'system',
  });
  assert.equal(suppressed, null, 'Informational notification should be filtered out when minCategory is high');

  // High alert should be delivered
  const delivered = dispatchAscentNotification(state, {
    title: 'High Alert Dispatch',
    body: 'Significant market volatility detected',
    category: 'high',
    module: 'trading',
  });
  assert.ok(delivered, 'High alert must be delivered');
  assert.equal(delivered?.title, 'High Alert Dispatch');
  assert.equal(state.notifications.length, 1);

  // Deduplication: sending identical notification within 15m returns existing record without inflating count
  const duplicate = dispatchAscentNotification(state, {
    title: 'High Alert Dispatch',
    body: 'Significant market volatility detected',
    category: 'high',
    module: 'trading',
  });
  assert.equal(state.notifications.length, 1, 'Duplicate notification must be collapsed');
  assert.equal(duplicate?.id, delivered?.id);

  // Critical safety alert must always be delivered
  const critical = dispatchAscentNotification(state, {
    title: 'Critical Safety Alert',
    body: 'Severe weather convective storm warning',
    category: 'critical',
    module: 'weather',
  });
  assert.ok(critical);
  assert.equal(state.notifications.length, 2);

  // Test 5: Validate Upgrade Centre Package Bundle (v1.1.0)
  console.log('5. Validating Upgrade Centre Bundle v1.1.0...');
  const packPath = path.resolve(process.cwd(), 'public', 'ascent-ecosystem-upgrade-pack.json');
  const packRaw = await fs.readFile(packPath, 'utf8');
  const bundle = JSON.parse(packRaw);
  assert.equal(bundle.format, 'scavenger-pack-bundle');
  assert.equal(bundle.version, '1.1.0');
  assert.ok(Array.isArray(bundle.packages));
  assert.ok(bundle.packages.length >= 9, 'Bundle must include all ASCENT declarative packs');
  assert.ok(
    bundle.packages.some((p: any) => p.id === 'ascent-interactive-assistant-framework'),
    'Bundle must include interactive assistant framework'
  );
  assert.ok(
    bundle.packages.some((p: any) => p.id === 'ascent-task-scheduler-framework'),
    'Bundle must include task scheduler framework'
  );

  console.log('ALL ASCENT INTERACTIVE ASSISTANT & SCHEDULER TESTS PASSED SUCCESSFULLY!');
}

runAssistantTests().catch((err) => {
  console.error('Test failure:', err);
  process.exit(1);
});

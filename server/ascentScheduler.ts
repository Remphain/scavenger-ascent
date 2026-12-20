import type {
  AscentCommandExecutionStatus,
  AscentDataFreshness,
  AscentEcosystemState,
  AscentIntelligenceTask,
  AscentTaskExecutionLog,
} from '../src/types/ascent.ts';
import {
  ascentUid,
  calculateNextRun,
  dispatchAscentNotification,
  executeEveningReviewRoutine,
  executeGlobalSummaryCommand,
  executeMorningBriefingRoutine,
  executeWeatherMonitoringCommand,
  executeWeeklyReportRoutine,
  loadAscentState,
  saveAscentState,
} from './ascentCore.ts';
import { fetchMarketFeed } from './ascentTrading.ts';

let schedulerTimer: NodeJS.Timeout | null = null;
let isExecutingTick = false;
let lastBackgroundMarketPollMs = 0;
let lastSyntheticPollMs = 0;

/**
 * Returns true when global futures/FX sessions are typically open
 * (Sunday 22:00 UTC through Friday 22:00 UTC).
 */
export function isGlobalMarketLikelyOpenUtc(now = new Date()): boolean {
  const day = now.getUTCDay(); // 0 = Sun, 6 = Sat
  const hour = now.getUTCHours();
  if (day === 6) return false; // Saturday closed
  if (day === 0 && hour < 22) return false; // Sunday before futures open
  if (day === 5 && hour >= 22) return false; // Friday after futures close
  return true;
}

async function refreshMarketsInBackgroundIfDue(
  state: AscentEcosystemState,
  now: Date
): Promise<boolean> {
  if (!state.permissions.allowMarketFeedPolling) return false;
  const nowMs = now.getTime();
  const tf = state.activeTimeframe || '1h';
  let updated = false;

  // 1) 24/7 Synthetic Indices: always poll every 5 min (including weekends!)
  if (lastSyntheticPollMs === 0 || nowMs - lastSyntheticPollMs >= 5 * 60_000) {
    lastSyntheticPollMs = nowMs;
    const synthSymbols = state.instruments
      .filter((i) => i.is24x7 || i.assetClass === 'synthetic')
      .map((i) => i.symbol);
    for (const sym of synthSymbols) {
      try {
        const feed = await fetchMarketFeed(state, sym, tf);
        if (feed.status === 'live' && feed.bars.length > 0) updated = true;
      } catch {
        // Keep scheduler resilient
      }
    }
  }

  // 2) Traditional markets: every 5 min when open, hourly check when closed
  const marketOpen = isGlobalMarketLikelyOpenUtc(now);
  const minIntervalMs = marketOpen ? 5 * 60_000 : 60 * 60_000;
  if (lastBackgroundMarketPollMs === 0 || nowMs - lastBackgroundMarketPollMs >= minIntervalMs) {
    lastBackgroundMarketPollMs = nowMs;
    const tradSymbols = Array.from(
      new Set([
        ...state.instruments
          .filter((i) => !i.is24x7 && i.assetClass !== 'synthetic')
          .slice(0, 4)
          .map((i) => i.symbol),
      ])
    );
    for (const sym of tradSymbols) {
      try {
        const feed = await fetchMarketFeed(state, sym, tf);
        if (feed.status === 'live' && feed.bars.length > 0) updated = true;
      } catch {
        // Keep scheduler resilient
      }
    }
  }

  return updated;
}

export function isTaskDue(task: AscentIntelligenceTask, now = new Date()): boolean {
  if (task.status !== 'active') return false;
  if (!task.lastRunAt) return true; // never run yet

  const nowTime = now.getTime();
  const lastTime = Date.parse(task.lastRunAt);
  if (Number.isNaN(lastTime)) return true;

  if (task.schedule.type === 'interval') {
    const intervalMinutes = Math.max(1, task.schedule.intervalMinutes || 60);
    return nowTime - lastTime >= intervalMinutes * 60_000;
  }

  if (task.schedule.type === 'daily_time') {
    if (task.nextRunAt) {
      const nextTime = Date.parse(task.nextRunAt);
      if (!Number.isNaN(nextTime) && nowTime >= nextTime) return true;
    }
    const [hh, mm] = (task.schedule.dailyTime || '07:00').split(':').map((n) => parseInt(n, 10) || 0);
    const lastDate = new Date(lastTime);
    const isSameDay =
      lastDate.getFullYear() === now.getFullYear() &&
      lastDate.getMonth() === now.getMonth() &&
      lastDate.getDate() === now.getDate();
    if (isSameDay) return false;
    return now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm);
  }

  if (task.schedule.type === 'weekly') {
    if (task.nextRunAt) {
      const nextTime = Date.parse(task.nextRunAt);
      if (!Number.isNaN(nextTime) && nowTime >= nextTime) return true;
    }
    const targetDow = task.schedule.dayOfWeek != null ? task.schedule.dayOfWeek : 1;
    const [hh, mm] = (task.schedule.dailyTime || '08:00').split(':').map((n) => parseInt(n, 10) || 0);
    if (now.getDay() !== targetDow) return false;
    const lastDate = new Date(lastTime);
    const isSameDay =
      lastDate.getFullYear() === now.getFullYear() &&
      lastDate.getMonth() === now.getMonth() &&
      lastDate.getDate() === now.getDate();
    if (isSameDay) return false;
    return now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm);
  }

  return false;
}

export async function executeSingleTask(
  task: AscentIntelligenceTask,
  state: AscentEcosystemState
): Promise<{
  task: AscentIntelligenceTask;
  log: AscentTaskExecutionLog;
  state: AscentEcosystemState;
}> {
  const startTime = Date.now();
  const nowIso = new Date().toISOString();
  task.status = 'running';

  let status: AscentCommandExecutionStatus = 'completed';
  let freshness: AscentDataFreshness = 'live';
  let summary = '';
  let errorMsg: string | undefined = undefined;
  let findings: string[] = [];
  let metrics: Record<string, any> = {};
  let alertCount = 0;

  try {
    if (task.routineType === 'morning_briefing') {
      const res = await executeMorningBriefingRoutine(state);
      summary = res.summary;
      freshness = res.dataFreshness;
      findings = res.findings;
      metrics = res.metrics;
      alertCount = res.alertCount;
    } else if (task.routineType === 'evening_review') {
      const res = await executeEveningReviewRoutine(state);
      summary = res.summary;
      freshness = res.dataFreshness;
      findings = res.findings;
      metrics = res.metrics;
      alertCount = res.alertCount;
    } else if (task.routineType === 'weekly_report') {
      const res = await executeWeeklyReportRoutine(state);
      summary = res.summary;
      freshness = res.dataFreshness;
      findings = res.findings;
      metrics = res.metrics;
      alertCount = res.alertCount;
    } else if (task.routineType === 'weather_monitor' || task.module === 'weather') {
      const region = task.params?.region || 'global';
      const res = await executeWeatherMonitoringCommand(state, region);
      summary = res.summary;
      freshness = res.dataFreshness;
      findings = res.findings;
      metrics = res.metrics;
      alertCount = res.alertCount;
    } else {
      const res = await executeGlobalSummaryCommand(state);
      summary = res.summary;
      freshness = res.dataFreshness;
      findings = res.findings;
      metrics = res.metrics;
      alertCount = res.alertCount;
    }

    task.runCount += 1;
    task.lastRunAt = nowIso;
    task.latestStatus = 'completed';
    task.status = 'active';
    task.nextRunAt = calculateNextRun(task.schedule, new Date());
    task.latestResult = {
      summary,
      dataFreshness: freshness,
      generatedAt: nowIso,
      findings,
      metrics,
      alertCount,
    };
  } catch (err: any) {
    status = 'failed';
    errorMsg = err?.message || String(err);
    task.failureCount += 1;
    task.latestStatus = 'failed';
    task.status = 'active'; // keep active for next scheduled attempt
    task.nextRunAt = calculateNextRun(task.schedule, new Date());
    summary = `Task failed: ${errorMsg}`;
  }

  const durationMs = Date.now() - startTime;
  const log: AscentTaskExecutionLog = {
    id: ascentUid('tlog'),
    taskId: task.id,
    taskName: task.name,
    executedAt: nowIso,
    status,
    durationMs,
    dataFreshness: freshness,
    summary,
    error: errorMsg,
  };

  state.taskLogs.unshift(log);
  state.taskLogs = state.taskLogs.slice(0, 150);

  if (alertCount > 0 && status === 'completed') {
    dispatchAscentNotification(state, {
      title: `Scheduled Task: ${task.name}`,
      body: summary,
      category: 'high',
      module: task.module,
    });
  }

  await saveAscentState(state);
  return { task, log, state };
}

export async function runAscentSchedulerTick(): Promise<void> {
  if (isExecutingTick) return;
  isExecutingTick = true;
  try {
    const state = await loadAscentState();
    const now = new Date();

    if (state.permissions.allowBackgroundTasks && state.schedulerActive) {
      for (const task of state.tasks) {
        if (isTaskDue(task, now)) {
          await executeSingleTask(task, state);
        }
      }
    }

    // Auto-fetch live market OHLCV on schedule (24/7 synthetics every 5 min, traditional markets every 5 min when open / hourly when closed)
    const beforeKeys = Object.fromEntries(
      Object.entries(state.marketFeeds || {}).map(([k, v]) => [k, v?.retrievedAt || ''])
    );
    const polled = await refreshMarketsInBackgroundIfDue(state, now);
    if (polled) {
      const freshState = await loadAscentState();
      freshState.marketFeeds = freshState.marketFeeds || {};
      for (const [key, feed] of Object.entries(state.marketFeeds || {})) {
        if (feed && feed.retrievedAt && feed.retrievedAt !== beforeKeys[key]) {
          freshState.marketFeeds[key] = feed;
        }
      }
      await saveAscentState(freshState);
    }
  } catch (err) {
    console.warn('ASCENT Scheduler tick error:', err);
  } finally {
    isExecutingTick = false;
  }
}

export function startAscentScheduler(intervalMs = 25000): void {
  if (schedulerTimer) clearInterval(schedulerTimer);
  // Run first tick shortly after start
  setTimeout(() => {
    runAscentSchedulerTick().catch(() => {});
  }, 2000);
  schedulerTimer = setInterval(() => {
    runAscentSchedulerTick().catch(() => {});
  }, intervalMs);
}

export function stopAscentScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

export async function runTaskImmediately(taskId: string): Promise<{
  task: AscentIntelligenceTask;
  log: AscentTaskExecutionLog;
  state: AscentEcosystemState;
}> {
  const state = await loadAscentState();
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error(`Task ${taskId} not found.`);
  }
  return executeSingleTask(task, state);
}

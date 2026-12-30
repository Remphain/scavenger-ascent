import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  Loader2,
  MapPin,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AscentCommandExecutionStatus,
  AscentDataFreshness,
  AscentEcosystemState,
  AscentIntelligenceTask,
  AscentTaskSchedule,
} from '../types/ascent.ts';
import type { InvestigationCase } from '../types/investigation.ts';
import {
  acknowledgeAscentNotificationApi,
  createAscentTaskApi,
  deleteAscentTaskApi,
  runAscentRoutineApi,
  runAscentTaskApi,
  testAscentNotificationApi,
  updateAscentPermissionsApi,
  updateAscentTaskApi,
} from '../lib/api.ts';
import { getSaHubById, loadSelectedSaHubState } from '../lib/saGeoMatcher.ts';

interface Props {
  state: AscentEcosystemState;
  activeCase: InvestigationCase | null;
  onStateUpdate: (state: AscentEcosystemState) => void;
  onNavigateSection?: (sectionKey: any) => void;
}

export const AscentTaskManagerTab: React.FC<Props> = ({
  state,
  activeCase,
  onStateUpdate,
  onNavigateSection,
}) => {
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);
  const [runningRoutine, setRunningRoutine] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null);

  // New task form state
  const [newTaskName, setNewTaskName] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskModule, setNewTaskModule] = useState<any>('routine');
  const [newTaskRoutineType, setNewTaskRoutineType] = useState<any>('morning_briefing');
  const [scheduleType, setScheduleType] = useState<'interval' | 'daily_time' | 'weekly'>('daily_time');
  const [intervalMins, setIntervalMins] = useState(120);
  const [dailyTime, setDailyTime] = useState('07:00');
  const [dayOfWeek, setDayOfWeek] = useState(1);

  const tasks = state.tasks || [];
  const logs = state.taskLogs || [];
  const notifications = state.notifications || [];

  const handleRunTask = async (id: string) => {
    setRunningTaskId(id);
    setError(null);
    try {
      const res = await runAscentTaskApi(id);
      onStateUpdate(res.state);
      setActionMsg(`Task "${res.task.name}" completed successfully.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to execute task.');
    } finally {
      setRunningTaskId(null);
    }
  };

  const handleToggleTaskStatus = async (task: AscentIntelligenceTask) => {
    const nextStatus = task.status === 'active' ? 'paused' : 'active';
    try {
      const res = await updateAscentTaskApi(task.id, { status: nextStatus });
      onStateUpdate(res.state);
      setActionMsg(`Task "${task.name}" is now ${nextStatus}.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update task.');
    }
  };

  const handleDeleteTask = async (id: string, name: string) => {
    try {
      const res = await deleteAscentTaskApi(id);
      setConfirmDeleteTaskId(null);
      onStateUpdate(res.state);
      setActionMsg(`Deleted task "${name}".`);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete task.');
    }
  };

  const handleRunRoutine = async (type: string) => {
    setRunningRoutine(type);
    setError(null);
    try {
      const saState = loadSelectedSaHubState();
      const res = await runAscentRoutineApi(type, { activeCase, saHubId: saState.hubId });
      onStateUpdate(res.state);
      const activeHubName = getSaHubById(saState.hubId).name;
      setActionMsg(
        type === 'morning_briefing'
          ? `Morning & SA Local Briefing (${activeHubName}) completed.`
          : `Routine "${type}" completed.`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to run routine.');
    } finally {
      setRunningRoutine(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskName.trim()) return;

    let schedule: AscentTaskSchedule;
    if (scheduleType === 'interval') {
      schedule = { type: 'interval', intervalMinutes: Number(intervalMins) || 60 };
    } else if (scheduleType === 'weekly') {
      schedule = { type: 'weekly', dayOfWeek: Number(dayOfWeek), dailyTime };
    } else {
      schedule = { type: 'daily_time', dailyTime };
    }

    try {
      const res = await createAscentTaskApi({
        name: newTaskName.trim(),
        description: newTaskDesc.trim(),
        module: newTaskModule,
        routineType: newTaskRoutineType,
        schedule,
      });
      onStateUpdate(res.state);
      setShowCreateModal(false);
      setNewTaskName('');
      setNewTaskDesc('');
      setActionMsg(`Task "${res.task.name}" created and scheduled.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create task.');
    }
  };

  const handleRequestBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      setError('Browser notifications are not supported in this browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    const res = await updateAscentPermissionsApi({
      allowBrowserNotifications: perm === 'granted',
      browserNotificationPermission: perm,
    });
    onStateUpdate(res.state);
    if (perm === 'granted') {
      new Notification('ASCENT Intelligence Notifications Active', {
        body: 'You will receive authoritative alerts for severe global weather, critical market structures, and routine briefs.',
        icon: '/favicon.ico',
      });
      setActionMsg('Browser notifications granted.');
    } else {
      setActionMsg(`Browser notification permission: ${perm}.`);
    }
  };

  const handleSendTestNotification = async () => {
    try {
      const res = await testAscentNotificationApi();
      onStateUpdate(res.state);
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(res.notif.title, {
          body: res.notif.body,
          icon: '/favicon.ico',
        });
      }
      setActionMsg('Test notification dispatched.');
    } catch (err: any) {
      setError(err?.message || 'Failed to send test notification.');
    }
  };

  const handleAcknowledgeNotification = async (id?: string, all?: boolean) => {
    try {
      const res = await acknowledgeAscentNotificationApi({ id, all, dismiss: true });
      onStateUpdate({ ...state, notifications: res.notifications });
    } catch (err: any) {
      setError(err?.message || 'Failed to acknowledge notification.');
    }
  };

  const browserPerm = typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default';

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-100">Intelligence Task Manager & Routine Engine</h2>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                state.permissions.allowBackgroundTasks && state.schedulerActive
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800/80'
                  : 'bg-amber-950/80 text-amber-300 border-amber-800/80'
              }`}
            >
              {state.permissions.allowBackgroundTasks && state.schedulerActive
                ? '● Background Scheduler Active (Node Loop)'
                : '○ Scheduler Standby'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Manages persistent recurring tasks, daily intelligence routines, and multi-channel notification dispatch.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-cyan-500 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            New Intelligence Task
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-800/80 bg-emerald-950/70 p-3 text-xs text-emerald-200">
          <span>{actionMsg}</span>
          <button onClick={() => setActionMsg(null)} className="text-emerald-400 hover:text-emerald-100">
            ✕
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-rose-800/80 bg-rose-950/70 p-3 text-xs text-rose-200">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-rose-400 hover:text-rose-100">
            ✕
          </button>
        </div>
      )}

      {/* Daily Routine Quick Setup Section */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            Configurable Daily Intelligence Routines
          </h3>
          <span className="text-[11px] text-slate-400">Run immediately or automate via background scheduler</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Morning + SA Local Routine */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-slate-200 text-xs">🌅 Morning &amp; SA Local Briefing</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300">07:00 Daily</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                SA hub ({getSaHubById(loadSelectedSaHubState().hubId).name}) businesses &amp; growth, weather, market open &amp; alerts.
              </p>
            </div>
            <div className="space-y-1.5">
              <button
                disabled={runningRoutine === 'morning_briefing'}
                onClick={() => handleRunRoutine('morning_briefing')}
                className="w-full flex items-center justify-center gap-1 rounded bg-slate-800 px-2 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                {runningRoutine === 'morning_briefing' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Play className="h-3 w-3 text-emerald-400" />
                )}
                Run Briefing Now
              </button>
              {onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection('local_sa')}
                  className="w-full flex items-center justify-center gap-1 rounded border border-slate-700 px-2 py-1.5 text-[11px] font-medium text-emerald-300 hover:border-emerald-500"
                >
                  <MapPin className="h-3 w-3" />
                  Switch SA City / Township
                </button>
              )}
            </div>
          </div>

          {/* Global Weather Monitor */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 text-xs">🌦️ Global Weather Watch</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300">Every 180 min</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Configured worldwide hubs (Africa, Europe, Americas, Asia-Pacific) for severe storms &amp; AQI.
              </p>
            </div>
            <button
              disabled={runningRoutine === 'weather_monitor'}
              onClick={() => handleRunRoutine('weather_monitor')}
              className="flex items-center justify-center gap-1 rounded bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            >
              {runningRoutine === 'weather_monitor' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3 text-cyan-400" />
              )}
              Run Check Now
            </button>
          </div>

          {/* Evening Review */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 text-xs">🌆 Evening Review</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300">19:00 Daily</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Desk simulation PnL, risk gates adherence & unreviewed dossier counter-evidence.
              </p>
            </div>
            <button
              disabled={runningRoutine === 'evening_review'}
              onClick={() => handleRunRoutine('evening_review')}
              className="flex items-center justify-center gap-1 rounded bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            >
              {runningRoutine === 'evening_review' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3 text-amber-400" />
              )}
              Run Review Now
            </button>
          </div>

          {/* Weekly Report */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 text-xs">📈 Weekly Dossier</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300">Mon 08:00</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Cross-sector macro synthesis, 12-specialist dissent & upgrade recommendations.
              </p>
            </div>
            <button
              disabled={runningRoutine === 'weekly_report'}
              onClick={() => handleRunRoutine('weekly_report')}
              className="flex items-center justify-center gap-1 rounded bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            >
              {runningRoutine === 'weekly_report' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3 text-purple-400" />
              )}
              Compile Weekly Dossier
            </button>
          </div>
        </div>
      </div>

      {/* Task List Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Scheduled Tasks ({tasks.length})
          </h3>
          <span className="text-[11px] text-slate-400 font-mono">
            Next scan in background: ~25s
          </span>
        </div>

        {tasks.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-8 text-center text-xs text-slate-400">
            No recurring intelligence tasks registered yet.
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const isRunning = runningTaskId === task.id || task.status === 'running';
              const scheduleStr =
                task.schedule.type === 'interval'
                  ? `Every ${task.schedule.intervalMinutes} min`
                  : task.schedule.type === 'daily_time'
                  ? `Daily at ${task.schedule.dailyTime}`
                  : `Weekly (DOW ${task.schedule.dayOfWeek}) at ${task.schedule.dailyTime}`;

              return (
                <div
                  key={task.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 transition-all hover:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-100 text-sm">{task.name}</span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase font-mono text-cyan-300 border border-slate-700">
                          {task.module}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                            task.status === 'active'
                              ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800/60'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {task.status.toUpperCase()}
                        </span>
                        <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-300">
                          {scheduleStr}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">{task.description}</p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={isRunning}
                        onClick={() => handleRunTask(task.id)}
                        className="flex items-center gap-1 rounded-lg bg-emerald-700/80 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-40"
                      >
                        {isRunning ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                        Run Now
                      </button>
                      <button
                        onClick={() => handleToggleTaskStatus(task)}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-750"
                      >
                        {task.status === 'active' ? (
                          <>
                            <Pause className="h-3 w-3 text-amber-400" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 text-emerald-400" /> Resume
                          </>
                        )}
                      </button>
                      {confirmDeleteTaskId === task.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteTask(task.id, task.name)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTaskId(null)}
                            className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTaskId(task.id)}
                          className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:text-rose-400 hover:border-rose-900"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Task Execution Details */}
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3 text-[11px] sm:grid-cols-4 text-slate-400">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Last Execution:</span>
                      <span className="text-slate-300 font-mono">
                        {task.lastRunAt ? new Date(task.lastRunAt).toLocaleTimeString() : 'Never'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Next Scheduled:</span>
                      <span className="text-slate-300 font-mono">
                        {task.nextRunAt ? new Date(task.nextRunAt).toLocaleTimeString() : 'Standby'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Total Runs:</span>
                      <span className="text-slate-300 font-semibold">{task.runCount}</span> (
                      <span className="text-rose-400">{task.failureCount} fail</span>)
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Latest Status:</span>
                      <span className="font-semibold text-emerald-400">
                        {task.latestStatus || 'scheduled'}
                      </span>
                    </div>
                  </div>

                  {/* Latest Result Snapshot */}
                  {task.latestResult && (
                    <div className="mt-2.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1">
                        <span>Latest Output:</span>
                        <span className="text-slate-400 font-mono text-[10px]">
                          {task.latestResult.dataFreshness} • {new Date(task.latestResult.generatedAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-slate-300">{task.latestResult.summary}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Browser Notification Permissions & History */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Notification Centre & Push Channels
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSendTestNotification}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-750"
            >
              Test Notification
            </button>
            <button
              onClick={() => handleAcknowledgeNotification(undefined, true)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
            >
              Mark All Read
            </button>
          </div>
        </div>

        {/* Permission status prompt */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
          <div>
            <div className="font-semibold text-slate-200">Browser & Mobile Web Push Notification Status:</div>
            <div className="text-slate-400 text-[11px] mt-0.5">
              Current Permission: <strong className="text-cyan-300">{browserPerm.toUpperCase()}</strong>. Critical official alerts bypass quiet hours.
            </div>
          </div>
          {browserPerm !== 'granted' ? (
            <button
              onClick={handleRequestBrowserNotifications}
              className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-cyan-500"
            >
              Enable Browser Notifications
            </button>
          ) : (
            <span className="flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Enabled
            </span>
          )}
        </div>

        {/* Notification records ledger */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Delivered Notification History ({notifications.length})
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-400">No notifications delivered yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {notifications.slice(0, 10).map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-2 rounded-lg border p-2 text-xs ${
                    n.read
                      ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                      : 'border-cyan-800/60 bg-cyan-950/30 text-slate-200'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.2 text-[9px] font-bold uppercase ${
                          n.category === 'critical'
                            ? 'bg-rose-950 text-rose-300 border border-rose-800'
                            : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}
                      >
                        {n.category}
                      </span>
                      <span className="font-semibold">{n.title}</span>
                      <span className="text-[10px] text-slate-400">({n.channel})</span>
                    </div>
                    <p className="text-[11px]">{n.body}</p>
                  </div>
                  <div className="shrink-0 text-[10px] text-slate-400">
                    {new Date(n.deliveredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Execution Logs Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
          Background Task Execution History ({logs.length})
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-400">No task runs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[10px] uppercase text-slate-400 font-mono">
                <tr>
                  <th className="pb-2">Time</th>
                  <th className="pb-2">Task</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Duration</th>
                  <th className="pb-2">Freshness</th>
                  <th className="pb-2">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                {logs.slice(0, 15).map((l) => (
                  <tr key={l.id} className="text-slate-300">
                    <td className="py-2 text-slate-400">{new Date(l.executedAt).toLocaleTimeString()}</td>
                    <td className="py-2 font-semibold text-slate-200">{l.taskName}</td>
                    <td className="py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          l.status === 'completed'
                            ? 'bg-emerald-950 text-emerald-400'
                            : 'bg-rose-950 text-rose-400'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="py-2 text-slate-400">{l.durationMs}ms</td>
                    <td className="py-2 text-slate-400">{l.dataFreshness}</td>
                    <td className="py-2 text-slate-400 truncate max-w-xs">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Task Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-100">Create Intelligence Task</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-200">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Task Name</label>
                <input
                  type="text"
                  required
                  value={newTaskName}
                  onChange={(e) => setNewTaskName(e.target.value)}
                  placeholder="e.g. Global Gale & Flood Monitor"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description</label>
                <textarea
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  placeholder="What should this background task inspect and log?"
                  rows={2}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Module</label>
                  <select
                    value={newTaskModule}
                    onChange={(e) => setNewTaskModule(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-500"
                  >
                    <option value="routine">Routine</option>
                    <option value="weather">Weather & Air</option>
                    <option value="trading">Trading Intel</option>
                    <option value="global">Global Wires</option>
                    <option value="assistant">Assistant Query</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Routine Preset</label>
                  <select
                    value={newTaskRoutineType}
                    onChange={(e) => setNewTaskRoutineType(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:outline-none focus:border-cyan-500"
                  >
                    <option value="morning_briefing">Morning Briefing</option>
                    <option value="evening_review">Evening Review</option>
                    <option value="weekly_report">Weekly Dossier</option>
                    <option value="weather_monitor">Weather Monitor</option>
                    <option value="continuous_monitor">Continuous Threat</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Schedule Frequency</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleType('daily_time')}
                    className={`rounded p-2 text-center text-xs font-semibold ${
                      scheduleType === 'daily_time'
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    Daily Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('interval')}
                    className={`rounded p-2 text-center text-xs font-semibold ${
                      scheduleType === 'interval'
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    Interval
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('weekly')}
                    className={`rounded p-2 text-center text-xs font-semibold ${
                      scheduleType === 'weekly'
                        ? 'bg-cyan-600 text-white'
                        : 'border border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    Weekly
                  </button>
                </div>
              </div>

              {scheduleType === 'interval' ? (
                <div>
                  <label className="block text-slate-400 mb-1">Repeat Every (Minutes)</label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={intervalMins}
                    onChange={(e) => setIntervalMins(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1">Time (24h HH:MM)</label>
                    <input
                      type="time"
                      value={dailyTime}
                      onChange={(e) => setDailyTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>
                  {scheduleType === 'weekly' && (
                    <div>
                      <label className="block text-slate-400 mb-1">Day of Week</label>
                      <select
                        value={dayOfWeek}
                        onChange={(e) => setDayOfWeek(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                      >
                        <option value={1}>Monday</option>
                        <option value={2}>Tuesday</option>
                        <option value={3}>Wednesday</option>
                        <option value={4}>Thursday</option>
                        <option value={5}>Friday</option>
                        <option value={6}>Saturday</option>
                        <option value={0}>Sunday</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-750"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-cyan-600 px-4 py-1.5 text-xs font-semibold text-white shadow hover:bg-cyan-500"
                >
                  Schedule Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

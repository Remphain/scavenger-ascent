import React, { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  CloudRain,
  Compass,
  Cpu,
  Database,
  FileSearch,
  Flame,
  FlaskConical,
  Globe,
  HardDriveDownload,
  Lightbulb,
  MapPin,
  Scale,
  Settings,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { AscentEcosystemState, AscentSectionKey } from '../types/ascent.ts';
import type { InvestigationCase, TabKey } from '../types/investigation.ts';
import {
  acknowledgeAscentAlertApi,
  createAscentBackupSnapshotApi,
  decideAscentRecommendationApi,
  fetchAscentStateApi,
  updateAscentPermissionsApi,
} from '../lib/api.ts';
import { AscentTradingSuite } from './AscentTradingSuite.tsx';
import { AscentWeatherEnv } from './AscentWeatherEnv.tsx';
import { AscentGlobalMonitor } from './AscentGlobalMonitor.tsx';
import { AscentAssistantTab } from './AscentAssistantTab.tsx';
import { AscentTaskManagerTab } from './AscentTaskManagerTab.tsx';
import { AscentCrossDomainTab } from './AscentCrossDomainTab.tsx';
import { SaLocalBriefingPanel } from './SaLocalBriefingPanel.tsx';

import type { StudioHandoffPayload } from './ChatImageAttachmentCard.tsx';

interface Props {
  activeCase: InvestigationCase | null;
  allCases: InvestigationCase[];
  initialSection?: AscentSectionKey;
  onSectionChange?: (section: AscentSectionKey) => void;
  onNavigateScavenger: (tab: TabKey) => void;
  onRequestClearActive: () => void;
  onUpdateCase?: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onOpenInPhotoStudio?: (handoff: StudioHandoffPayload) => void;
}

const SECTION_NAV: Array<{
  key: AscentSectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'overview', label: '1. Overview', icon: Compass },
  { key: 'assistant', label: '2. AI Assistant', icon: Bot },
  { key: 'task_manager', label: '3. Tasks & Routines', icon: Calendar },
  { key: 'trading', label: '4. Trading Intel', icon: TrendingUp },
  { key: 'strategy_lab', label: '5. Strategy Lab', icon: FlaskConical },
  { key: 'trading_desk', label: '6. Trading Desk', icon: Wallet },
  { key: 'weather', label: '7. Weather', icon: CloudRain },
  { key: 'local_sa', label: '8. SA Cities & Townships', icon: MapPin },
  { key: 'global_monitor', label: '9. Global Intel', icon: Globe },
  { key: 'environmental', label: '10. Environment', icon: Flame },
  { key: 'alerts', label: '11. Alert Centre', icon: Bell },
  { key: 'cross_domain', label: '12. Cross-Domain', icon: Flame },
  { key: 'research_bridge', label: '13. Research', icon: FileSearch },
  { key: 'archive_bridge', label: '14. Archive', icon: Archive },
  { key: 'recommendations', label: '15. Recommendations', icon: Lightbulb },
  { key: 'ascent_settings', label: '16. Settings', icon: Settings },
];

export const AscentEcosystemHub: React.FC<Props> = ({
  activeCase,
  allCases,
  initialSection,
  onSectionChange,
  onNavigateScavenger,
  onRequestClearActive,
  onUpdateCase,
  onOpenInPhotoStudio,
}) => {
  const [state, setState] = useState<AscentEcosystemState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<AscentSectionKey>(initialSection || 'overview');
  const [showModuleGrid, setShowModuleGrid] = useState(false);

  const changeSection = (next: AscentSectionKey) => {
    setSection(next);
    onSectionChange?.(next);
  };

  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);
  const [alertFilter, setAlertFilter] = useState<'all' | 'critical' | 'high' | 'informational'>('all');
  const [recNote, setRecNote] = useState<Record<string, string>>({});
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const applyState = (next: AscentEcosystemState | undefined | null) => {
    if (next && typeof next === 'object' && next.permissions && Array.isArray(next.instruments)) {
      setState(next);
      setError(null);
    }
  };

  const loadAscentWithRetry = async (isMountedCheck?: () => boolean) => {
    setLoading(true);
    setError(null);
    let lastErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetchAscentStateApi();
        if (res?.state && typeof res.state === 'object' && res.state.permissions) {
          if (!isMountedCheck || isMountedCheck()) {
            setState(res.state);
            setError(null);
            setLoading(false);
          }
          return;
        }
        lastErr = new Error('Server returned an empty ASCENT state payload.');
      } catch (err: any) {
        lastErr = err;
      }
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    }
    if (!isMountedCheck || isMountedCheck()) {
      setError(lastErr?.message || 'Could not load ASCENT Unified Intelligence Ecosystem.');
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    void loadAscentWithRetry(() => mounted);
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="p-8 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl text-xs text-slate-500">
        Initializing ASCENT Unified Intelligence Ecosystem inside SCAVENGER...
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="p-6 bg-white dark:bg-[#1E222D] border border-red-300 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
        <span>{error || 'ASCENT state unavailable.'}</span>
        <button
          type="button"
          onClick={() => void loadAscentWithRetry()}
          className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors"
        >
          Retry Loading
        </button>
      </div>
    );
  }

  const unackCount = state.alerts.filter((a) => !a.acknowledged).length;
  const pendingRecCount = state.recommendations.filter((r) => r.status === 'pending').length;
  const unreadNotificationCount = (state.notifications || []).filter((n) => !n.read).length;

  const moveOverviewPanel = async (panelId: string, dir: -1 | 1) => {
    const order = [...state.overviewPanelOrder];
    const idx = order.indexOf(panelId);
    if (idx < 0) return;
    const swap = idx + dir;
    if (swap < 0 || swap >= order.length) return;
    [order[idx], order[swap]] = [order[swap], order[idx]];
    const res = await updateAscentPermissionsApi({ overviewPanelOrder: order });
    applyState(res.state);
  };

  const handleAckAlert = async (id: string) => {
    const res = await acknowledgeAscentAlertApi(id);
    applyState(res.state);
  };

  const handleDecideRecommendation = async (
    id: string,
    decision: 'approved' | 'rejected' | 'deferred' | 'needs_research'
  ) => {
    const res = await decideAscentRecommendationApi(id, decision, recNote[id]);
    applyState(res.state);
    setActionMsg(`Recorded "${decision}" decision with rollback snapshot preserved.`);
  };

  const handleBackupSnapshot = async () => {
    const res = await createAscentBackupSnapshotApi();
    applyState(res.state);
    setActionMsg(`Verified ASCENT ecosystem backup snapshot created (${new Date(res.savedAt).toLocaleTimeString()}).`);
  };

  return (
    <div className="space-y-5">
      {/* Unified Header + 14-Section Ecosystem Ribbon */}
      <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#089981]">
              Markets, Weather, Alerts &amp; Tasks · ASCENT
            </div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              ASCENT — Unified Intelligence Ecosystem
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track global weather, market charts, watchlist alerts, scheduled tasks, and everyday assistant tools in one hub.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
            <span className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722]">
              Mode: {state.simulationMode.toUpperCase()} (Sim Only)
            </span>
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => changeSection('task_manager')}
                className="px-2.5 py-1 rounded-md border border-cyan-800 bg-cyan-950/70 text-cyan-300 font-semibold flex items-center gap-1.5 min-h-[36px]"
              >
                <Bell className="w-3.5 h-3.5 text-cyan-400" />
                {unreadNotificationCount} unread
              </button>
            )}
            <button
              type="button"
              onClick={() => changeSection('alerts')}
              className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[36px]"
            >
              Alerts: {unackCount} open
            </button>
            <button
              type="button"
              onClick={() => changeSection('recommendations')}
              className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] min-h-[36px]"
            >
              Queue: {pendingRecCount} pending
            </button>
          </div>
        </div>

        {/* Active Module Bar + Collapsible 15-Module Switcher (Left Nav also lists primary ASCENT modules) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#2A2E39]">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Active module:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {SECTION_NAV.find((item) => item.key === section)?.label || section}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowModuleGrid((v) => !v)}
            aria-expanded={showModuleGrid}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] min-h-[36px]"
          >
            {showModuleGrid ? 'Hide Module Grid' : `Switch ASCENT Module (${SECTION_NAV.length})`}
          </button>
        </div>

        {showModuleGrid && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
            {SECTION_NAV.map((item) => {
              const Icon = item.icon;
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    changeSection(item.key);
                    setShowModuleGrid(false);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition-colors min-h-[40px] ${
                    active
                      ? 'bg-[#2962FF] text-white border-[#2962FF]'
                      : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300 hover:border-[#2962FF]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {actionMsg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* SECTION 1: INTELLIGENCE OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-4">
          {state.overviewPanelOrder.map((panelId, idx) => (
            <div
              key={panelId}
              className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                  {panelTitle(panelId)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void moveOverviewPanel(panelId, -1)}
                    aria-label="Move panel up"
                    className="p-1 border border-[#E2E8F0] dark:border-[#2A2E39] rounded disabled:opacity-30"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === state.overviewPanelOrder.length - 1}
                    onClick={() => void moveOverviewPanel(panelId, 1)}
                    aria-label="Move panel down"
                    className="p-1 border border-[#E2E8F0] dark:border-[#2A2E39] rounded disabled:opacity-30"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {panelId === 'ecosystem_architecture' && (
                <EcosystemArchitectureDiagram onSelectSection={changeSection} />
              )}

              {panelId === 'active_alerts' && (
                <div className="space-y-2 text-xs">
                  {state.alerts.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span
                          className={`uppercase font-mono-tabular font-semibold mr-2 ${
                            a.category === 'critical'
                              ? 'text-[#F23645]'
                              : a.category === 'high'
                              ? 'text-[#D97706]'
                              : 'text-[#2962FF]'
                          }`}
                        >
                          [{a.category}]
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">{a.whatHappened}</span>
                        <span className="text-slate-500 ml-2">({a.source})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => changeSection('alerts')}
                        className="text-[#2962FF] font-semibold hover:underline"
                      >
                        Inspect Alert
                      </button>
                    </div>
                  ))}
                  {state.alerts.length === 0 && (
                    <div className="text-slate-500 dark:text-slate-400">
                      No active threshold alerts. Weather, risk, and environmental alerts surface here automatically.
                    </div>
                  )}
                </div>
              )}

              {panelId === 'trading_summary' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
                  {state.instruments.map((inst) => {
                    const f = state.marketFeeds[inst.symbol];
                    const last = f?.bars?.[f.bars.length - 1];
                    return (
                      <button
                        key={inst.symbol}
                        type="button"
                        onClick={() => changeSection('trading')}
                        className="p-3 text-left rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] hover:border-[#2962FF]"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">{inst.symbol}</div>
                        <div className="text-sm text-slate-800 dark:text-slate-200">
                          {last ? last.close : 'Not fetched'}
                        </div>
                        <div className="text-[11px] font-sans text-slate-500">{f ? f.status : 'Awaiting fetch/CSV'}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {panelId === 'weather_env_summary' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Weather Hubs ({state.locations.length})
                      </div>
                      <div className="text-slate-500">
                        {Object.keys(state.weatherByLocation).length} synced with Open-Meteo Forecast &amp; AQI
                      </div>
                    </div>
                    <button type="button" onClick={() => changeSection('weather')} className="text-[#2962FF] font-semibold hover:underline shrink-0">
                      Open Weather -&gt;
                    </button>
                  </div>
                  <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        SA Cities, Townships &amp; Growth
                      </div>
                      <div className="text-slate-500">GPS local match · Thriving businesses · Growth</div>
                    </div>
                    <button type="button" onClick={() => changeSection('local_sa')} className="text-[#089981] font-semibold hover:underline shrink-0">
                      Explore SA -&gt;
                    </button>
                  </div>
                  <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Environmental Hazards ({state.environmentalEvents.length})
                      </div>
                      <div className="text-slate-500">USGS Earthquakes · NASA EONET · GDACS RSS</div>
                    </div>
                    <button type="button" onClick={() => changeSection('environmental')} className="text-[#2962FF] font-semibold hover:underline shrink-0">
                      Open Hazard Map -&gt;
                    </button>
                  </div>
                </div>
              )}

              {panelId === 'global_summary' && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {state.globalIntel.length} global records
                    </span>{' '}
                    · {state.multiAgentBriefs.length} Multi-Agent Specialist Briefs · Guardian Adapter:{' '}
                    <strong>
                      {state.globalAdaptersStatus.find((a) => a.adapter.includes('Guardian'))?.status.replace(/_/g, ' ') || 'checking'}
                    </strong>
                  </div>
                  <button type="button" onClick={() => changeSection('global_monitor')} className="text-[#2962FF] font-semibold hover:underline">
                    Open Global Monitor &amp; Specialists -&gt;
                  </button>
                </div>
              )}

              {panelId === 'recommendations_summary' && (
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    {pendingRecCount} pending upgrade/capability recommendations awaiting user decision; {state.adaptiveHistory.length} adaptive strategy reviews logged.
                  </span>
                  <button type="button" onClick={() => changeSection('recommendations')} className="text-[#2962FF] font-semibold hover:underline">
                    Review Recommendations -&gt;
                  </button>
                </div>
              )}

              {panelId === 'capability_health' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 text-left">
                        <th className="py-1.5 pr-3">Capability / Module</th>
                        <th className="py-1.5 px-3">Status</th>
                        <th className="py-1.5 px-3">Mechanism / Provider</th>
                        <th className="py-1.5 pl-3">Honest Limitations</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                      {state.capabilityLedger.map((c) => (
                        <tr key={c.id}>
                          <td className="py-1.5 pr-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                          <td className="py-1.5 px-3 font-mono-tabular uppercase text-[11px]">
                            <span
                              className={
                                c.status === 'complete'
                                  ? 'text-[#089981] font-semibold'
                                  : c.status === 'awaiting_api_credentials' || c.status === 'awaiting_integration'
                                  ? 'text-[#D97706]'
                                  : 'text-slate-500'
                              }
                            >
                              {c.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300">{c.providerOrMechanism}</td>
                          <td className="py-1.5 pl-3 text-slate-500 dark:text-slate-400">{c.limitations}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* SECTION 2: AI ASSISTANT */}
      {section === 'assistant' && (
        <AscentAssistantTab
          state={state}
          activeCase={activeCase}
          onStateUpdate={applyState}
          onNavigateSection={setSection}
          onUpdateCase={onUpdateCase}
          onOpenInPhotoStudio={onOpenInPhotoStudio}
        />
      )}

      {/* SECTION 3: INTELLIGENCE TASK MANAGER & ROUTINES */}
      {section === 'task_manager' && (
        <AscentTaskManagerTab
          state={state}
          activeCase={activeCase}
          onStateUpdate={applyState}
          onNavigateSection={setSection}
        />
      )}

      {/* SECTIONS 4, 5, 6: TRADING SUITE */}
      {(section === 'trading' || section === 'strategy_lab' || section === 'trading_desk') && (
        <AscentTradingSuite
          state={state}
          activeSection={section}
          onStateChange={applyState}
          onNavigateSection={setSection}
        />
      )}

      {/* SECTIONS 5 & 7: WEATHER & ENVIRONMENTAL */}
      {(section === 'weather' || section === 'environmental') && (
        <AscentWeatherEnv state={state} activeSection={section} onStateChange={applyState} />
      )}

      {/* SECTION 8: SOUTH AFRICAN CITIES, TOWNSHIPS & GROWTH */}
      {section === 'local_sa' && (
        <SaLocalBriefingPanel
          ascentState={state}
          onAscentStateChange={applyState}
          onOpenWeather={() => changeSection('weather')}
        />
      )}

      {/* SECTION 6: GLOBAL INTELLIGENCE */}
      {section === 'global_monitor' && (
        <AscentGlobalMonitor
          state={state}
          activeCaseId={activeCase?.id}
          activeCaseQuestion={activeCase?.question}
          onStateChange={applyState}
        />
      )}

      {/* SECTION 8: ALERT CENTRE */}
      {section === 'alerts' && (
        <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#2962FF]" />
                Unified Alert Centre ({state.alerts.length})
              </h2>
              <p className="text-slate-500 dark:text-slate-400">
                9-point verified briefings with deduplication, escalation, expiration, and configurable quiet hours (critical safety warnings always bypass quiet hours).
              </p>
            </div>
            <div className="flex gap-1.5">
              {(['all', 'critical', 'high', 'informational'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAlertFilter(f)}
                  className={`px-2.5 py-1 rounded border capitalize ${
                    alertFilter === f
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'border-[#E2E8F0] dark:border-[#2A2E39]'
                  }`}
                >
                  {f}
                </button>
              ))}
              {unackCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleAckAlert('ALL')}
                  className="px-2.5 py-1 bg-[#2962FF] text-white rounded font-semibold"
                >
                  Acknowledge All
                </button>
              )}
            </div>
          </div>

          {state.alerts.filter((a) => alertFilter === 'all' || a.category === alertFilter).length === 0 ? (
            <div className="py-8 text-center text-slate-500">No alerts match this severity filter.</div>
          ) : (
            <div className="space-y-3">
              {state.alerts
                .filter((a) => alertFilter === 'all' || a.category === alertFilter)
                .map((a) => (
                  <div
                    key={a.id}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        <span
                          className={`uppercase font-mono-tabular mr-2 ${
                            a.category === 'critical'
                              ? 'text-[#F23645]'
                              : a.category === 'high'
                              ? 'text-[#D97706]'
                              : 'text-[#2962FF]'
                          }`}
                        >
                          [{a.category}]
                        </span>
                        {a.whatHappened}
                      </div>
                      <div className="flex items-center gap-2 font-mono-tabular text-[11px]">
                        <span>Seen {a.occurrenceCount}x</span>
                        {a.quietHoursBypass && <span className="text-[#F23645]">Quiet-Hours Bypass</span>}
                        {!a.acknowledged ? (
                          <button
                            type="button"
                            onClick={() => void handleAckAlert(a.id)}
                            className="px-2 py-1 bg-[#2962FF] text-white rounded font-sans font-semibold"
                          >
                            Acknowledge
                          </button>
                        ) : (
                          <span className="text-[#089981]">Acknowledged</span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 text-slate-600 dark:text-slate-300">
                      <div><strong>Where:</strong> {a.whereHappened}</div>
                      <div><strong>When:</strong> {new Date(a.whenHappened).toLocaleString()}</div>
                      <div><strong>Source:</strong> {a.source}</div>
                      <div><strong>Reliability:</strong> {a.reliabilityNote}</div>
                      <div><strong>Relevance:</strong> {a.relevanceNote}</div>
                      <div><strong>Known &amp; Unknown:</strong> {a.knownAndUnknown}</div>
                      <div><strong>Duration / Expiry:</strong> {a.expectedDuration}</div>
                      <div><strong>Guidance:</strong> {a.officialRecommendations}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION 11: CROSS-DOMAIN INTELLIGENCE ENGINE */}
      {section === 'cross_domain' && (
        <AscentCrossDomainTab state={state} onStateChange={applyState} />
      )}

      {/* SECTION 12: RESEARCH WORKSPACE BRIDGE */}
      {section === 'research_bridge' && (
        <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 text-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSearch className="w-4 h-4 text-[#2962FF]" />
              SCAVENGER Research Workspace Bridge (FORAGER · SCAV 10 · PANOPTIC)
            </h2>
            <p className="text-slate-500 dark:text-slate-400">
              All evidence verification, relationship graphs, chronology tracing, Squeeze Through checks, and balanced reports run directly inside SCAVENGER's closed epistemic core.
            </p>
          </div>
          <div className="p-4 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] space-y-1">
            <div className="font-semibold text-sm text-slate-900 dark:text-white">
              {activeCase ? activeCase.title : 'Clean Slate Active — No Active Case Loaded'}
            </div>
            {activeCase && (
              <div className="text-slate-600 dark:text-slate-300">
                {activeCase.question} · {activeCase.docs.length} sources · {activeCase.edges.length} relationships · {activeCase.events.length} timeline events
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { tab: 'overview' as TabKey, label: 'Unified Orchestrator', icon: BookOpen },
              { tab: 'sources' as TabKey, label: 'FORAGER · Sources', icon: FileSearch },
              { tab: 'evidence' as TabKey, label: 'SCAV 10 · Evidence', icon: Scale },
              { tab: 'chronology' as TabKey, label: 'PANOPTIC · Squeeze', icon: Activity },
              { tab: 'report' as TabKey, label: 'Balanced Report', icon: ShieldCheck },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <button
                  key={b.tab}
                  type="button"
                  onClick={() => onNavigateScavenger(b.tab)}
                  className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] flex flex-col items-start gap-1.5 font-semibold"
                >
                  <Icon className="w-4 h-4 text-[#2962FF]" />
                  <span>{b.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 10: INTELLIGENCE ARCHIVE BRIDGE */}
      {section === 'archive_bridge' && (
        <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 text-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#089981]" />
              Permanent Intelligence Archive &amp; Clean Slate Controls
            </h2>
            <p className="text-slate-500 dark:text-slate-400">
              {allCases.length} SCAVENGER investigation dossier(s) stored cleanly alongside versioned ASCENT ecosystem snapshots.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateScavenger('archive')}
              className="px-4 py-2 bg-[#2962FF] text-white font-semibold rounded-md"
            >
              Open Permanent Investigation Archive
            </button>
            {activeCase && (
              <button
                type="button"
                onClick={onRequestClearActive}
                className="px-4 py-2 border border-[#E2E8F0] dark:border-[#2A2E39] font-semibold rounded-md hover:border-[#2962FF]"
              >
                CLEAR ACTIVE INVESTIGATION
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleBackupSnapshot()}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#E2E8F0] dark:border-[#2A2E39] font-semibold rounded-md hover:border-[#089981]"
            >
              <HardDriveDownload className="w-3.5 h-3.5 text-[#089981]" />
              Create ASCENT Snapshot Backup
            </button>
          </div>
        </section>
      )}

      {/* SECTION 11: RECOMMENDATION CENTRE */}
      {section === 'recommendations' && (
        <div className="space-y-5 text-xs">
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[#D97706]" />
                Recommendation Centre — User Authority &amp; Controlled Rollback
              </h2>
              <p className="text-slate-500 dark:text-slate-400">
                No upgrade or capability change applies without your explicit approval. Every decision preserves a previous snapshot for rollback.
              </p>
            </div>
            <div className="space-y-3">
              {state.recommendations.map((rec) => (
                <div key={rec.id} className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E39] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">{rec.title}</div>
                    <span className="font-mono-tabular uppercase font-semibold text-[#2962FF]">
                      {rec.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{rec.rationale}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <div><strong>Benefits:</strong> {rec.benefits.join('; ')}</div>
                    <div><strong>Risks / Limits:</strong> {rec.limitationsAndRisks.join('; ')}</div>
                    <div><strong>Cost / Build:</strong> {rec.estimatedCost}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      value={recNote[rec.id] || ''}
                      onChange={(e) => setRecNote((prev) => ({ ...prev, [rec.id]: e.target.value }))}
                      placeholder="Optional user decision rationale..."
                      className="px-2.5 py-1.5 flex-1 min-w-[180px] bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                    />
                    {(['approved', 'rejected', 'deferred', 'needs_research'] as const).map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => void handleDecideRecommendation(rec.id, dec)}
                        className="px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] font-semibold capitalize"
                      >
                        {dec.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Capability Discovery &amp; Research Backlog ({state.capabilityBacklog.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {state.capabilityBacklog.map((item) => (
                <div key={item.id} className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1">
                  <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
                    <span>{item.domain}</span>
                    <span className="font-mono-tabular uppercase text-[10px] text-[#D97706]">
                      {item.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">{item.proposal}</div>
                  <div className="text-[11px] text-slate-500">
                    Value: {item.practicalValue} · Cost: {item.licensingAndCost} · Privacy: {item.privacyAndSecurity}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 12: SETTINGS AND INTEGRATIONS */}
      {section === 'ascent_settings' && (
        <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#2962FF]" />
                Settings, Permissions Governance &amp; Upgrade Centre Bridge
              </h2>
              <p className="text-slate-500 dark:text-slate-400">
                Explicit permission gates protect user privacy, automated polling, and simulation boundaries.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateScavenger('upgrades')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2962FF] text-white font-semibold rounded-md"
            >
              <Wrench className="w-3.5 h-3.5" />
              Open SCAVENGER Upgrade Centre
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { key: 'allowLocationAccess', label: 'Browser Location Access (Device GPS for Weather)' },
              { key: 'allowWeatherPolling', label: 'Open-Meteo Weather & Air Quality Polling' },
              { key: 'allowGlobalFeedPolling', label: 'Global News & Cyber Feed Polling' },
              { key: 'allowMarketFeedPolling', label: 'Market OHLCV Feed Polling (Yahoo Finance Proxy)' },
              { key: 'allowAutonomousSimulation', label: 'Authorize Autonomous Simulation Mode' },
              { key: 'quietHoursEnabled', label: 'Quiet Hours Filter (Critical Official Safety Warnings Always Bypass)' },
            ].map((perm) => {
              const checked = Boolean((state.permissions as any)[perm.key]);
              return (
                <label
                  key={perm.key}
                  className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">{perm.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={async (e) => {
                      const res = await updateAscentPermissionsApi({ [perm.key]: e.target.checked });
                      applyState(res.state);
                    }}
                  />
                </label>
              );
            })}
          </div>

          <div className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#089981]" />
                Simulation-Only Safety Guarantee &amp; API Credentials
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Live real-money brokerage execution is permanently disabled. Guardian full-text searches check <code>GUARDIAN_API_KEY</code> in server secrets.
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleBackupSnapshot()}
              className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-semibold hover:border-[#2962FF]"
            >
              Write Verified Backup
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

function panelTitle(id: string): string {
  const map: Record<string, string> = {
    ecosystem_architecture: 'Connected Ecosystem Architecture (Cohera View)',
    active_alerts: 'Active Priority Alerts',
    trading_summary: 'Trading Intelligence Summary (Sim Only)',
    weather_env_summary: 'Weather & Environmental Telemetry',
    global_summary: 'Global Intelligence & Multi-Agent Engine',
    recommendations_summary: 'Recommendation Centre & Adaptive Review',
    capability_health: 'Transparent Capability Implementation Ledger',
  };
  return map[id] || id;
}

const EcosystemArchitectureDiagram: React.FC<{ onSelectSection: (s: AscentSectionKey) => void }> = ({
  onSelectSection,
}) => (
  <div className="space-y-3">
    <svg viewBox="0 0 820 190" className="w-full h-44 select-none" role="img" aria-label="ASCENT Connected Ecosystem Architecture">
      <defs>
        <marker id="ascArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
        </marker>
      </defs>
      {/* Connectors */}
      <line x1="185" y1="95" x2="240" y2="35" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="185" y1="95" x2="240" y2="75" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="185" y1="95" x2="240" y2="115" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="185" y1="95" x2="240" y2="155" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />

      <line x1="425" y1="35" x2="495" y2="95" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="425" y1="75" x2="495" y2="95" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="425" y1="115" x2="495" y2="95" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="425" y1="155" x2="495" y2="95" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />

      <line x1="650" y1="95" x2="690" y2="55" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />
      <line x1="650" y1="95" x2="690" y2="135" stroke="#64748B" strokeWidth="1.4" markerEnd="url(#ascArrow)" />

      {/* Node 1: Shared Core */}
      <g onClick={() => onSelectSection('ascent_settings')} className="cursor-pointer">
        <rect x="12" y="45" width="173" height="100" rx="10" fill="#2962FF" fillOpacity="0.1" stroke="#2962FF" />
        <text x="26" y="76" fontSize="11" fontWeight="700" className="fill-slate-900 dark:fill-white">SCAVENGER Core</text>
        <text x="26" y="95" fontSize="10" className="fill-slate-600 dark:fill-slate-300">Evidence · Storage · Audit</text>
        <text x="26" y="112" fontSize="10" className="fill-slate-600 dark:fill-slate-300">Archive &amp; Clean Slate</text>
        <text x="26" y="129" fontSize="10" className="fill-[#2962FF]">Permissions &amp; Vault</text>
      </g>

      {/* Node 2: Specialist Modules */}
      {[
        { y: 18, title: 'Trading + Strategy Lab', sec: 'trading' as AscentSectionKey, col: '#2962FF' },
        { y: 58, title: 'Independent Risk Desk', sec: 'trading_desk' as AscentSectionKey, col: '#089981' },
        { y: 98, title: 'Weather & Hazards', sec: 'weather' as AscentSectionKey, col: '#D97706' },
        { y: 138, title: 'Global 6-Sector Monitor', sec: 'global_monitor' as AscentSectionKey, col: '#089981' },
      ].map((m) => (
        <g key={m.sec} onClick={() => onSelectSection(m.sec)} className="cursor-pointer">
          <rect x="242" y={m.y} width="183" height="32" rx="7" fill="transparent" stroke={m.col} />
          <text x="254" y={m.y + 20} fontSize="11" fontWeight="600" className="fill-slate-900 dark:fill-white">
            {m.title}
          </text>
        </g>
      ))}

      {/* Node 3: Multi-Agent Synthesis */}
      <g onClick={() => onSelectSection('global_monitor')} className="cursor-pointer">
        <rect x="498" y="45" width="152" height="100" rx="10" fill="#089981" fillOpacity="0.1" stroke="#089981" />
        <text x="510" y="76" fontSize="11" fontWeight="700" className="fill-slate-900 dark:fill-white">12-Agent Brief</text>
        <text x="510" y="95" fontSize="10" className="fill-slate-600 dark:fill-slate-300">Preserves Dissent</text>
        <text x="510" y="112" fontSize="10" className="fill-slate-600 dark:fill-slate-300">Flags Syndication</text>
        <text x="510" y="129" fontSize="10" className="fill-[#089981]">Multi-Source Check</text>
      </g>

      {/* Node 4: Outputs */}
      <g onClick={() => onSelectSection('alerts')} className="cursor-pointer">
        <rect x="692" y="25" width="118" height="58" rx="8" fill="transparent" stroke="#F23645" />
        <text x="704" y="50" fontSize="11" fontWeight="600" className="fill-slate-900 dark:fill-white">Alert Centre</text>
        <text x="704" y="67" fontSize="10" className="fill-slate-500">9-Point Briefs</text>
      </g>
      <g onClick={() => onSelectSection('recommendations')} className="cursor-pointer">
        <rect x="692" y="105" width="118" height="58" rx="8" fill="transparent" stroke="#D97706" />
        <text x="704" y="130" fontSize="11" fontWeight="600" className="fill-slate-900 dark:fill-white">User Authority</text>
        <text x="704" y="147" fontSize="10" className="fill-slate-500">Approve / Rollback</text>
      </g>
    </svg>
    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
      <span className="inline-flex items-center gap-1"><Cpu className="w-3.5 h-3.5 text-[#2962FF]" /> Modular Core Isolation</span>
      <span className="inline-flex items-center gap-1"><Database className="w-3.5 h-3.5 text-[#089981]" /> Atomic Vault + Backups</span>
      <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-[#D97706]" /> Evidence Before Conclusions</span>
    </div>
  </div>
);

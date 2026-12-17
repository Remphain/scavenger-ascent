import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type {
  AscentEcosystemState,
  AscentSectionKey,
  BacktestConfig,
  BacktestReport,
  MarketStructureAnalysis,
  OhlcvBar,
  SimulationMode,
  TradingStrategyType,
  TradingTimeframe,
} from '../types/ascent.ts';
import {
  closeAscentPositionApi,
  executeAscentSimulatedTradeApi,
  fetchAscentMarketApi,
  importAscentMarketCsvApi,
  runAscentBacktestApi,
  setAscentSimulationModeApi,
  updateAscentRiskConfigApi,
} from '../lib/api.ts';

interface Props {
  state: AscentEcosystemState;
  activeSection: Extract<AscentSectionKey, 'trading' | 'strategy_lab' | 'trading_desk'>;
  onStateChange: (next: AscentEcosystemState) => void;
  onNavigateSection: (sec: AscentSectionKey) => void;
}

const TIMEFRAMES: TradingTimeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

const STRATEGIES: Array<{ id: TradingStrategyType; label: string; group: 'Classical' | 'ICT' }> = [
  { id: 'trend_following', label: 'Trend Following (MA Alignment)', group: 'Classical' },
  { id: 'breakout', label: 'Range Breakout', group: 'Classical' },
  { id: 'mean_reversion', label: 'Mean Reversion', group: 'Classical' },
  { id: 'momentum', label: 'Momentum Impulse', group: 'Classical' },
  { id: 'ict_bos_choch', label: 'ICT BOS / CHOCH Structure Shift', group: 'ICT' },
  { id: 'ict_fvg', label: 'ICT Fair Value Gap (FVG)', group: 'ICT' },
  { id: 'ict_order_block', label: 'ICT Order Block (OB)', group: 'ICT' },
  { id: 'ict_liquidity_sweep', label: 'ICT Liquidity Sweep / Stop Hunt', group: 'ICT' },
  { id: 'ict_eqh_eql', label: 'ICT Equal Highs / Equal Lows (EQH/EQL)', group: 'ICT' },
  { id: 'ict_premium_discount', label: 'ICT Premium / Discount Equilibrium', group: 'ICT' },
  { id: 'ict_smt_divergence', label: 'ICT SMT Divergence', group: 'ICT' },
  { id: 'ict_market_maker', label: 'ICT Market Maker Model', group: 'ICT' },
];

function computeClientStructure(bars: OhlcvBar[], instrument: string, timeframe: TradingTimeframe): MarketStructureAnalysis | null {
  if (!bars || bars.length < 20) return null;
  const recent = bars.slice(-120);
  const last = recent[recent.length - 1];
  let trSum = 0;
  for (let i = Math.max(1, recent.length - 14); i < recent.length; i++) {
    const c = recent[i];
    const p = recent[i - 1];
    trSum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  const atr = trSum / Math.min(14, Math.max(1, recent.length - 1));
  const volPct = last.close > 0 ? (atr / last.close) * 100 : 0;
  const sma20 = recent.slice(-20).reduce((s, b) => s + b.close, 0) / 20;
  const sma50 = recent.slice(-Math.min(50, recent.length)).reduce((s, b) => s + b.close, 0) / Math.min(50, recent.length);
  const bias: 'bullish' | 'bearish' | 'neutral' =
    last.close > sma20 && sma20 >= sma50 ? 'bullish' : last.close < sma20 && sma20 <= sma50 ? 'bearish' : 'neutral';
  const hi = Math.max(...recent.slice(-40).map((b) => b.high));
  const lo = Math.min(...recent.slice(-40).map((b) => b.low));
  const eq = (hi + lo) / 2;
  const rangePos = hi > lo ? ((last.close - lo) / (hi - lo)) * 100 : 50;
  return {
    instrument,
    timeframe,
    barCount: bars.length,
    lastClose: last.close,
    bias,
    regime: volPct > 2.5 ? 'high_volatility' : bias === 'neutral' ? 'ranging' : 'trending',
    session: 'London-NY Overlap',
    atr: Number(atr.toFixed(4)),
    volatilityPct: Number(volPct.toFixed(3)),
    momentumScore: Number((((last.close - sma20) / (sma20 || 1)) * 100).toFixed(2)),
    equilibriumPrice: Number(eq.toFixed(4)),
    rangePositionPct: Number(rangePos.toFixed(1)),
    zone: rangePos > 55 ? 'premium' : rangePos < 45 ? 'discount' : 'equilibrium',
    events: [],
    smtDivergence: null,
    noTradeRecommended: volPct > 4.5,
    noTradeReason: volPct > 4.5 ? 'Volatility exceeds safety cap.' : undefined,
  };
}

export const AscentTradingSuite: React.FC<Props> = ({
  state,
  activeSection,
  onStateChange,
  onNavigateSection,
}) => {
  const [instrument, setInstrument] = useState(state.activeInstrument || 'XAUUSD');
  const [timeframe, setTimeframe] = useState<TradingTimeframe>(state.activeTimeframe || '1h');
  const [liveStructure, setLiveStructure] = useState<MarketStructureAnalysis | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // CSV Importer
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Strategy Lab Config
  const [labStrategy, setLabStrategy] = useState<TradingStrategyType>('ict_bos_choch');
  const [labRiskPct, setLabRiskPct] = useState(1.0);
  const [labRr, setLabRr] = useState(2.0);
  const [labSpread, setLabSpread] = useState(2.0);
  const [labSlippage, setLabSlippage] = useState(1.0);
  const [labRatio, setLabRatio] = useState(0.7);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  // Simulated Trade Submission Form
  const [tradeAccountId, setTradeAccountId] = useState(state.accounts[0]?.id || 'sim_core_desk');
  const [tradeDir, setTradeDir] = useState<'long' | 'short'>('long');
  const [tradeEntry, setTradeEntry] = useState('');
  const [tradeSl, setTradeSl] = useState('');
  const [tradeTp, setTradeTp] = useState('');
  const [tradeInvalidation, setTradeInvalidation] = useState('4H BOS structural low invalidated');
  const [tradeRiskPct, setTradeRiskPct] = useState(1.0);
  const [tradeRationale, setTradeRationale] = useState(
    'Confluence between multi-timeframe market structure, discount/premium equilibrium, and documented session liquidity sweep.'
  );
  const [closePrices, setClosePrices] = useState<Record<string, string>>({});

  // Risk Config Draft
  const [riskDraft, setRiskDraft] = useState(state.riskConfig);

  const feed = state.marketFeeds[instrument];
  const bars = feed?.bars || [];
  const activeStructure = useMemo(
    () =>
      liveStructure && liveStructure.instrument === instrument
        ? liveStructure
        : computeClientStructure(bars, instrument, timeframe),
    [liveStructure, bars, instrument, timeframe]
  );

  const activeReport: BacktestReport | undefined =
    state.backtests.find((b) => b.id === selectedReportId) || state.backtests[0];

  const handleFetchMarket = async (sym = instrument, tf = timeframe) => {
    setBusy('market');
    setErr(null);
    setMsg(null);
    try {
      const res = await fetchAscentMarketApi(sym, tf);
      setLiveStructure(res.structure);
      onStateChange(res.state);
      if (res.feed.bars.length) {
        const last = res.feed.bars[res.feed.bars.length - 1];
        setTradeEntry(String(last.close));
        const dist = Math.max(last.close * 0.005, res.structure.atr || last.close * 0.004);
        setTradeSl(String(Number((tradeDir === 'long' ? last.close - dist : last.close + dist).toFixed(2))));
        setTradeTp(String(Number((tradeDir === 'long' ? last.close + dist * 2 : last.close - dist * 2).toFixed(2))));
      }
      setMsg(
        res.feed.status === 'live'
          ? `Loaded ${res.feed.bars.length} ${tf} OHLCV bars for ${sym} (${res.feed.provider}).`
          : res.feed.error || `Feed status: ${res.feed.status}`
      );
    } catch (e: any) {
      setErr(e?.message || 'Market feed request failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleImportCsv = async () => {
    setBusy('csv');
    setErr(null);
    setMsg(null);
    try {
      const res = await importAscentMarketCsvApi({ instrument, timeframe, csv: csvText });
      setLiveStructure(res.structure);
      onStateChange(res.state);
      setShowCsv(false);
      setMsg(`Imported ${res.feed.bars.length} historical OHLCV bars for ${instrument} (${timeframe}).`);
    } catch (e: any) {
      setErr(e?.message || 'CSV import failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleSetMode = async (mode: SimulationMode) => {
    setBusy('mode');
    setErr(null);
    try {
      const res = await setAscentSimulationModeApi(mode);
      onStateChange(res.state);
      setMsg(`Simulation mode set to "${mode}" (simulation-only; live brokerage remains disabled).`);
    } catch (e: any) {
      setErr(e?.message || 'Could not change simulation mode.');
    } finally {
      setBusy(null);
    }
  };

  const handleRunBacktest = async () => {
    setBusy('backtest');
    setErr(null);
    setMsg(null);
    try {
      const cfg: BacktestConfig = {
        instrument,
        timeframe,
        strategy: labStrategy,
        riskPerTradePct: labRiskPct,
        rewardToRiskTarget: labRr,
        spreadBps: labSpread,
        slippageBps: labSlippage,
        inSampleRatio: labRatio,
      };
      const res = await runAscentBacktestApi(cfg);
      setSelectedReportId(res.report.id);
      onStateChange(res.state);
      setMsg(res.report.verdictSummary);
    } catch (e: any) {
      setErr(e?.message || 'Backtest failed. Ensure at least 40 OHLCV bars are loaded first.');
    } finally {
      setBusy(null);
    }
  };

  const handleExecuteSimOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('order');
    setErr(null);
    setMsg(null);
    try {
      const entry = Number(tradeEntry || activeStructure?.lastClose || 0);
      const sl = Number(tradeSl);
      const tp = Number(tradeTp);
      const res = await executeAscentSimulatedTradeApi({
        accountId: tradeAccountId,
        instrument,
        timeframe,
        strategy: labStrategy,
        direction: tradeDir,
        entryPrice: entry,
        stopLoss: sl,
        takeProfit: tp,
        invalidationCondition: tradeInvalidation,
        riskPct: tradeRiskPct,
        rationale: tradeRationale,
        supportingEvidence: [
          `Structure bias: ${activeStructure?.bias || 'neutral'} (${activeStructure?.zone || 'equilibrium'})`,
          `Volatility: ${activeStructure?.volatilityPct ?? 0}% ATR`,
        ],
        contradictoryEvidence: activeStructure?.noTradeReason ? [activeStructure.noTradeReason] : [],
      });
      onStateChange(res.state);
      if (res.decision.riskDecision === 'approved') {
        setMsg(`Simulated ${tradeDir.toUpperCase()} position opened on ${instrument} (${res.riskEvent.reason}).`);
      } else {
        setErr(`Risk Gate ${res.decision.riskDecision.toUpperCase()}: ${res.decision.riskReason}`);
      }
    } catch (e: any) {
      setErr(e?.message || 'Order evaluation failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleClosePosition = async (posId: string, fallbackPrice: number) => {
    setBusy(`close_${posId}`);
    setErr(null);
    try {
      const exitPrice = Number(closePrices[posId] || fallbackPrice);
      const res = await closeAscentPositionApi(posId, exitPrice);
      onStateChange(res.state);
      setMsg(
        `Closed simulated ${res.position.instrument} position at ${exitPrice} (PnL: $${res.position.pnlUsd}).`
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to close position.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveRisk = async (override?: Partial<typeof riskDraft>) => {
    setBusy('risk');
    setErr(null);
    try {
      const nextPatch = override ? { ...riskDraft, ...override } : riskDraft;
      const res = await updateAscentRiskConfigApi(nextPatch);
      setRiskDraft(res.state.riskConfig);
      onStateChange(res.state);
      setMsg('Independent Risk Intelligence limits saved.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to update risk configuration.');
    } finally {
      setBusy(null);
    }
  };

  // Portfolio Combined Exposure & Correlations
  const openPositions = state.positions.filter((p) => p.status === 'open');
  const totalEquity = state.accounts.reduce((s, a) => s + a.equityUsd, 0);
  const totalRiskOpenPct = openPositions.reduce((s, p) => s + p.riskPct, 0);

  return (
    <div className="space-y-5">
      {/* Shared Trading Sub-Bar */}
      <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {state.instruments.map((inst) => (
            <button
              key={inst.symbol}
              type="button"
              onClick={() => {
                setInstrument(inst.symbol);
                setLiveStructure(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                instrument === inst.symbol
                  ? 'bg-[#2962FF] text-white border-[#2962FF]'
                  : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300 hover:border-[#2962FF]'
              }`}
            >
              {inst.symbol}
            </button>
          ))}
          <select
            aria-label="Select timeframe"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as TradingTimeframe)}
            className="px-2.5 py-1.5 text-xs font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
          >
            {TIMEFRAMES.map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy === 'market'}
            onClick={() => void handleFetchMarket()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#089981] text-white rounded-md hover:opacity-90 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy === 'market' ? 'animate-spin' : ''}`} />
            {busy === 'market' ? 'Fetching Feed...' : 'Fetch Live OHLCV'}
          </button>
          <button
            type="button"
            onClick={() => setShowCsv((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:border-[#2962FF]"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV/JSON
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400 mr-1">Mode (Sim Only):</span>
          {(['analyst', 'supervised', 'autonomous'] as SimulationMode[]).map((m) => (
            <button
              key={m}
              type="button"
              disabled={busy === 'mode'}
              onClick={() => void handleSetMode(m)}
              className={`px-2.5 py-1 rounded capitalize font-medium border ${
                state.simulationMode === m
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}
      {err && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 flex items-center justify-between gap-2">
          <span>{err}</span>
          <button type="button" onClick={() => setErr(null)} className="underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {showCsv && (
        <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2.5 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white">
            Import Offline Historical OHLCV CSV for {instrument} ({timeframe})
          </div>
          <p className="text-slate-500 dark:text-slate-400">
            Format: <code>timestamp,open,high,low,close,volume</code> (one bar per line, minimum 5 rows; 40+ recommended for backtests).
          </p>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="2026-12-01T08:00:00Z,2640.5,2646.2,2638.0,2644.1,1200"
            className="w-full p-2.5 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCsv(false)}
              className="px-3 py-1.5 border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!csvText.trim() || busy === 'csv'}
              onClick={() => void handleImportCsv()}
              className="px-4 py-1.5 bg-[#2962FF] text-white font-semibold rounded-md disabled:opacity-50"
            >
              Load Historical Bars
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: TRADING INTELLIGENCE */}
      {activeSection === 'trading' && (
        <div className="space-y-5">
          {/* Interactive OHLCV Chart + Structure Markers */}
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {instrument} · {timeframe.toUpperCase()} Market Structure &amp; Liquidity Telemetry
                </h2>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {feed
                    ? `${feed.provider} · ${bars.length} bars · Updated ${new Date(feed.retrievedAt).toLocaleString()}`
                    : 'No OHLCV dataset loaded yet — click Fetch Live OHLCV or Import CSV/JSON.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('strategy_lab')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:border-[#2962FF]"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#2962FF]" />
                Test in Strategy Lab
              </button>
            </div>

            {activeStructure?.noTradeRecommended && (
              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  <strong>NO-TRADE CONDITION ACTIVE:</strong> {activeStructure.noTradeReason}
                </span>
              </div>
            )}

            {bars.length > 0 ? (
              <CandlestickChart bars={bars.slice(-60)} equilibrium={activeStructure?.equilibriumPrice} />
            ) : (
              <div className="h-48 rounded-lg border border-dashed border-[#E2E8F0] dark:border-[#2A2E39] flex flex-col items-center justify-center text-xs text-slate-500 dark:text-slate-400 gap-2">
                <BarChart3 className="w-6 h-6 text-slate-400" />
                <span>Awaiting live feed or CSV historical import for {instrument}. Never invents synthetic price data.</span>
              </div>
            )}

            {activeStructure && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
                <MetricTile label="Last Close" value={String(activeStructure.lastClose)} />
                <MetricTile
                  label="Bias"
                  value={activeStructure.bias.toUpperCase()}
                  tone={activeStructure.bias === 'bullish' ? 'ok' : activeStructure.bias === 'bearish' ? 'bad' : 'neutral'}
                />
                <MetricTile label="Regime" value={activeStructure.regime.replace('_', ' ')} />
                <MetricTile label="Session" value={activeStructure.session} />
                <MetricTile label="ATR (14)" value={`${activeStructure.atr} (${activeStructure.volatilityPct}%)`} />
                <MetricTile label="Range Zone" value={`${activeStructure.zone} (${activeStructure.rangePositionPct}%)`} />
                <MetricTile label="Equilibrium 50%" value={String(activeStructure.equilibriumPrice)} />
              </div>
            )}

            {activeStructure?.smtDivergence && (
              <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  SMT Divergence ({activeStructure.smtDivergence.pairedInstrument}):{' '}
                </span>
                <span className="text-slate-600 dark:text-slate-300">{activeStructure.smtDivergence.detail}</span>
              </div>
            )}

            {activeStructure && activeStructure.events.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {activeStructure.events.map((ev, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {ev.type.replace('_', ' ')} ({ev.direction})
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{ev.detail}</div>
                    </div>
                    <span className="font-mono-tabular text-slate-700 dark:text-slate-300 shrink-0">
                      {ev.price}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Trading Decision Records (18-Field Ledger) */}
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Traceable Trading Decision Records ({state.decisions.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Separates observation, interpretation, prediction, mandatory invalidation, and Independent Risk outcome.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('trading_desk')}
                className="text-xs font-semibold text-[#2962FF] hover:underline"
              >
                Open Trading Desk &amp; Risk Gate -&gt;
              </button>
            </div>

            {state.decisions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                No simulated decision records recorded yet. Evaluate a setup in the Trading Desk to log a full 18-field record.
              </p>
            ) : (
              <div className="space-y-2.5">
                {state.decisions.slice(0, 12).map((d) => (
                  <div
                    key={d.id}
                    className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {d.instrument} · {d.timeframe} · {d.strategyApplied.replace(/_/g, ' ')}
                      </div>
                      <div className="font-mono-tabular flex items-center gap-2">
                        <span
                          className={
                            d.riskDecision === 'approved'
                              ? 'text-[#089981] font-semibold'
                              : 'text-[#F23645] font-semibold'
                          }
                        >
                          {d.riskDecision.toUpperCase()}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {new Date(d.dateTime).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-slate-600 dark:text-slate-300">
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Observation: </span>
                        {d.observation}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Invalidation: </span>
                        {d.invalidationCondition}
                      </div>
                      <div className="font-mono-tabular">
                        Entry: {d.proposedEntry ?? '—'} · SL: {d.stopLoss ?? '—'} · TP: {d.takeProfit ?? '—'} · R:R {d.rewardToRisk}:1
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Risk Engine Note: {d.riskReason} · Mode: {d.simulationMode} · Outcome: {d.subsequentOutcome}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 3: STRATEGY LABORATORY */}
      {activeSection === 'strategy_lab' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#2962FF]" />
                Strategy Laboratory — Backtesting, Walk-Forward &amp; Monte Carlo Stress Testing
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tests Classical and ICT methodologies across loaded OHLCV history ({bars.length} bars loaded for {instrument}) with explicit slippage, spread costs, In-Sample vs Out-of-Sample splits, and overfitting detection.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
              <div className="lg:col-span-2">
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Methodology (Classical &amp; ICT)</label>
                <select
                  value={labStrategy}
                  onChange={(e) => setLabStrategy(e.target.value as TradingStrategyType)}
                  className="w-full px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                >
                  {STRATEGIES.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.group}] {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Risk / Trade (%)</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.1"
                  max="5"
                  value={labRiskPct}
                  onChange={(e) => setLabRiskPct(Number(e.target.value))}
                  className="w-full px-2.5 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Target R:R</label>
                <input
                  type="number"
                  step="0.25"
                  min="1"
                  max="6"
                  value={labRr}
                  onChange={(e) => setLabRr(Number(e.target.value))}
                  className="w-full px-2.5 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                />
              </div>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Spread + Slip (bps)</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0"
                    value={labSpread}
                    onChange={(e) => setLabSpread(Number(e.target.value))}
                    className="w-1/2 px-2 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                  <input
                    type="number"
                    min="0"
                    value={labSlippage}
                    onChange={(e) => setLabSlippage(Number(e.target.value))}
                    className="w-1/2 px-2 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={busy === 'backtest'}
                  onClick={() => void handleRunBacktest()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#2962FF] text-white font-semibold rounded-md hover:opacity-95 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {busy === 'backtest' ? 'Running...' : 'Run Lab Suite'}
                </button>
              </div>
            </div>
          </section>

          {activeReport && (
            <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Backtest Report: {activeReport.config.instrument} · {activeReport.config.timeframe} ·{' '}
                    {activeReport.config.strategy.replace(/_/g, ' ')}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {activeReport.barCount} bars ({activeReport.dataSource}) · Overfitting Risk:{' '}
                    <strong className={activeReport.overfittingRisk === 'high' ? 'text-[#F23645]' : 'text-[#089981]'}>
                      {activeReport.overfittingRisk.toUpperCase()}
                    </strong>
                  </div>
                </div>
                {state.backtests.length > 1 && (
                  <select
                    aria-label="Select saved backtest report"
                    value={activeReport.id}
                    onChange={(e) => setSelectedReportId(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  >
                    {state.backtests.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.config.instrument} · {b.config.strategy} ({new Date(b.executedAt).toLocaleTimeString()})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {activeReport.noTradeVerdict && (
                <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>NO-TRADE VERDICT:</strong> {activeReport.verdictSummary}
                  </span>
                </div>
              )}

              {/* Overall vs In-Sample vs Out-of-Sample Matrix */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono-tabular">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 dark:text-slate-400 text-left">
                      <th className="py-2 pr-3 font-sans">Segment</th>
                      <th className="py-2 px-3">Trades</th>
                      <th className="py-2 px-3">Win Rate</th>
                      <th className="py-2 px-3">Expectancy</th>
                      <th className="py-2 px-3">Profit Factor</th>
                      <th className="py-2 px-3">Max DD</th>
                      <th className="py-2 px-3">Recovery</th>
                      <th className="py-2 pl-3">Net Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                    {[
                      { label: 'Overall', m: activeReport.overall },
                      { label: `In-Sample (${Math.round(labRatio * 100)}%)`, m: activeReport.inSample },
                      { label: `Out-of-Sample (${Math.round((1 - labRatio) * 100)}%)`, m: activeReport.outOfSample },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 pr-3 font-sans font-semibold text-slate-900 dark:text-white">{row.label}</td>
                        <td className="py-2 px-3">{row.m.trades}</td>
                        <td className="py-2 px-3">{row.m.winRatePct}%</td>
                        <td className={`py-2 px-3 ${row.m.expectancyR >= 0 ? 'text-[#089981]' : 'text-[#F23645]'}`}>
                          {row.m.expectancyR}R
                        </td>
                        <td className="py-2 px-3">{row.m.profitFactor}</td>
                        <td className="py-2 px-3 text-[#F23645]">{row.m.maxDrawdownPct}%</td>
                        <td className="py-2 px-3">{row.m.recoveryFactor}</td>
                        <td className={`py-2 pl-3 font-semibold ${row.m.netReturnPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'}`}>
                          {row.m.netReturnPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                {/* Walk-Forward Windows */}
                <div className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">3-Fold Walk-Forward Stability</div>
                  {activeReport.walkForwardWindows.map((w) => (
                    <div key={w.window} className="flex justify-between font-mono-tabular">
                      <span>{w.window} ({w.trades}t)</span>
                      <span className={w.expectancyR >= 0 ? 'text-[#089981]' : 'text-[#F23645]'}>
                        {w.expectancyR}R · DD {w.maxDrawdownPct}%
                      </span>
                    </div>
                  ))}
                </div>

                {/* Monte Carlo Simulation */}
                <div className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Monte Carlo ({activeReport.monteCarlo.iterations} Resamples)
                  </div>
                  <div className="flex justify-between font-mono-tabular">
                    <span>Median Return</span>
                    <span>{activeReport.monteCarlo.medianReturnPct}%</span>
                  </div>
                  <div className="flex justify-between font-mono-tabular">
                    <span>P5–P95 Drawdown</span>
                    <span>{activeReport.monteCarlo.p5DrawdownPct}% – {activeReport.monteCarlo.p95DrawdownPct}%</span>
                  </div>
                  <div className="flex justify-between font-mono-tabular">
                    <span>Risk of &ge;20% Drawdown</span>
                    <span className="text-[#F23645]">{activeReport.monteCarlo.riskOf20PctDrawdownPct}%</span>
                  </div>
                </div>

                {/* Parameter Sensitivity + Overfit Notes */}
                <div className="p-3.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">Parameter Sensitivity &amp; Notes</div>
                  {activeReport.sensitivity.map((s) => (
                    <div key={s.label} className="flex justify-between font-mono-tabular">
                      <span>{s.label}</span>
                      <span>PF {s.profitFactor} · {s.netReturnPct}%</span>
                    </div>
                  ))}
                  {activeReport.overfittingNotes.map((n, i) => (
                    <div key={i} className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
                      • {n}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SECTION 4: TRADING DESK + INDEPENDENT RISK INTELLIGENCE */}
      {activeSection === 'trading_desk' && (
        <div className="space-y-5">
          {/* Simulated Multi-Account Portfolios + Exposure Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {state.accounts.map((acct) => {
              const dd = acct.peakEquityUsd > 0 ? ((acct.peakEquityUsd - acct.equityUsd) / acct.peakEquityUsd) * 100 : 0;
              return (
                <div
                  key={acct.id}
                  className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{acct.name}</span>
                    <span className="font-mono-tabular uppercase text-[11px] text-[#2962FF]">{acct.mode}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                    <div>
                      <div className="text-[11px] text-slate-500">Equity</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        ${acct.equityUsd.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Daily PnL / DD</div>
                      <div className={`text-sm font-semibold ${acct.dailyPnlUsd >= 0 ? 'text-[#089981]' : 'text-[#F23645]'}`}>
                        ${acct.dailyPnlUsd.toFixed(2)} ({dd.toFixed(2)}%)
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Consecutive Losses: <strong className="font-mono-tabular">{acct.consecutiveLosses}</strong> · Allocations:{' '}
                    {acct.allocations.map((a) => `${a.strategy.replace('ict_', '')} ${a.weightPct}%`).join(' · ')}
                  </div>
                </div>
              );
            })}

            {/* Combined Portfolio Exposure & Correlation */}
            <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2.5 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#089981]" />
                Combined Portfolio Exposure
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono-tabular">
                <div>
                  <div className="text-[11px] text-slate-500">Aggregate Sim Equity</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">${totalEquity.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Open Risk vs Cap</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {totalRiskOpenPct.toFixed(2)}% / {state.riskConfig.maxTotalExposurePct}%
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Open Positions: {openPositions.length} · Correlated Links: XAUUSD&lt;-&gt;NAS100, NAS100&lt;-&gt;US30, GER30&lt;-&gt;NAS100
              </div>
            </div>
          </div>

          {/* Independent Risk Intelligence & Emergency Shutdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-5 p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#089981]" />
                  Independent Risk Intelligence
                </h3>
                <button
                  type="button"
                  onClick={() => void handleSaveRisk({ emergencyShutdown: !state.riskConfig.emergencyShutdown })}
                  className={`px-3 py-1.5 rounded-md font-semibold ${
                    state.riskConfig.emergencyShutdown
                      ? 'bg-red-600 text-white'
                      : 'border border-red-400 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                  }`}
                >
                  {state.riskConfig.emergencyShutdown ? 'SHUTDOWN ACTIVE (Clear)' : 'Emergency Shutdown'}
                </button>
              </div>

              <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <div>• Loss-Recovery / Martingale Sizing: <strong>Permanently Forbidden</strong></div>
                <div>• Live Real-Money Brokerage Execution: <strong>Disabled (Simulation-Only v1)</strong></div>
                <div>• Mandatory Stop-Loss &amp; Invalidation Condition: <strong>Enforced on every order</strong></div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <RiskField
                  label="Max Risk / Trade (%)"
                  value={riskDraft.maxRiskPerTradePct}
                  onChange={(v) => setRiskDraft((r) => ({ ...r, maxRiskPerTradePct: v }))}
                />
                <RiskField
                  label="Max Daily Loss (%)"
                  value={riskDraft.maxDailyLossPct}
                  onChange={(v) => setRiskDraft((r) => ({ ...r, maxDailyLossPct: v }))}
                />
                <RiskField
                  label="Max Drawdown (%)"
                  value={riskDraft.maxDrawdownPct}
                  onChange={(v) => setRiskDraft((r) => ({ ...r, maxDrawdownPct: v }))}
                />
                <RiskField
                  label="Max Total Exposure (%)"
                  value={riskDraft.maxTotalExposurePct}
                  onChange={(v) => setRiskDraft((r) => ({ ...r, maxTotalExposurePct: v }))}
                />
                <RiskField
                  label="Max Correlated Trades"
                  value={riskDraft.maxCorrelatedPositions}
                  onChange={(v) => setRiskDraft((r) => ({ ...r, maxCorrelatedPositions: v }))}
                />
                <RiskField
                  label="Max Consecutive Losses"
                  value={riskDraft.maxConsecutiveLosses}
                  onChange={(v) => setRiskDraft((r) => ({ ...r, maxConsecutiveLosses: v }))}
                />
              </div>

              <button
                type="button"
                disabled={busy === 'risk'}
                onClick={() => void handleSaveRisk()}
                className="w-full py-2 bg-[#2962FF] text-white font-semibold rounded-md hover:opacity-95 disabled:opacity-50"
              >
                Save Hard Risk Limits
              </button>
            </section>

            {/* Simulated Order Evaluator + Open Positions */}
            <section className="lg:col-span-7 p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Evaluate &amp; Execute Simulated Order ({state.simulationMode.toUpperCase()} Mode)
              </h3>
              <form onSubmit={handleExecuteSimOrder} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-500 mb-1">Account</label>
                  <select
                    value={tradeAccountId}
                    onChange={(e) => setTradeAccountId(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  >
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Direction &amp; Risk %</label>
                  <div className="flex gap-1.5">
                    <select
                      value={tradeDir}
                      onChange={(e) => setTradeDir(e.target.value as 'long' | 'short')}
                      className="w-1/2 px-2 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                    >
                      <option value="long">Long</option>
                      <option value="short">Short</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      value={tradeRiskPct}
                      onChange={(e) => setTradeRiskPct(Number(e.target.value))}
                      className="w-1/2 px-2 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Strategy</label>
                  <select
                    value={labStrategy}
                    onChange={(e) => setLabStrategy(e.target.value as TradingStrategyType)}
                    className="w-full px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  >
                    {STRATEGIES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Entry Price</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={tradeEntry}
                    onChange={(e) => setTradeEntry(e.target.value)}
                    placeholder={String(activeStructure?.lastClose || '2650.00')}
                    className="w-full px-2.5 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Mandatory Stop-Loss</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={tradeSl}
                    onChange={(e) => setTradeSl(e.target.value)}
                    placeholder="2638.00"
                    className="w-full px-2.5 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Take-Profit Target</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={tradeTp}
                    onChange={(e) => setTradeTp(e.target.value)}
                    placeholder="2674.00"
                    className="w-full px-2.5 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-500 mb-1">Mandatory Invalidation Condition</label>
                  <input
                    required
                    value={tradeInvalidation}
                    onChange={(e) => setTradeInvalidation(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={busy === 'order'}
                    className="w-full py-2 bg-[#089981] text-white font-semibold rounded-md hover:opacity-95 disabled:opacity-50"
                  >
                    {busy === 'order' ? 'Evaluating...' : 'Submit Simulated Order'}
                  </button>
                </div>
                <div className="sm:col-span-3">
                  <input
                    value={tradeRationale}
                    onChange={(e) => setTradeRationale(e.target.value)}
                    placeholder="Evidence rationale & structure notes..."
                    className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                  />
                </div>
              </form>

              {/* Open Positions List */}
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#2A2E39]">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Simulated Positions ({state.positions.length} total · {openPositions.length} open)
                </div>
                {state.positions.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">No simulated positions yet.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {state.positions.slice(0, 15).map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            {p.direction === 'long' ? (
                              <TrendingUp className="w-3.5 h-3.5 text-[#089981]" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5 text-[#F23645]" />
                            )}
                            {p.instrument} · {p.direction.toUpperCase()} · {p.status.toUpperCase()}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">
                            Entry {p.entryPrice} · SL {p.stopLoss} · TP {p.takeProfit} · Risk {p.riskPct}%
                            {p.pnlUsd !== undefined ? ` · Realized $${p.pnlUsd}` : ''}
                          </div>
                        </div>
                        {p.status === 'open' ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              step="any"
                              placeholder={String(activeStructure?.lastClose || p.takeProfit)}
                              value={closePrices[p.id] || ''}
                              onChange={(e) => setClosePrices((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              className="w-24 px-2 py-1 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded"
                            />
                            <button
                              type="button"
                              onClick={() => void handleClosePosition(p.id, activeStructure?.lastClose || p.takeProfit)}
                              className="px-2.5 py-1 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded font-medium"
                            >
                              Close Sim
                            </button>
                          </div>
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Risk Event Audit Log */}
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-2 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white">
              Independent Risk Decision Log ({state.riskEvents.length})
            </div>
            {state.riskEvents.length === 0 ? (
              <p className="text-slate-500">No risk evaluations logged yet.</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39] max-h-48 overflow-y-auto">
                {state.riskEvents.slice(0, 20).map((re) => (
                  <div key={re.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span
                        className={`font-semibold uppercase mr-2 ${
                          re.action === 'approved' ? 'text-[#089981]' : 'text-[#F23645]'
                        }`}
                      >
                        [{re.action}]
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{re.instrument}: </span>
                      <span className="text-slate-600 dark:text-slate-300">{re.reason}</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {new Date(re.at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

const MetricTile: React.FC<{ label: string; value: string; tone?: 'ok' | 'bad' | 'neutral' }> = ({
  label,
  value,
  tone = 'neutral',
}) => (
  <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39]">
    <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
    <div
      className={`font-mono-tabular font-semibold truncate ${
        tone === 'ok'
          ? 'text-[#089981]'
          : tone === 'bad'
          ? 'text-[#F23645]'
          : 'text-slate-900 dark:text-white'
      }`}
    >
      {value}
    </div>
  </div>
);

const RiskField: React.FC<{ label: string; value: number; onChange: (n: number) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <div>
    <label className="block text-slate-500 dark:text-slate-400 mb-1">{label}</label>
    <input
      type="number"
      step="0.1"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full px-2.5 py-1.5 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
    />
  </div>
);

const CandlestickChart: React.FC<{ bars: OhlcvBar[]; equilibrium?: number }> = ({ bars, equilibrium }) => {
  const w = 780;
  const h = 230;
  const padL = 16;
  const padR = 58;
  const padT = 16;
  const padB = 22;
  const highs = bars.map((b) => b.high);
  const lows = bars.map((b) => b.low);
  const maxP = Math.max(...highs);
  const minP = Math.min(...lows);
  const span = maxP - minP || 1;
  const toY = (p: number) => padT + ((maxP - p) / span) * (h - padT - padB);
  const stepX = (w - padL - padR) / Math.max(1, bars.length);
  const bodyW = Math.max(3, Math.min(10, stepX * 0.65));

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] p-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-56 select-none" role="img" aria-label="OHLCV Candlestick Chart">
        {[0, 0.25, 0.5, 0.75, 1].map((r) => {
          const price = maxP - r * span;
          const y = padT + r * (h - padT - padB);
          return (
            <g key={r}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={w - padR + 4} y={y + 3} fontSize="10" className="fill-slate-500 font-mono-tabular">
                {price.toFixed(price > 100 ? 1 : 3)}
              </text>
            </g>
          );
        })}
        {equilibrium !== undefined && equilibrium >= minP && equilibrium <= maxP && (
          <line
            x1={padL}
            y1={toY(equilibrium)}
            x2={w - padR}
            y2={toY(equilibrium)}
            stroke="#2962FF"
            strokeWidth="1.2"
            strokeDasharray="6 4"
          />
        )}
        {bars.map((b, idx) => {
          const cx = padL + idx * stepX + stepX / 2;
          const up = b.close >= b.open;
          const color = up ? '#089981' : '#F23645';
          const yO = toY(b.open);
          const yC = toY(b.close);
          const rectY = Math.min(yO, yC);
          const rectH = Math.max(1.5, Math.abs(yO - yC));
          return (
            <g key={idx}>
              <line x1={cx} y1={toY(b.high)} x2={cx} y2={toY(b.low)} stroke={color} strokeWidth="1.2" />
              <rect x={cx - bodyW / 2} y={rectY} width={bodyW} height={rectH} fill={color} rx="0.5" />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  FlaskConical,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Upload,
  XCircle,
  Zap,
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
  updateAscentPermissionsApi,
  updateAscentRiskConfigApi,
} from '../lib/api.ts';
import {
  TRADING_STRATEGY_CATALOG,
  evaluateStrategyAtBar,
  scanAllStrategies,
  type StrategyAnalysisResult,
} from '../lib/tradingStrategyEngine.ts';

interface Props {
  state: AscentEcosystemState;
  activeSection: Extract<AscentSectionKey, 'trading' | 'strategy_lab' | 'trading_desk'>;
  onStateChange: (next: AscentEcosystemState) => void;
  onNavigateSection: (sec: AscentSectionKey) => void;
}

const TIMEFRAMES: TradingTimeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

const STRATEGIES = TRADING_STRATEGY_CATALOG;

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

  // Autonomous Mode Console State
  const [autoStrategyScope, setAutoStrategyScope] = useState<'auto_all' | TradingStrategyType>('auto_all');
  const [needsAutoPermission, setNeedsAutoPermission] = useState(false);
  const [showManualInAuto, setShowManualInAuto] = useState(false);
  const [showStrategyMatrix, setShowStrategyMatrix] = useState(true);

  // Continuous Live Chart Auto-Refresh State (0 = Off, else interval seconds; defaults to 60s)
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(60);
  const [refreshCountdown, setRefreshCountdown] = useState<number>(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [oosLeaderboard, setOosLeaderboard] = useState<BacktestReport[]>([]);
  const [chartWindow, setChartWindow] = useState<60 | 120 | 260>(120);

  const feed = state.marketFeeds[`${instrument}_${timeframe}`] || state.marketFeeds[instrument];
  const bars = feed?.bars || [];
  const autoFetchedKeyRef = useRef<string>('');
  const busyRef = useRef<string | null>(null);
  busyRef.current = busy;

  const instMeta = state.instruments.find((i) => i.symbol === instrument);
  const pairedInstrument = instMeta?.correlatedPair;
  const pairedFeed = pairedInstrument
    ? state.marketFeeds[`${pairedInstrument}_${timeframe}`] || state.marketFeeds[pairedInstrument]
    : undefined;
  const pairedBars = pairedFeed?.bars;

  useEffect(() => {
    const key = `${instrument}_${timeframe}`;
    if (bars.length > 0 && feed?.timeframe === timeframe) return;
    if (autoFetchedKeyRef.current === key) return;
    if (typeof window !== 'undefined' && (window as any).__SCAV_STANDALONE__ === true) return;
    if (!state.permissions.allowMarketFeedPolling) return;
    autoFetchedKeyRef.current = key;
    void handleFetchMarket(instrument, timeframe);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instrument, timeframe, state.permissions.allowMarketFeedPolling]);
  const activeStructure = useMemo(
    () =>
      liveStructure && liveStructure.instrument === instrument
        ? liveStructure
        : computeClientStructure(bars, instrument, timeframe),
    [liveStructure, bars, instrument, timeframe]
  );

  // Live rule-based chart analysis for Autonomous Mode & Supervised Auto-Fill
  const multiScan = useMemo(
    () =>
      scanAllStrategies(bars, {
        rrTarget: labRr,
        pairedBars,
        pairedInstrument,
        instrument,
      }),
    [bars, labRr, pairedBars, pairedInstrument, instrument]
  );

  const activeStrategyAnalysis: StrategyAnalysisResult = useMemo(() => {
    if (autoStrategyScope === 'auto_all') {
      if (multiScan.bestSignal) return multiScan.bestSignal;
      const fallback = evaluateStrategyAtBar(bars, labStrategy, {
        rrTarget: labRr,
        pairedBars,
        pairedInstrument,
        instrument,
      });
      return {
        ...fallback,
        strategyLabel: 'All 12 Strategies (Confluence Scan)',
        action: 'no_trade',
        direction: null,
        rationale: multiScan.summary,
        supportingEvidence: [],
        contradictoryEvidence: [multiScan.summary],
      };
    }
    return evaluateStrategyAtBar(bars, autoStrategyScope, {
      rrTarget: labRr,
      pairedBars,
      pairedInstrument,
      instrument,
    });
  }, [autoStrategyScope, multiScan, bars, labStrategy, labRr, pairedBars, pairedInstrument, instrument]);

  const activeReport: BacktestReport | undefined =
    state.backtests.find((b) => b.id === selectedReportId) || state.backtests[0];

  const handleFetchMarket = async (sym = instrument, tf = timeframe, silent = false) => {
    if (!silent) {
      setBusy('market');
      setErr(null);
      setMsg(null);
    }
    try {
      const res = await fetchAscentMarketApi(sym, tf);
      setLiveStructure(res.structure);
      onStateChange(res.state);
      setLastRefreshedAt(new Date().toLocaleTimeString());
      if (res.feed.bars.length) {
        const last = res.feed.bars[res.feed.bars.length - 1];
        setTradeEntry(String(last.close));
        const dist = Math.max(last.close * 0.005, res.structure.atr || last.close * 0.004);
        setTradeSl(String(Number((tradeDir === 'long' ? last.close - dist : last.close + dist).toFixed(2))));
        setTradeTp(String(Number((tradeDir === 'long' ? last.close + dist * 2 : last.close - dist * 2).toFixed(2))));
      }
      if (!silent) {
        setMsg(
          res.feed.status === 'live'
            ? `Loaded ${res.feed.bars.length} ${tf} OHLCV bars for ${sym} (${res.feed.provider}).`
            : res.feed.error || `Feed status: ${res.feed.status}`
        );
      }
    } catch (e: any) {
      if (!silent) {
        setErr(e?.message || 'Market feed request failed.');
      }
    } finally {
      if (!silent) setBusy(null);
    }
  };

  // Continuous OHLCV refresh loop when enabled (also works for 24/7 synthetics in standalone mode!)
  useEffect(() => {
    if (autoRefreshSec <= 0) {
      setRefreshCountdown(0);
      return;
    }
    const isStandalone = typeof window !== 'undefined' && (window as any).__SCAV_STANDALONE__ === true;
    const isSynthetic = Boolean(instMeta?.is24x7 || instMeta?.assetClass === 'synthetic');
    if (isStandalone && !isSynthetic) {
      return;
    }
    if (!state.permissions.allowMarketFeedPolling && !isSynthetic) {
      return;
    }
    setRefreshCountdown(autoRefreshSec);
    const tick = window.setInterval(() => {
      setRefreshCountdown((prev) => {
        if (prev <= 1) {
          if (!busyRef.current) {
            void handleFetchMarket(instrument, timeframe, true);
          }
          return autoRefreshSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefreshSec, instrument, timeframe, state.permissions.allowMarketFeedPolling, instMeta?.is24x7, instMeta?.assetClass]);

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
    setNeedsAutoPermission(false);
    try {
      const res = await setAscentSimulationModeApi(mode);
      onStateChange(res.state);
      setMsg(`Simulation mode set to "${mode}" (simulation-only; live brokerage remains disabled).`);
    } catch (e: any) {
      const message = e?.message || 'Could not change simulation mode.';
      if (mode === 'autonomous' && /authorization|permission/i.test(message)) {
        setNeedsAutoPermission(true);
      }
      setErr(message);
    } finally {
      setBusy(null);
    }
  };

  const handleAuthorizeAndEnableAutonomous = async () => {
    setBusy('mode');
    setErr(null);
    try {
      await updateAscentPermissionsApi({ allowAutonomousSimulation: true });
      const res = await setAscentSimulationModeApi('autonomous');
      onStateChange(res.state);
      setNeedsAutoPermission(false);
      setMsg('Autonomous simulation authorized and enabled (paper trading only).');
    } catch (e: any) {
      setErr(e?.message || 'Could not authorize autonomous simulation mode.');
    } finally {
      setBusy(null);
    }
  };

  const handleApplyStrategyToForm = (signal?: StrategyAnalysisResult) => {
    const s =
      signal ||
      evaluateStrategyAtBar(bars, labStrategy, {
        rrTarget: labRr,
        pairedBars,
        pairedInstrument,
        instrument,
      });
    if (!s.direction) {
      setErr(`NO TRADE: ${s.rationale}`);
      return;
    }
    setTradeDir(s.direction);
    setLabStrategy(s.strategy);
    setTradeEntry(String(s.entryPrice));
    setTradeSl(String(s.stopLoss));
    setTradeTp(String(s.takeProfit));
    setTradeInvalidation(s.invalidationCondition);
    setTradeRationale(s.rationale);
    setMsg(
      `Chart analyzed (${s.strategyLabel}): ${s.action.toUpperCase()} @ ${s.entryPrice} | SL ${s.stopLoss} | TP ${s.takeProfit} (${s.rewardToRisk}:1 R:R, ${s.confidencePct}% rule match).`
    );
  };

  const handleAutonomousExecute = async () => {
    setBusy('auto_execute');
    setErr(null);
    setMsg(null);
    try {
      let currentBars = bars;
      let currentPairedBars = pairedBars;

      // Auto-fetch fresh OHLCV chart bars if none loaded yet (in server mode)
      const isStandalone = typeof window !== 'undefined' && (window as any).__SCAV_STANDALONE__ === true;
      if (currentBars.length < 25 && !isStandalone) {
        const fetched = await fetchAscentMarketApi(instrument, timeframe);
        setLiveStructure(fetched.structure);
        onStateChange(fetched.state);
        currentBars = fetched.feed.bars;
        if (pairedInstrument) {
          const pFeed =
            fetched.state.marketFeeds[`${pairedInstrument}_${timeframe}`] ||
            fetched.state.marketFeeds[pairedInstrument];
          currentPairedBars = pFeed?.bars;
        }
      }

      if (currentBars.length < 25) {
        setErr(
          `Need at least 25 OHLCV bars for ${instrument} (${timeframe}) to analyze strategy rules. Click Fetch Live OHLCV or Import CSV/JSON first.`
        );
        return;
      }

      const signal: StrategyAnalysisResult | null =
        autoStrategyScope === 'auto_all'
          ? scanAllStrategies(currentBars, {
              rrTarget: labRr,
              pairedBars: currentPairedBars,
              pairedInstrument,
              instrument,
            }).bestSignal
          : evaluateStrategyAtBar(currentBars, autoStrategyScope, {
              rrTarget: labRr,
              pairedBars: currentPairedBars,
              pairedInstrument,
              instrument,
            });

      if (!signal || !signal.direction) {
        const reason =
          autoStrategyScope === 'auto_all'
            ? scanAllStrategies(currentBars, {
                rrTarget: labRr,
                pairedBars: currentPairedBars,
                pairedInstrument,
                instrument,
              }).summary
            : signal?.rationale || 'Strategy entry rules are not currently satisfied.';
        setErr(`NO TRADE executed — ${reason}`);
        return;
      }

      // Sync manual form fields so user sees exact order sent
      setTradeDir(signal.direction);
      setLabStrategy(signal.strategy);
      setTradeEntry(String(signal.entryPrice));
      setTradeSl(String(signal.stopLoss));
      setTradeTp(String(signal.takeProfit));
      setTradeInvalidation(signal.invalidationCondition);
      setTradeRationale(signal.rationale);

      const res = await executeAscentSimulatedTradeApi({
        accountId: tradeAccountId,
        instrument,
        timeframe,
        strategy: signal.strategy,
        direction: signal.direction,
        entryPrice: signal.entryPrice,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit,
        invalidationCondition: signal.invalidationCondition,
        riskPct: tradeRiskPct,
        rationale: signal.rationale,
        supportingEvidence: signal.supportingEvidence,
        contradictoryEvidence: signal.contradictoryEvidence,
      });
      onStateChange(res.state);
      if (res.decision.riskDecision === 'approved') {
        setMsg(
          `Autonomous ${signal.action.toUpperCase()} executed on ${instrument} (${signal.strategyLabel}) @ ${signal.entryPrice} | SL ${signal.stopLoss} | TP ${signal.takeProfit} | ${signal.rewardToRisk}:1 R:R.`
        );
      } else {
        setErr(`Risk Gate ${res.decision.riskDecision.toUpperCase()}: ${res.decision.riskReason}`);
      }
    } catch (e: any) {
      setErr(e?.message || 'Autonomous execution failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleCloseAllOpenPositions = async () => {
    const openList = state.positions.filter((p) => p.status === 'open');
    if (openList.length === 0) return;
    setBusy('close_all');
    setErr(null);
    setMsg(null);
    try {
      let totalPnl = 0;
      let latestState = state;
      for (const p of openList) {
        const pFeed =
          latestState.marketFeeds[`${p.instrument}_${timeframe}`] || latestState.marketFeeds[p.instrument];
        const latestBarPrice =
          pFeed?.bars?.length ? pFeed.bars[pFeed.bars.length - 1].close : p.entryPrice;
        const exitPrice = Number(closePrices[p.id] || latestBarPrice);
        const res = await closeAscentPositionApi(p.id, exitPrice);
        latestState = res.state;
        totalPnl += res.position.pnlUsd || 0;
      }
      onStateChange(latestState);
      setMsg(
        `Closed ${openList.length} open simulated trade(s) at latest chart prices (Total realized PnL: $${totalPnl.toFixed(2)}).`
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to close all open positions.');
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

  const handleScanAllBacktests = async () => {
    setBusy('scan_all');
    setErr(null);
    setMsg(null);
    try {
      if (bars.length < 40) {
        setErr(`Load at least 40 OHLCV bars for ${instrument} (${timeframe}) before scanning all 12 strategies.`);
        return;
      }
      const results: BacktestReport[] = [];
      let latestState = state;
      for (const s of STRATEGIES) {
        const res = await runAscentBacktestApi({
          instrument,
          timeframe,
          strategy: s.id,
          riskPerTradePct: labRiskPct,
          rewardToRiskTarget: labRr,
          spreadBps: labSpread,
          slippageBps: labSlippage,
          inSampleRatio: labRatio,
        });
        results.push(res.report);
        latestState = res.state;
      }
      const ranked = [...results].sort((a, b) => {
        if (a.noTradeVerdict !== b.noTradeVerdict) return a.noTradeVerdict ? 1 : -1;
        return b.outOfSample.expectancyR - a.outOfSample.expectancyR;
      });
      setOosLeaderboard(ranked);
      if (ranked[0]) setSelectedReportId(ranked[0].id);
      onStateChange(latestState);
      const passedCount = ranked.filter((r) => !r.noTradeVerdict).length;
      setMsg(
        `Scanned all 12 strategies on ${instrument} (${timeframe}): ${passedCount} passed OOS benchmark, ${ranked.length - passedCount} flagged NO-TRADE.`
      );
    } catch (e: any) {
      setErr(e?.message || '12-strategy OOS scan failed.');
    } finally {
      setBusy(null);
    }
  };

  const getNoTradeReasons = (report: BacktestReport): string[] => {
    const reasons: string[] = [];
    if (report.overall.trades < 5) {
      reasons.push(`Too few total trades (${report.overall.trades} < 5 minimum for statistical robustness).`);
    }
    if (report.outOfSample.expectancyR <= 0) {
      reasons.push(`Out-of-sample expectancy is ${report.outOfSample.expectancyR}R (must be > 0R).`);
    }
    if (report.overall.profitFactor < 1.05) {
      reasons.push(`Overall profit factor is ${report.overall.profitFactor} (must be >= 1.05 after costs).`);
    }
    if (report.overfittingRisk === 'high') {
      reasons.push('Overfitting risk is HIGH (in-sample vs out-of-sample performance diverges).');
    }
    return reasons;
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
  const openForInstrument = openPositions.filter((p) => p.instrument === instrument);
  const totalEquity = state.accounts.reduce((s, a) => s + a.equityUsd, 0);
  const totalRiskOpenPct = openPositions.reduce((s, p) => s + p.riskPct, 0);

  const estimateUnrealizedPnl = (p: (typeof openPositions)[number]): { exitPrice: number; pnlUsd: number } => {
    const pFeed = state.marketFeeds[`${p.instrument}_${timeframe}`] || state.marketFeeds[p.instrument];
    const exitPrice =
      pFeed?.bars?.length
        ? pFeed.bars[pFeed.bars.length - 1].close
        : activeStructure?.instrument === p.instrument && activeStructure.lastClose
          ? activeStructure.lastClose
          : p.entryPrice;
    const stopDist = Math.max(1e-6, Math.abs(p.entryPrice - p.stopLoss));
    const move = p.direction === 'long' ? exitPrice - p.entryPrice : p.entryPrice - exitPrice;
    const account = state.accounts.find((a) => a.id === p.accountId) || state.accounts[0];
    const riskUsd = account ? (account.balanceUsd * p.riskPct) / 100 : p.notionalUsd;
    const pnlUsd = Number(((move / stopDist) * riskUsd).toFixed(2));
    return { exitPrice, pnlUsd };
  };

  const chartTradeOverlay =
    activeStrategyAnalysis.direction
      ? {
          direction: activeStrategyAnalysis.direction,
          entry: activeStrategyAnalysis.entryPrice,
          sl: activeStrategyAnalysis.stopLoss,
          tp: activeStrategyAnalysis.takeProfit,
        }
      : openForInstrument[0]
        ? {
            direction: openForInstrument[0].direction,
            entry: openForInstrument[0].entryPrice,
            sl: openForInstrument[0].stopLoss,
            tp: openForInstrument[0].takeProfit,
          }
        : undefined;

  const renderAutonomousConsole = () => (
    <section className="p-5 bg-white dark:bg-[#1E222D] border-2 border-[#089981]/50 dark:border-[#089981]/60 rounded-xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#089981]" />
            Autonomous Execution Engine — {instrument} ({timeframe.toUpperCase()})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Analyzes the chart strictly according to the selected strategy&apos;s rules and decides BUY, SELL, or NO TRADE.
            Just press Execute Trade or Close Trade.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Autonomous strategy selector"
            value={autoStrategyScope}
            onChange={(e) => setAutoStrategyScope(e.target.value as 'auto_all' | TradingStrategyType)}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md font-medium"
          >
            <option value="auto_all">All 12 Strategies (Confluence Scan)</option>
            {STRATEGIES.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.group}] {s.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Select simulation account"
            value={tradeAccountId}
            onChange={(e) => setTradeAccountId(e.target.value)}
            className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
          >
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            Risk %
            <input
              type="number"
              step="0.1"
              min="0.1"
              max={state.riskConfig.maxRiskPerTradePct}
              value={tradeRiskPct}
              onChange={(e) => setTradeRiskPct(Number(e.target.value))}
              className="w-16 px-2 py-1 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md text-slate-900 dark:text-white"
            />
          </label>
        </div>
      </div>

      {/* Live Verdict Banner + One-Click Buttons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div
          className={`lg:col-span-7 p-4 rounded-xl border flex flex-col justify-between gap-2 ${
            activeStrategyAnalysis.action === 'buy'
              ? 'border-emerald-400/70 bg-emerald-50/70 dark:bg-emerald-950/25'
              : activeStrategyAnalysis.action === 'sell'
                ? 'border-red-400/70 bg-red-50/70 dark:bg-red-950/25'
                : 'border-amber-300/80 bg-amber-50/60 dark:bg-amber-950/20'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {activeStrategyAnalysis.action === 'buy' ? (
                <TrendingUp className="w-5 h-5 text-[#089981]" />
              ) : activeStrategyAnalysis.action === 'sell' ? (
                <TrendingDown className="w-5 h-5 text-[#F23645]" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              )}
              <span
                className={`text-lg font-extrabold tracking-tight ${
                  activeStrategyAnalysis.action === 'buy'
                    ? 'text-[#089981]'
                    : activeStrategyAnalysis.action === 'sell'
                      ? 'text-[#F23645]'
                      : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {activeStrategyAnalysis.action === 'buy'
                  ? 'BUY (LONG) SIGNAL'
                  : activeStrategyAnalysis.action === 'sell'
                    ? 'SELL (SHORT) SIGNAL'
                    : 'NO TRADE — RULES NOT MET'}
              </span>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
              {activeStrategyAnalysis.confidencePct}% rule score
            </span>
          </div>

          <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            <strong>{activeStrategyAnalysis.strategyLabel}:</strong> {activeStrategyAnalysis.rationale}
          </div>

          {activeStrategyAnalysis.direction && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] font-mono-tabular">
              <div className="p-2 rounded bg-white/80 dark:bg-[#131722]/80 border border-[#E2E8F0] dark:border-[#2A2E39]">
                <div className="text-slate-500">Entry</div>
                <div className="font-bold text-slate-900 dark:text-white">{activeStrategyAnalysis.entryPrice}</div>
              </div>
              <div className="p-2 rounded bg-white/80 dark:bg-[#131722]/80 border border-[#E2E8F0] dark:border-[#2A2E39]">
                <div className="text-slate-500">Stop-Loss</div>
                <div className="font-bold text-[#F23645]">{activeStrategyAnalysis.stopLoss}</div>
              </div>
              <div className="p-2 rounded bg-white/80 dark:bg-[#131722]/80 border border-[#E2E8F0] dark:border-[#2A2E39]">
                <div className="text-slate-500">Take-Profit</div>
                <div className="font-bold text-[#089981]">{activeStrategyAnalysis.takeProfit}</div>
              </div>
              <div className="p-2 rounded bg-white/80 dark:bg-[#131722]/80 border border-[#E2E8F0] dark:border-[#2A2E39]">
                <div className="text-slate-500">R:R Target</div>
                <div className="font-bold text-slate-900 dark:text-white">{activeStrategyAnalysis.rewardToRisk}:1</div>
              </div>
            </div>
          )}
        </div>

        {/* One-Click Execute & Close Controls */}
        <div className="lg:col-span-5 flex flex-col gap-2.5 justify-center">
          <button
            type="button"
            disabled={busy === 'auto_execute' || busy === 'market'}
            onClick={() => void handleAutonomousExecute()}
            className={`w-full py-3.5 px-4 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-opacity hover:opacity-95 disabled:opacity-50 ${
              activeStrategyAnalysis.action === 'buy'
                ? 'bg-[#089981]'
                : activeStrategyAnalysis.action === 'sell'
                  ? 'bg-[#F23645]'
                  : 'bg-[#2962FF]'
            }`}
          >
            <Zap className="w-4 h-4" />
            {busy === 'auto_execute'
              ? 'Analyzing Chart & Executing...'
              : activeStrategyAnalysis.action === 'buy'
                ? `Execute Trade (Auto BUY ${instrument})`
                : activeStrategyAnalysis.action === 'sell'
                  ? `Execute Trade (Auto SELL ${instrument})`
                  : `Execute Trade (Analyze ${instrument})`}
          </button>

          {openForInstrument.length > 0 ? (
            <button
              type="button"
              disabled={busy === `close_${openForInstrument[0].id}` || busy === 'close_all'}
              onClick={() => {
                const est = estimateUnrealizedPnl(openForInstrument[0]);
                void handleClosePosition(openForInstrument[0].id, est.exitPrice);
              }}
              className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              {(() => {
                const est = estimateUnrealizedPnl(openForInstrument[0]);
                const sign = est.pnlUsd >= 0 ? '+' : '';
                return `Close Trade (${openForInstrument[0].direction.toUpperCase()} ${instrument} · Est. ${sign}$${est.pnlUsd.toFixed(2)})`;
              })()}
            </button>
          ) : openPositions.length > 0 ? (
            <button
              type="button"
              disabled={busy === 'close_all'}
              onClick={() => void handleCloseAllOpenPositions()}
              className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              Close All Open Trades ({openPositions.length})
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full py-3 px-4 rounded-xl text-xs font-semibold border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-400 flex items-center justify-center gap-2"
            >
              No Open Trade to Close
            </button>
          )}

          {openPositions.length > 1 && openForInstrument.length > 0 && (
            <button
              type="button"
              disabled={busy === 'close_all'}
              onClick={() => void handleCloseAllOpenPositions()}
              className="w-full py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              Close All {openPositions.length} Open Trades at Latest Chart Prices
            </button>
          )}
        </div>
      </div>

      {/* Exact Strategy Rules Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
        {activeStrategyAnalysis.rules.map((r, i) => (
          <div
            key={i}
            className={`p-2.5 rounded-lg border flex items-start gap-2 ${
              r.passed
                ? 'border-emerald-300/60 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/15'
                : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722]'
            }`}
          >
            {r.passed ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#089981] shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-white">{r.label}</div>
              <div className="text-slate-500 dark:text-slate-400 font-mono-tabular break-words">{r.detail}</div>
            </div>
          </div>
        ))}
      </div>

      {pairedInstrument && !pairedBars?.length && autoStrategyScope === 'ict_smt_divergence' && (
        <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
          <span>
            ICT SMT Divergence needs correlated pair <strong>{pairedInstrument}</strong> loaded to compare extremes.
          </span>
          <button
            type="button"
            disabled={busy === 'market'}
            onClick={() => void handleFetchMarket(pairedInstrument, timeframe)}
            className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
          >
            Load {pairedInstrument} Chart
          </button>
        </div>
      )}

      {/* 12-Strategy Live Matrix */}
      <div className="border-t border-[#E2E8F0] dark:border-[#2A2E39] pt-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            All 12 Strategy Signals — {multiScan.buySignals.length} BUY · {multiScan.sellSignals.length} SELL ·{' '}
            {12 - multiScan.buySignals.length - multiScan.sellSignals.length} WAIT
          </span>
          <button
            type="button"
            onClick={() => setShowStrategyMatrix((v) => !v)}
            className="text-[#2962FF] hover:underline font-medium"
          >
            {showStrategyMatrix ? 'Hide matrix' : 'Show matrix'}
          </button>
        </div>
        {showStrategyMatrix && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-[11px]">
            {multiScan.results.map((res) => {
              const cat = STRATEGIES.find((s) => s.id === res.strategy);
              const selected = autoStrategyScope === res.strategy;
              return (
                <button
                  key={res.strategy}
                  type="button"
                  onClick={() =>
                    setAutoStrategyScope(selected ? 'auto_all' : res.strategy)
                  }
                  className={`p-2 rounded-lg border text-left transition-colors ${
                    selected
                      ? 'border-[#2962FF] bg-[#2962FF]/10'
                      : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] hover:border-[#2962FF]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {cat?.shortLabel || res.strategy}
                    </span>
                    <span
                      className={`font-mono-tabular font-bold shrink-0 ${
                        res.action === 'buy'
                          ? 'text-[#089981]'
                          : res.action === 'sell'
                            ? 'text-[#F23645]'
                            : 'text-slate-400'
                      }`}
                    >
                      {res.action === 'buy' ? 'BUY' : res.action === 'sell' ? 'SELL' : 'WAIT'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono-tabular">
                    {res.rules.filter((r) => r.passed).length}/{res.rules.length} rules · {res.confidencePct}%
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      {/* Clear Novice Safety Label: Practice Money Only */}
      <div className="px-4 py-2.5 rounded-lg border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/25 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <span>
          <strong>Practice mode only (no real money).</strong> All balances, charts, and trades in
          this Trading Lab are simulated for learning and strategy testing.
        </span>
      </div>

      {/* Shared Trading Sub-Bar */}
      <div className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {state.instruments.map((inst) => (
            <button
              key={inst.symbol}
              type="button"
              title={inst.displayName}
              onClick={() => {
                setInstrument(inst.symbol);
                setLiveStructure(null);
              }}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors inline-flex items-center gap-1 ${
                instrument === inst.symbol
                  ? 'bg-[#2962FF] text-white border-[#2962FF]'
                  : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300 hover:border-[#2962FF]'
              }`}
            >
              <span>{inst.symbol}</span>
              {(inst.is24x7 || inst.assetClass === 'synthetic') && (
                <span
                  className={`text-[9px] font-mono-tabular uppercase px-1 rounded ${
                    instrument === inst.symbol
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-500/15 text-[#089981]'
                  }`}
                >
                  24/7
                </span>
              )}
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
          <select
            aria-label="Live chart auto-refresh interval"
            value={autoRefreshSec}
            onChange={(e) => {
              const sec = Number(e.target.value);
              setAutoRefreshSec(sec);
              if (sec > 0 && !state.permissions.allowMarketFeedPolling) {
                setErr('Enable "Market Feed Polling" in ASCENT Settings & Permissions to use continuous live auto-refresh.');
              }
            }}
            className={`px-2 py-1.5 text-xs font-mono-tabular rounded-md border ${
              autoRefreshSec > 0
                ? 'border-[#089981] bg-emerald-50/70 dark:bg-emerald-950/30 text-[#089981] font-semibold'
                : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-slate-600 dark:text-slate-300'
            }`}
          >
            <option value={0}>Auto-Refresh: Off</option>
            <option value={30}>Auto-Refresh: 30s</option>
            <option value={60}>Auto-Refresh: 60s</option>
            <option value={300}>Auto-Refresh: 5m</option>
          </select>
          {autoRefreshSec > 0 && refreshCountdown > 0 && (
            <span className="text-[11px] font-mono-tabular text-[#089981]">
              Next: {refreshCountdown}s{lastRefreshedAt ? ` · Last ${lastRefreshedAt}` : ''}
            </span>
          )}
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
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2">
          <span>{err}</span>
          <div className="flex items-center gap-3">
            {needsAutoPermission && (
              <button
                type="button"
                disabled={busy === 'mode'}
                onClick={() => void handleAuthorizeAndEnableAutonomous()}
                className="px-3 py-1 bg-[#089981] text-white font-semibold rounded-md hover:opacity-95 disabled:opacity-50"
              >
                Authorize &amp; Enable Autonomous Mode
              </button>
            )}
            <button type="button" onClick={() => setErr(null)} className="underline text-[11px]">
              Dismiss
            </button>
          </div>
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

            {bars.length > 0 && (() => {
              const lastBarTime = bars[bars.length - 1]?.time;
              const ageHours = lastBarTime ? (Date.now() - Date.parse(lastBarTime)) / 3600_000 : 0;
              if (ageHours <= 4) return null;
              return (
                <div className="p-2.5 rounded-lg border border-sky-300/70 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/25 text-[11px] text-sky-900 dark:text-sky-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Market closed / Weekend gap:</strong> Latest real candle for {instrument} closed on{' '}
                    <span className="font-mono-tabular font-semibold">
                      {new Date(lastBarTime).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>{' '}
                    ({Math.floor(ageHours)}h ago). New candles will print once the market reopens (auto-refresh will pick them up).
                  </span>
                </div>
              );
            })()}

            {bars.length > 0 ? (
              <CandlestickChart
                bars={bars.slice(-chartWindow)}
                totalBars={bars.length}
                chartWindow={chartWindow}
                onChartWindowChange={setChartWindow}
                timeframe={timeframe}
                equilibrium={activeStructure?.equilibriumPrice}
                tradePlan={chartTradeOverlay}
              />
            ) : (
              <div className="h-48 rounded-lg border border-dashed border-[#E2E8F0] dark:border-[#2A2E39] flex flex-col items-center justify-center text-xs text-slate-500 dark:text-slate-400 gap-2.5 p-4 text-center">
                <BarChart3 className="w-6 h-6 text-slate-400" />
                <span>
                  {busy === 'market'
                    ? `Loading live ${instrument} (${timeframe}) chart...`
                    : `No price bars loaded for ${instrument} yet.`}
                </span>
                <button
                  type="button"
                  disabled={busy === 'market'}
                  onClick={() => void handleFetchMarket(instrument, timeframe)}
                  className="px-3 py-1.5 rounded-md bg-[#2962FF] text-white font-semibold hover:bg-[#1E53E5] disabled:opacity-50"
                >
                  Load Live Chart
                </button>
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

          {state.simulationMode === 'autonomous' && renderAutonomousConsole()}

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
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={busy === 'backtest' || busy === 'scan_all'}
                  onClick={() => void handleRunBacktest()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#2962FF] text-white font-semibold rounded-md hover:opacity-95 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {busy === 'backtest' ? 'Running...' : 'Run Lab'}
                </button>
                <button
                  type="button"
                  disabled={busy === 'scan_all' || busy === 'backtest'}
                  onClick={() => void handleScanAllBacktests()}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#089981] text-white font-semibold rounded-md hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === 'scan_all' ? 'animate-spin' : ''}`} />
                  {busy === 'scan_all' ? 'Scanning...' : 'Scan All 12'}
                </button>
              </div>
            </div>
          </section>

          {oosLeaderboard.length > 0 && (
            <section className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    12-Strategy Out-of-Sample Ranking ({oosLeaderboard[0].config.instrument} · {oosLeaderboard[0].config.timeframe})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ranked honestly by real OOS expectancy after costs. Refreshing a weak strategy won&apos;t change past candles — pick a strategy or timeframe that passes OOS checks.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono-tabular">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 text-left">
                      <th className="py-1.5 pr-3 font-sans">Strategy</th>
                      <th className="py-1.5 px-2">Verdict</th>
                      <th className="py-1.5 px-2">Trades</th>
                      <th className="py-1.5 px-2">OOS Exp.</th>
                      <th className="py-1.5 px-2">PF</th>
                      <th className="py-1.5 px-2">Max DD</th>
                      <th className="py-1.5 pl-2 font-sans text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                    {oosLeaderboard.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5 pr-3 font-sans font-medium text-slate-900 dark:text-white">
                          {STRATEGIES.find((s) => s.id === r.config.strategy)?.shortLabel || r.config.strategy}
                        </td>
                        <td className="py-1.5 px-2">
                          <span
                            className={`font-semibold ${
                              r.noTradeVerdict ? 'text-[#F23645]' : 'text-[#089981]'
                            }`}
                          >
                            {r.noTradeVerdict ? 'NO-TRADE' : 'PASS'}
                          </span>
                        </td>
                        <td className="py-1.5 px-2">{r.overall.trades}</td>
                        <td className={`py-1.5 px-2 ${r.outOfSample.expectancyR > 0 ? 'text-[#089981]' : 'text-[#F23645]'}`}>
                          {r.outOfSample.expectancyR}R
                        </td>
                        <td className="py-1.5 px-2">{r.overall.profitFactor}</td>
                        <td className="py-1.5 px-2 text-[#F23645]">{r.overall.maxDrawdownPct}%</td>
                        <td className="py-1.5 pl-2 text-right font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              setLabStrategy(r.config.strategy);
                              setAutoStrategyScope(r.config.strategy);
                              setSelectedReportId(r.id);
                            }}
                            className="text-[#2962FF] font-semibold hover:underline"
                          >
                            Use
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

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
                <div className="p-3.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>NO-TRADE VERDICT: {activeReport.verdictSummary}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busy === 'scan_all'}
                      onClick={() => void handleScanAllBacktests()}
                      className="px-2.5 py-1 rounded bg-[#089981] text-white font-semibold hover:opacity-95 disabled:opacity-50"
                    >
                      {busy === 'scan_all' ? 'Scanning...' : 'Scan All 12 Strategies'}
                    </button>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                    {getNoTradeReasons(activeReport).map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                  <div className="text-[11px] opacity-90">
                    Continuous refresh updates incoming candles when the market moves, but won&apos;t turn a losing backtest into a real edge on the same data. Try scanning all 12 strategies or testing another timeframe/instrument.
                  </div>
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
          {/* Live / Imported Price Chart right on the Trading Desk */}
          <section className="p-4 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {instrument} · {timeframe.toUpperCase()} Chart
                </span>
                <span className="text-slate-500 dark:text-slate-400 ml-2">
                  {bars.length > 0 ? `${feed?.provider || 'Loaded'} · ${bars.length} bars` : 'No bars loaded'}
                </span>
              </div>
              <button
                type="button"
                disabled={busy === 'market'}
                onClick={() => void handleFetchMarket(instrument, timeframe)}
                className="px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF] font-medium disabled:opacity-50"
              >
                {busy === 'market' ? 'Loading...' : 'Refresh Chart'}
              </button>
            </div>
            {bars.length > 0 && (() => {
              const lastBarTime = bars[bars.length - 1]?.time;
              const ageHours = lastBarTime ? (Date.now() - Date.parse(lastBarTime)) / 3600_000 : 0;
              if (ageHours <= 4) return null;
              return (
                <div className="p-2 rounded-lg border border-sky-300/70 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/25 text-[11px] text-sky-900 dark:text-sky-200">
                  <strong>Market closed / Weekend gap:</strong> Latest real candle closed{' '}
                  <span className="font-mono-tabular font-semibold">
                    {new Date(lastBarTime).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>{' '}
                  ({Math.floor(ageHours)}h ago). No synthetic weekend candles are fabricated.
                </div>
              );
            })()}
            {bars.length > 0 ? (
              <CandlestickChart
                bars={bars.slice(-chartWindow)}
                totalBars={bars.length}
                chartWindow={chartWindow}
                onChartWindowChange={setChartWindow}
                timeframe={timeframe}
                equilibrium={activeStructure?.equilibriumPrice}
                tradePlan={chartTradeOverlay}
              />
            ) : (
              <div className="h-36 rounded-lg border border-dashed border-[#E2E8F0] dark:border-[#2A2E39] flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
                <span>
                  {busy === 'market'
                    ? `Loading live ${instrument} bars...`
                    : `Click Refresh Chart or Import CSV/JSON above to display ${instrument}.`}
                </span>
              </div>
            )}
          </section>

          {state.simulationMode === 'autonomous' && renderAutonomousConsole()}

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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {state.simulationMode === 'autonomous'
                    ? 'Positions & Optional Manual Override (AUTONOMOUS Mode)'
                    : `Evaluate & Execute Simulated Order (${state.simulationMode.toUpperCase()} Mode)`}
                </h3>
                {state.simulationMode === 'autonomous' ? (
                  <button
                    type="button"
                    onClick={() => setShowManualInAuto((v) => !v)}
                    className="text-[#2962FF] hover:underline font-medium"
                  >
                    {showManualInAuto ? 'Hide manual form' : 'Show manual override'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={bars.length < 25}
                    onClick={() => handleApplyStrategyToForm()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#089981] text-[#089981] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-40"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Analyze Chart &amp; Auto-Fill
                  </button>
                )}
              </div>
              {(state.simulationMode !== 'autonomous' || showManualInAuto) && (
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
              )}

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

const CandlestickChart: React.FC<{
  bars: OhlcvBar[];
  totalBars?: number;
  chartWindow?: 60 | 120 | 260;
  onChartWindowChange?: (w: 60 | 120 | 260) => void;
  timeframe?: TradingTimeframe;
  equilibrium?: number;
  tradePlan?: { direction: 'long' | 'short'; entry: number; sl: number; tp: number };
}> = ({ bars, totalBars, chartWindow = 120, onChartWindowChange, timeframe = '1h', equilibrium, tradePlan }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const cleanBars = useMemo(
    () =>
      bars.filter(
        (b) =>
          Number.isFinite(b.open) &&
          Number.isFinite(b.high) &&
          Number.isFinite(b.low) &&
          Number.isFinite(b.close)
      ),
    [bars]
  );

  if (cleanBars.length === 0) {
    return (
      <div className="h-48 rounded-lg border border-dashed border-[#E2E8F0] dark:border-[#2A2E39] flex items-center justify-center text-xs text-slate-500">
        No valid OHLCV bars to display.
      </div>
    );
  }

  const w = 780;
  const h = 250;
  const padL = 16;
  const padR = 64;
  const padT = 18;
  const padB = 28;
  const highs = cleanBars.map((b) => b.high);
  const lows = cleanBars.map((b) => b.low);
  const maxP = Math.max(...highs);
  const minP = Math.min(...lows);
  const span = maxP - minP || Math.max(1, maxP * 0.01);
  const toY = (p: number) => padT + ((maxP - p) / span) * (h - padT - padB);
  const stepX = (w - padL - padR) / Math.max(1, cleanBars.length);
  const bodyW = Math.max(1.5, Math.min(10, stepX * 0.65));

  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < cleanBars.length ? hoverIdx : cleanBars.length - 1;
  const activeBar = cleanBars[activeIdx];
  const activeUp = activeBar.close >= activeBar.open;
  const formatPrice = (p: number) => p.toFixed(p > 100 ? 1 : p > 10 ? 2 : 4);

  const firstDay = new Date(cleanBars[0].time).toDateString();
  const lastDay = new Date(cleanBars[cleanBars.length - 1].time).toDateString();
  const sameDay = firstDay === lastDay;
  const formatTick = (iso: string, idx: number) => {
    const d = new Date(iso);
    if (timeframe === '1d') return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
    if (sameDay && idx > 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${d.toLocaleDateString([], { month: 'numeric', day: 'numeric' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  };

  const labelStep = Math.max(1, Math.floor(cleanBars.length / 5));

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * w;
    const idx = Math.floor((svgX - padL) / stepX);
    if (idx >= 0 && idx < cleanBars.length) {
      setHoverIdx(idx);
    }
  };

  return (
    <div className="w-full rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] p-2.5 space-y-1.5">
      {/* Live OHLCV hover readout bar + zoom buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular px-1">
        <div className="flex items-center gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            {new Date(activeBar.time).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {onChartWindowChange && (
            <div className="inline-flex items-center rounded border border-[#E2E8F0] dark:border-[#2A2E39] overflow-hidden text-[10px]">
              {([60, 120, 260] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => onChartWindowChange(win)}
                  className={`px-1.5 py-0.5 font-sans font-semibold ${
                    chartWindow === win
                      ? 'bg-[#2962FF] text-white'
                      : 'text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  {win === 260 ? `All (${totalBars || cleanBars.length})` : `${win}`}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="text-slate-500">O <strong className="text-slate-900 dark:text-slate-100">{formatPrice(activeBar.open)}</strong></span>
          <span className="text-slate-500">H <strong className="text-slate-900 dark:text-slate-100">{formatPrice(activeBar.high)}</strong></span>
          <span className="text-slate-500">L <strong className="text-slate-900 dark:text-slate-100">{formatPrice(activeBar.low)}</strong></span>
          <span className="text-slate-500">
            C{' '}
            <strong className={activeUp ? 'text-[#089981]' : 'text-[#F23645]'}>
              {formatPrice(activeBar.close)}
            </strong>
          </span>
          <span className="text-slate-500">Vol <strong className="text-slate-700 dark:text-slate-300">{Math.round(activeBar.volume).toLocaleString()}</strong></span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-60 select-none cursor-crosshair"
          role="img"
          aria-label="Interactive OHLCV Candlestick Chart"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((r) => {
            const price = maxP - r * span;
            const y = padT + r * (h - padT - padB);
            return (
              <g key={r}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="3 3"
                />
                <text x={w - padR + 5} y={y + 3} fontSize="10" className="fill-slate-500 font-mono-tabular">
                  {formatPrice(price)}
                </text>
              </g>
            );
          })}

          {equilibrium !== undefined && equilibrium >= minP && equilibrium <= maxP && (
            <g>
              <line
                x1={padL}
                y1={toY(equilibrium)}
                x2={w - padR}
                y2={toY(equilibrium)}
                stroke="#2962FF"
                strokeWidth="1.2"
                strokeDasharray="6 4"
              />
              <text x={padL + 4} y={toY(equilibrium) - 4} fontSize="9" className="fill-blue-600 dark:fill-blue-400 font-mono-tabular">
                EQ 50% ({formatPrice(equilibrium)})
              </text>
            </g>
          )}

          {tradePlan &&
            [
              { label: `${tradePlan.direction === 'long' ? 'BUY' : 'SELL'} @`, price: tradePlan.entry, color: '#2962FF' },
              { label: 'SL', price: tradePlan.sl, color: '#F23645' },
              { label: 'TP', price: tradePlan.tp, color: '#089981' },
            ]
              .filter((lvl) => Number.isFinite(lvl.price) && lvl.price >= minP - span * 0.15 && lvl.price <= maxP + span * 0.15)
              .map((lvl) => {
                const clampedY = Math.max(padT + 4, Math.min(h - padB - 4, toY(lvl.price)));
                return (
                  <g key={lvl.label}>
                    <line
                      x1={padL}
                      y1={clampedY}
                      x2={w - padR}
                      y2={clampedY}
                      stroke={lvl.color}
                      strokeWidth="1.15"
                      strokeDasharray="4 3"
                      opacity="0.85"
                    />
                    <text
                      x={w - padR - 4}
                      y={clampedY - 3}
                      textAnchor="end"
                      fontSize="9"
                      fill={lvl.color}
                      className="font-mono-tabular font-bold"
                    >
                      {lvl.label} {formatPrice(lvl.price)}
                    </text>
                  </g>
                );
              })}

          {hoverIdx !== null && (
            <line
              x1={padL + activeIdx * stepX + stepX / 2}
              y1={padT}
              x2={padL + activeIdx * stepX + stepX / 2}
              y2={h - padB}
              stroke="#64748b"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {cleanBars.map((b, idx) => {
            const cx = padL + idx * stepX + stepX / 2;
            const up = b.close >= b.open;
            const color = up ? '#089981' : '#F23645';
            const yO = toY(b.open);
            const yC = toY(b.close);
            const rectY = Math.min(yO, yC);
            const rectH = Math.max(1.5, Math.abs(yO - yC));
            const isActive = hoverIdx === idx;
            return (
              <g key={`${b.time}_${idx}`}>
                <line x1={cx} y1={toY(b.high)} x2={cx} y2={toY(b.low)} stroke={color} strokeWidth={isActive ? '1.8' : '1.2'} />
                <rect
                  x={cx - bodyW / 2}
                  y={rectY}
                  width={bodyW}
                  height={rectH}
                  fill={color}
                  rx="0.5"
                  opacity={hoverIdx === null || isActive ? 1 : 0.65}
                />
                {idx % labelStep === 0 && (
                  <text
                    x={cx}
                    y={h - 8}
                    textAnchor="middle"
                    fontSize="9"
                    className="fill-slate-400 font-mono-tabular"
                  >
                    {formatTick(b.time, idx)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

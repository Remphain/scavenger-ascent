import type {
  AscentEcosystemState,
  BacktestConfig,
  BacktestMetrics,
  BacktestReport,
  MarketFeedResult,
  MarketStructureAnalysis,
  OhlcvBar,
  RiskEvent,
  SimAccount,
  SimPosition,
  StructureEvent,
  TradingDecisionRecord,
  TradingStrategyType,
  TradingTimeframe,
} from '../src/types/ascent.ts';
import { appendAscentAudit, ascentUid, upsertAscentAlert } from './ascentCore.ts';
import { getStrategyDirectionAtBar } from '../src/lib/tradingStrategyEngine.ts';

const TF_TO_YAHOO: Record<TradingTimeframe, { interval: string; range: string }> = {
  '1m': { interval: '1m', range: '5d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '5d' },
  '1h': { interval: '60m', range: '1mo' },
  '4h': { interval: '60m', range: '3mo' },
  '1d': { interval: '1d', range: '1y' },
};

const TF_TO_DERIV_GRANULARITY: Record<TradingTimeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

const DERIV_PUBLIC_WS = 'wss://api.derivws.com/trading/v1/options/ws/public';

async function fetchDerivSyntheticCandles(
  derivSymbol: string,
  timeframe: TradingTimeframe,
  count = 260
): Promise<OhlcvBar[]> {
  const granularity = TF_TO_DERIV_GRANULARITY[timeframe] || 3600;
  return new Promise<OhlcvBar[]>((resolve, reject) => {
    if (typeof WebSocket !== 'function') {
      reject(new Error('WebSocket runtime unavailable for Deriv synthetics feed.'));
      return;
    }
    let settled = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(DERIV_PUBLIC_WS);
    } catch (e: any) {
      reject(new Error(`Deriv WebSocket init failed: ${e?.message || e}`));
      return;
    }
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore close errors
      }
      fn();
    };
    const timer = setTimeout(() => {
      finish(() => reject(new Error(`Deriv synthetics feed timed out for ${derivSymbol}.`)));
    }, 9000);

    ws.onopen = () => {
      try {
        ws.send(
          JSON.stringify({
            ticks_history: derivSymbol,
            count,
            end: 'latest',
            style: 'candles',
            granularity,
          })
        );
      } catch (e: any) {
        finish(() => reject(new Error(`Deriv send failed: ${e?.message || e}`)));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const data: any = JSON.parse(String(ev.data));
        if (data?.error) {
          finish(() => reject(new Error(`Deriv API error: ${data.error.message || 'Unknown error'}`)));
          return;
        }
        const rawCandles: any[] = Array.isArray(data?.candles) ? data.candles : [];
        const bars: OhlcvBar[] = rawCandles
          .filter(
            (c) =>
              Number.isFinite(Number(c?.open)) &&
              Number.isFinite(Number(c?.high)) &&
              Number.isFinite(Number(c?.low)) &&
              Number.isFinite(Number(c?.close)) &&
              Number.isFinite(Number(c?.epoch))
          )
          .map((c) => ({
            time: new Date(Number(c.epoch) * 1000).toISOString(),
            open: Number(Number(c.open).toFixed(4)),
            high: Number(Number(c.high).toFixed(4)),
            low: Number(Number(c.low).toFixed(4)),
            close: Number(Number(c.close).toFixed(4)),
            volume: Math.max(1, Math.round(Math.abs(Number(c.high) - Number(c.low)) * 100)),
          }));
        if (!bars.length) {
          finish(() => reject(new Error(`No synthetic candles returned for ${derivSymbol}.`)));
          return;
        }
        finish(() => resolve(bars));
      } catch (e: any) {
        finish(() => reject(new Error(`Deriv candle parse error: ${e?.message || e}`)));
      }
    };

    ws.onerror = () => {
      finish(() => reject(new Error(`Deriv public WebSocket connection failed for ${derivSymbol}.`)));
    };
  });
}

function resampleTo4h(hourly: OhlcvBar[]): OhlcvBar[] {
  const out: OhlcvBar[] = [];
  for (let i = 0; i < hourly.length; i += 4) {
    const chunk = hourly.slice(i, i + 4);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((b) => b.high)),
      low: Math.min(...chunk.map((b) => b.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, b) => s + b.volume, 0),
    });
  }
  return out;
}

/**
 * Fetches real historical & latest OHLCV bars from Yahoo Finance chart API.
 * Strictly avoids fabricating synthetic price feeds when offline or blocked.
 */
export async function fetchMarketFeed(
  state: AscentEcosystemState,
  instrumentSymbol: string,
  timeframe: TradingTimeframe
): Promise<MarketFeedResult> {
  const sym = instrumentSymbol.toUpperCase();
  const inst = state.instruments.find((i) => i.symbol === sym);
  const ticker = inst?.yahooTicker || sym;
  const now = new Date().toISOString();

  if (!state.permissions.allowMarketFeedPolling) {
    return {
      instrument: sym,
      timeframe,
      status: 'unavailable',
      provider: 'Disabled by user permission',
      retrievedAt: now,
      bars: state.marketFeeds[sym]?.bars || [],
      error: 'Market feed polling is turned off in Settings & Permissions.',
    };
  }

  // Route 24/7 Deriv Synthetic Indices directly to the live Deriv public WebSocket
  if (inst?.assetClass === 'synthetic' || inst?.derivSymbol) {
    const derivSymbol = inst.derivSymbol || sym;
    try {
      const bars = await fetchDerivSyntheticCandles(derivSymbol, timeframe, 260);
      const feed: MarketFeedResult = {
        instrument: sym,
        timeframe,
        status: 'live',
        provider: `Deriv 24/7 Synthetics (${derivSymbol})`,
        retrievedAt: now,
        bars,
        note: 'Live 24/7 synthetic index feed (active on weekends & holidays). Simulation/analysis only.',
      };
      state.marketFeeds[sym] = feed;
      state.marketFeeds[`${sym}_${timeframe}`] = feed;
      appendAscentAudit(state, 'trading', `Fetched ${feed.bars.length} real 24/7 ${timeframe} bars for ${sym} from Deriv (${derivSymbol}).`);
      return feed;
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      const failed: MarketFeedResult = {
        instrument: sym,
        timeframe,
        status: 'unavailable',
        provider: `Deriv 24/7 Synthetics (${derivSymbol})`,
        retrievedAt: now,
        bars: state.marketFeeds[`${sym}_${timeframe}`]?.bars || state.marketFeeds[sym]?.bars || [],
        error: `Deriv synthetic feed unavailable (${errMsg}).`,
      };
      state.marketFeeds[sym] = failed;
      state.marketFeeds[`${sym}_${timeframe}`] = failed;
      appendAscentAudit(state, 'trading', `Deriv synthetic feed failed for ${sym} (${timeframe}): ${errMsg}`);
      return failed;
    }
  }

  const tfSpec = TF_TO_YAHOO[timeframe] || TF_TO_YAHOO['1h'];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${tfSpec.interval}&range=${tfSpec.range}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'SCAVENGER-ASCENT-Research/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      throw new Error(`Market feed HTTP ${res.status} for ${ticker}`);
    }
    const json: any = await res.json();
    const result = json?.chart?.result?.[0];
    const ts: number[] = Array.isArray(result?.timestamp) ? result.timestamp : [];
    const quote = result?.indicators?.quote?.[0] || {};
    const bars: OhlcvBar[] = [];

    for (let i = 0; i < ts.length; i++) {
      const o = quote.open?.[i];
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const c = quote.close?.[i];
      const v = quote.volume?.[i] ?? 0;
      if (
        typeof o === 'number' &&
        typeof h === 'number' &&
        typeof l === 'number' &&
        typeof c === 'number' &&
        Number.isFinite(c)
      ) {
        bars.push({
          time: new Date(ts[i] * 1000).toISOString(),
          open: Number(o.toFixed(4)),
          high: Number(h.toFixed(4)),
          low: Number(l.toFixed(4)),
          close: Number(c.toFixed(4)),
          volume: Number(v) || 0,
        });
      }
    }

    const finalBars = timeframe === '4h' ? resampleTo4h(bars) : bars;
    if (!finalBars.length) {
      throw new Error(`No OHLCV bars returned by feed for ${ticker}.`);
    }

    const slicedBars = finalBars.slice(-260);
    const lastBarTime = slicedBars[slicedBars.length - 1]?.time;
    const ageHours = lastBarTime ? (Date.now() - Date.parse(lastBarTime)) / 3600_000 : 0;
    const marketClosedNote =
      ageHours > 4
        ? `Market likely closed (weekend/holiday) — latest completed bar is ${new Date(lastBarTime).toUTCString()}.`
        : 'Public market feed proxy for analytical & simulation use only.';

    const feed: MarketFeedResult = {
      instrument: sym,
      timeframe,
      status: 'live',
      provider: `Yahoo Finance (${ticker})`,
      retrievedAt: now,
      bars: slicedBars,
      note: marketClosedNote,
    };
    state.marketFeeds[sym] = feed;
    state.marketFeeds[`${sym}_${timeframe}`] = feed;
    appendAscentAudit(state, 'trading', `Fetched ${feed.bars.length} real ${timeframe} bars for ${sym} from ${feed.provider}.`);
    return feed;
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    const failed: MarketFeedResult = {
      instrument: sym,
      timeframe,
      status: 'unavailable',
      provider: `Yahoo Finance (${ticker})`,
      retrievedAt: now,
      bars: state.marketFeeds[sym]?.bars || [],
      error: `Live feed unavailable (${errMsg}). Import historical CSV/JSON OHLCV bars to test strategies offline without invented data.`,
    };
    state.marketFeeds[sym] = failed;
    appendAscentAudit(state, 'trading', `Market feed failed for ${sym} (${timeframe}): ${errMsg}`);
    return failed;
  }
}

export function parseCsvOhlcv(csvText: string): OhlcvBar[] {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bars: OhlcvBar[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[,\t;]+/).map((p) => p.trim());
    if (parts.length < 5) continue;
    const o = Number(parts[1]);
    const h = Number(parts[2]);
    const l = Number(parts[3]);
    const c = Number(parts[4]);
    const v = Number(parts[5] || 0);
    if ([o, h, l, c].some((n) => !Number.isFinite(n))) continue;
    const dt = Number.isFinite(Date.parse(parts[0]))
      ? new Date(Date.parse(parts[0])).toISOString()
      : new Date(Date.now() - (lines.length - i) * 3600_000).toISOString();
    bars.push({ time: dt, open: o, high: h, low: l, close: c, volume: Number.isFinite(v) ? v : 0 });
  }
  return bars;
}

export function detectTradingSession(isoTime: string): MarketStructureAnalysis['session'] {
  const d = new Date(isoTime);
  const utcH = Number.isNaN(d.getTime()) ? new Date().getUTCHours() : d.getUTCHours();
  if (utcH >= 12 && utcH < 16) return 'London-NY Overlap';
  if (utcH >= 7 && utcH < 16) return 'London';
  if (utcH >= 12 && utcH < 21) return 'New York';
  if (utcH >= 0 && utcH < 9) return 'Tokyo';
  return 'Off-Hours';
}

export function analyzeMarketStructure(
  instrument: string,
  timeframe: TradingTimeframe,
  bars: OhlcvBar[],
  pairedBars?: OhlcvBar[],
  pairedInstrument?: string
): MarketStructureAnalysis {
  if (!bars || bars.length < 20) {
    return {
      instrument,
      timeframe,
      barCount: bars?.length || 0,
      lastClose: bars?.[bars.length - 1]?.close || 0,
      bias: 'neutral',
      regime: 'insufficient_data',
      session: detectTradingSession(bars?.[bars.length - 1]?.time || new Date().toISOString()),
      atr: 0,
      volatilityPct: 0,
      momentumScore: 0,
      equilibriumPrice: 0,
      rangePositionPct: 50,
      zone: 'equilibrium',
      events: [],
      smtDivergence: null,
      noTradeRecommended: true,
      noTradeReason: `Insufficient OHLCV history (${bars?.length || 0} bars; at least 20 required).`,
    };
  }

  const recent = bars.slice(-120);
  const last = recent[recent.length - 1];

  // ATR(14)
  let trSum = 0;
  for (let i = Math.max(1, recent.length - 14); i < recent.length; i++) {
    const cur = recent[i];
    const prev = recent[i - 1];
    const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close));
    trSum += tr;
  }
  const atr = Number((trSum / 14).toFixed(4));
  const volatilityPct = last.close > 0 ? Number(((atr / last.close) * 100).toFixed(3)) : 0;

  // SMA(20) vs SMA(50) bias & momentum
  const slice20 = recent.slice(-20);
  const slice50 = recent.slice(-Math.min(50, recent.length));
  const sma20 = slice20.reduce((s, b) => s + b.close, 0) / slice20.length;
  const sma50 = slice50.reduce((s, b) => s + b.close, 0) / slice50.length;
  const momentumScore = sma50 > 0 ? Number((((sma20 - sma50) / sma50) * 100).toFixed(3)) : 0;

  const highLookback = Math.max(...slice50.map((b) => b.high));
  const lowLookback = Math.min(...slice50.map((b) => b.low));
  const eq = Number(((highLookback + lowLookback) / 2).toFixed(4));
  const span = Math.max(1e-6, highLookback - lowLookback);
  const rangePositionPct = Number((((last.close - lowLookback) / span) * 100).toFixed(1));
  const zone: MarketStructureAnalysis['zone'] =
    rangePositionPct > 55 ? 'premium' : rangePositionPct < 45 ? 'discount' : 'equilibrium';

  const events: StructureEvent[] = [];

  // Swings & BOS/CHOCH + Equal Highs/Lows
  const swingHighs: Array<{ idx: number; price: number; time: string }> = [];
  const swingLows: Array<{ idx: number; price: number; time: string }> = [];
  for (let i = 2; i < recent.length - 2; i++) {
    const b = recent[i];
    if (b.high > recent[i - 1].high && b.high > recent[i - 2].high && b.high >= recent[i + 1].high && b.high >= recent[i + 2].high) {
      swingHighs.push({ idx: i, price: b.high, time: b.time });
    }
    if (b.low < recent[i - 1].low && b.low < recent[i - 2].low && b.low <= recent[i + 1].low && b.low <= recent[i + 2].low) {
      swingLows.push({ idx: i, price: b.low, time: b.time });
    }
  }

  if (swingHighs.length >= 2) {
    const prevH = swingHighs[swingHighs.length - 2];
    const lastH = swingHighs[swingHighs.length - 1];
    if (last.close > lastH.price) {
      events.push({
        type: momentumScore < 0 ? 'CHOCH' : 'BOS',
        direction: 'bullish',
        price: lastH.price,
        time: last.time,
        detail: `Close ${last.close} broke above swing high ${lastH.price}.`,
      });
    }
    if (Math.abs(lastH.price - prevH.price) <= atr * 0.25) {
      events.push({
        type: 'EQH',
        direction: 'bearish',
        price: lastH.price,
        time: lastH.time,
        detail: `Equal highs cluster near ${lastH.price} (resting buy-side liquidity).`,
      });
    }
  }

  if (swingLows.length >= 2) {
    const prevL = swingLows[swingLows.length - 2];
    const lastL = swingLows[swingLows.length - 1];
    if (last.close < lastL.price) {
      events.push({
        type: momentumScore > 0 ? 'CHOCH' : 'BOS',
        direction: 'bearish',
        price: lastL.price,
        time: last.time,
        detail: `Close ${last.close} broke below swing low ${lastL.price}.`,
      });
    }
    if (Math.abs(lastL.price - prevL.price) <= atr * 0.25) {
      events.push({
        type: 'EQL',
        direction: 'bullish',
        price: lastL.price,
        time: lastL.time,
        detail: `Equal lows cluster near ${lastL.price} (resting sell-side liquidity).`,
      });
    }
  }

  // Fair Value Gaps (3-candle imbalances) & Order Blocks + Liquidity Sweeps in last 30 bars
  for (let i = Math.max(2, recent.length - 30); i < recent.length; i++) {
    const c1 = recent[i - 2];
    const c2 = recent[i - 1];
    const c3 = recent[i];
    if (c1.high < c3.low && (c3.low - c1.high) > atr * 0.15) {
      events.push({
        type: 'FVG',
        direction: 'bullish',
        price: Number(((c1.high + c3.low) / 2).toFixed(4)),
        zoneLow: c1.high,
        zoneHigh: c3.low,
        time: c2.time,
        detail: `Bullish FVG imbalance ${c1.high}–${c3.low}.`,
      });
    } else if (c1.low > c3.high && (c1.low - c3.high) > atr * 0.15) {
      events.push({
        type: 'FVG',
        direction: 'bearish',
        price: Number(((c3.high + c1.low) / 2).toFixed(4)),
        zoneLow: c3.high,
        zoneHigh: c1.low,
        time: c2.time,
        detail: `Bearish FVG imbalance ${c3.high}–${c1.low}.`,
      });
    }
    // Order Block heuristic: opposite-color candle immediately before strong displacement candle
    if (c2.close < c2.open && c3.close - c3.open > atr * 1.1) {
      events.push({
        type: 'OB',
        direction: 'bullish',
        price: c2.open,
        zoneLow: c2.low,
        zoneHigh: c2.high,
        time: c2.time,
        detail: `Bullish Order Block zone ${c2.low}–${c2.high} prior to expansion.`,
      });
    } else if (c2.close > c2.open && c2.open - c3.close > atr * 1.1) {
      events.push({
        type: 'OB',
        direction: 'bearish',
        price: c2.open,
        zoneLow: c2.low,
        zoneHigh: c2.high,
        time: c2.time,
        detail: `Bearish Order Block zone ${c2.low}–${c2.high} prior to displacement.`,
      });
    }
  }

  // Liquidity sweep on latest 5 bars vs prior 20-bar high/low
  const prior20 = recent.slice(-25, -5);
  if (prior20.length >= 10) {
    const pHigh = Math.max(...prior20.map((b) => b.high));
    const pLow = Math.min(...prior20.map((b) => b.low));
    const last5 = recent.slice(-5);
    const sweptHigh = last5.find((b) => b.high > pHigh && b.close < pHigh);
    const sweptLow = last5.find((b) => b.low < pLow && b.close > pLow);
    if (sweptHigh) {
      events.push({
        type: 'LIQUIDITY_SWEEP',
        direction: 'bearish',
        price: sweptHigh.high,
        time: sweptHigh.time,
        detail: `Buy-side liquidity sweep above ${pHigh} rejected back below range.`,
      });
    }
    if (sweptLow) {
      events.push({
        type: 'LIQUIDITY_SWEEP',
        direction: 'bullish',
        price: sweptLow.low,
        time: sweptLow.time,
        detail: `Sell-side liquidity sweep below ${pLow} reclaimed back inside range.`,
      });
    }
  }

  // Optional SMT divergence check if correlated pair bars are loaded
  let smtDivergence: MarketStructureAnalysis['smtDivergence'] = null;
  if (pairedBars && pairedBars.length >= 25 && pairedInstrument) {
    const aRecent = recent.slice(-20);
    const bRecent = pairedBars.slice(-20);
    const aNewHigh = aRecent[aRecent.length - 1].high >= Math.max(...aRecent.slice(0, -1).map((x) => x.high));
    const bNewHigh = bRecent[bRecent.length - 1].high >= Math.max(...bRecent.slice(0, -1).map((x) => x.high));
    const aNewLow = aRecent[aRecent.length - 1].low <= Math.min(...aRecent.slice(0, -1).map((x) => x.low));
    const bNewLow = bRecent[bRecent.length - 1].low <= Math.min(...bRecent.slice(0, -1).map((x) => x.low));
    const diverged = (aNewHigh !== bNewHigh) || (aNewLow !== bNewLow);
    smtDivergence = {
      pairedInstrument,
      detected: diverged,
      detail: diverged
        ? `SMT divergence observed between ${instrument} and ${pairedInstrument} at recent 20-bar extremes.`
        : `${instrument} and ${pairedInstrument} confirm correlated highs/lows without SMT divergence.`,
    };
  }

  const bias: MarketStructureAnalysis['bias'] =
    momentumScore > 0.15 ? 'bullish' : momentumScore < -0.15 ? 'bearish' : 'neutral';
  const regime: MarketStructureAnalysis['regime'] =
    volatilityPct > 2.2 ? 'high_volatility' : Math.abs(momentumScore) > 0.35 ? 'trending' : 'ranging';

  const noTradeRecommended =
    bias === 'neutral' && !events.some((e) => e.type === 'LIQUIDITY_SWEEP' || e.type === 'BOS' || e.type === 'CHOCH');

  return {
    instrument,
    timeframe,
    barCount: recent.length,
    lastClose: last.close,
    bias,
    regime,
    session: detectTradingSession(last.time),
    atr,
    volatilityPct,
    momentumScore,
    equilibriumPrice: eq,
    rangePositionPct,
    zone,
    events: events.slice(-14),
    smtDivergence,
    noTradeRecommended,
    noTradeReason: noTradeRecommended
      ? 'Neutral range equilibrium with zero confirmed sweep, BOS, or CHOCH displacement.'
      : undefined,
  };
}

function generateSignalForStrategy(
  bars: OhlcvBar[],
  idx: number,
  strategy: TradingStrategyType
): 'long' | 'short' | null {
  return getStrategyDirectionAtBar(bars, idx, strategy);
}

interface SimulatedTrade {
  rMultiple: number;
  regime: string;
  costPct: number;
}

function evaluateTradeSlice(
  bars: OhlcvBar[],
  startIdx: number,
  endIdx: number,
  config: BacktestConfig
): { trades: SimulatedTrade[]; metrics: BacktestMetrics } {
  const trades: SimulatedTrade[] = [];
  const totalCostBps = config.spreadBps + config.slippageBps * 2;

  for (let i = Math.max(25, startIdx); i < endIdx - 5; i++) {
    const dir = generateSignalForStrategy(bars, i, config.strategy);
    if (!dir) continue;

    // Local ATR(14) stop
    let trSum = 0;
    for (let k = i - 13; k <= i; k++) {
      trSum += Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close));
    }
    const atr = Math.max(1e-6, trSum / 14);
    const entry = bars[i].close;
    const stopDist = atr * 1.2;
    const sl = dir === 'long' ? entry - stopDist : entry + stopDist;
    const tp = dir === 'long' ? entry + stopDist * config.rewardToRiskTarget : entry - stopDist * config.rewardToRiskTarget;

    let outcomeR = 0;
    for (let j = i + 1; j < Math.min(endIdx, i + 18); j++) {
      const b = bars[j];
      if (dir === 'long') {
        if (b.low <= sl) {
          outcomeR = -1;
          break;
        }
        if (b.high >= tp) {
          outcomeR = config.rewardToRiskTarget;
          break;
        }
      } else {
        if (b.high >= sl) {
          outcomeR = -1;
          break;
        }
        if (b.low <= tp) {
          outcomeR = config.rewardToRiskTarget;
          break;
        }
      }
      if (j === Math.min(endIdx, i + 18) - 1) {
        outcomeR = dir === 'long' ? (b.close - entry) / stopDist : (entry - b.close) / stopDist;
      }
    }

    const costR = ((entry * (totalCostBps / 10_000)) / stopDist);
    const netR = outcomeR - costR;
    const sma10 = bars.slice(i - 9, i + 1).reduce((s, x) => s + x.close, 0) / 10;
    const sma20 = bars.slice(i - 19, i + 1).reduce((s, x) => s + x.close, 0) / 20;
    const trendPct = Math.abs((sma10 - sma20) / Math.max(1e-6, sma20)) * 100;
    const regime = (atr / entry) * 100 > 1.8 ? 'high_vol' : trendPct > 0.35 ? 'trending' : 'ranging';

    trades.push({
      rMultiple: Number(netR.toFixed(3)),
      regime,
      costPct: Number((costR * config.riskPerTradePct).toFixed(3)),
    });
    i += 3; // avoid overlapping identical signals
  }

  return { trades, metrics: summarizeTrades(trades, config.riskPerTradePct) };
}

function summarizeTrades(trades: SimulatedTrade[], riskPerTradePct: number): BacktestMetrics {
  if (!trades.length) {
    return {
      trades: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      expectancyR: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      avgRewardToRisk: 0,
      recoveryFactor: 0,
      netReturnPct: 0,
      totalCostsPct: 0,
    };
  }
  const wins = trades.filter((t) => t.rMultiple > 0);
  const losses = trades.filter((t) => t.rMultiple <= 0);
  const grossWin = wins.reduce((s, t) => s + t.rMultiple, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.rMultiple, 0));
  let equity = 100;
  let peak = 100;
  let maxDd = 0;
  for (const t of trades) {
    equity *= 1 + (t.rMultiple * riskPerTradePct) / 100;
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }
  const netReturnPct = Number((equity - 100).toFixed(2));
  const avgWinR = wins.length ? grossWin / wins.length : 0;
  const avgLossR = losses.length ? grossLoss / losses.length : 1;

  return {
    trades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: Number(((wins.length / trades.length) * 100).toFixed(1)),
    expectancyR: Number((trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length).toFixed(3)),
    profitFactor: grossLoss > 0 ? Number((grossWin / grossLoss).toFixed(2)) : grossWin > 0 ? 9.99 : 0,
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    avgRewardToRisk: Number((avgWinR / Math.max(0.01, avgLossR)).toFixed(2)),
    recoveryFactor: maxDd > 0 ? Number((netReturnPct / maxDd).toFixed(2)) : netReturnPct > 0 ? 9.99 : 0,
    netReturnPct,
    totalCostsPct: Number(trades.reduce((s, t) => s + t.costPct, 0).toFixed(2)),
  };
}

function deterministicSeededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function runStrategyBacktest(
  state: AscentEcosystemState,
  config: BacktestConfig,
  overrideBars?: OhlcvBar[]
): BacktestReport {
  const feed = state.marketFeeds[config.instrument];
  const bars = overrideBars && overrideBars.length ? overrideBars : feed?.bars || [];
  if (bars.length < 40) {
    throw new Error(
      `Need at least 40 OHLCV bars to validate "${config.strategy}" cleanly (currently have ${bars.length}). Fetch or import market bars first.`
    );
  }

  const splitIdx = Math.max(25, Math.min(bars.length - 12, Math.floor(bars.length * config.inSampleRatio)));
  const fullEval = evaluateTradeSlice(bars, 25, bars.length, config);
  const inEval = evaluateTradeSlice(bars, 25, splitIdx, config);
  const oosEval = evaluateTradeSlice(bars, splitIdx, bars.length, config);

  // 3-fold Walk-Forward
  const span = Math.floor((bars.length - 25) / 3);
  const walkForwardWindows = [0, 1, 2].map((w) => {
    const a = 25 + w * span;
    const b = w === 2 ? bars.length : a + span;
    const sl = evaluateTradeSlice(bars, a, b, config);
    return {
      window: `Fold ${w + 1}`,
      trades: sl.metrics.trades,
      expectancyR: sl.metrics.expectancyR,
      maxDrawdownPct: sl.metrics.maxDrawdownPct,
    };
  });

  // Deterministic Monte Carlo resampling (250 trade-sequence shuffles)
  const rng = deterministicSeededRng(bars.length + fullEval.trades.length * 17);
  const mcReturns: number[] = [];
  const mcDrawdowns: number[] = [];
  const baseTrades = fullEval.trades;
  for (let run = 0; run < 250; run++) {
    let eq = 100;
    let pk = 100;
    let mdd = 0;
    for (let k = 0; k < baseTrades.length; k++) {
      const pick = baseTrades[Math.floor(rng() * baseTrades.length)];
      eq *= 1 + (pick.rMultiple * config.riskPerTradePct) / 100;
      if (eq > pk) pk = eq;
      const dd = ((pk - eq) / pk) * 100;
      if (dd > mdd) mdd = dd;
    }
    mcReturns.push(eq - 100);
    mcDrawdowns.push(mdd);
  }
  mcReturns.sort((a, b) => a - b);
  mcDrawdowns.sort((a, b) => a - b);

  // Sensitivity across R:R parameters
  const sensitivity = [1.5, 2.0, 2.5].map((rr) => {
    const res = evaluateTradeSlice(bars, 25, bars.length, { ...config, rewardToRiskTarget: rr });
    return {
      label: `R:R 1:${rr}`,
      rewardToRisk: rr,
      netReturnPct: res.metrics.netReturnPct,
      profitFactor: res.metrics.profitFactor,
    };
  });

  // Regime comparison
  const regimes = ['trending', 'ranging', 'high_vol'];
  const regimeComparison = regimes.map((rg) => {
    const subset = baseTrades.filter((t) => t.regime === rg);
    const m = summarizeTrades(subset, config.riskPerTradePct);
    return { regime: rg, trades: m.trades, winRatePct: m.winRatePct, expectancyR: m.expectancyR };
  });

  // Overfitting check
  const overfittingNotes: string[] = [];
  if (fullEval.metrics.trades < 12) {
    overfittingNotes.push(`Small sample size (${fullEval.metrics.trades} trades); results lack statistical significance.`);
  }
  if (inEval.metrics.expectancyR > 0.2 && oosEval.metrics.expectancyR <= 0) {
    overfittingNotes.push('In-sample profitability degraded to non-positive out-of-sample expectancy.');
  }
  const profitableFolds = walkForwardWindows.filter((w) => w.expectancyR > 0).length;
  if (profitableFolds <= 1) {
    overfittingNotes.push(`Only ${profitableFolds}/3 walk-forward windows achieved positive expectancy.`);
  }

  const overfittingRisk: BacktestReport['overfittingRisk'] =
    overfittingNotes.length >= 2 ? 'high' : overfittingNotes.length === 1 ? 'moderate' : 'low';

  const noTradeVerdict =
    fullEval.metrics.trades < 5 ||
    oosEval.metrics.expectancyR <= 0 ||
    fullEval.metrics.profitFactor < 1.05 ||
    overfittingRisk === 'high';

  const report: BacktestReport = {
    id: ascentUid('bt'),
    executedAt: new Date().toISOString(),
    config,
    dataSource: feed?.provider || 'User Historical Bars',
    barCount: bars.length,
    overall: fullEval.metrics,
    inSample: inEval.metrics,
    outOfSample: oosEval.metrics,
    walkForwardWindows,
    monteCarlo: {
      iterations: 250,
      medianReturnPct: Number((mcReturns[125] || 0).toFixed(2)),
      p5DrawdownPct: Number((mcDrawdowns[12] || 0).toFixed(2)),
      p95DrawdownPct: Number((mcDrawdowns[237] || 0).toFixed(2)),
      riskOf20PctDrawdownPct: Number(
        ((mcDrawdowns.filter((d) => d >= 20).length / 250) * 100).toFixed(1)
      ),
    },
    sensitivity,
    regimeComparison,
    overfittingRisk,
    overfittingNotes: overfittingNotes.length ? overfittingNotes : ['Out-of-sample and walk-forward folds remain aligned.'],
    noTradeVerdict,
    verdictSummary: noTradeVerdict
      ? 'NO-TRADE RECOMMENDED: Out-of-sample expectancy or sample robustness does not justify live simulation.'
      : `HYPOTHESIS PASSES BENCHMARK: OOS Expectancy ${oosEval.metrics.expectancyR}R (PF ${oosEval.metrics.profitFactor}). Continue monitoring for regime drift.`,
  };

  state.backtests.unshift(report);
  state.backtests = state.backtests.slice(0, 30);

  // Adaptive record
  state.adaptiveHistory.unshift({
    id: ascentUid('adp'),
    at: report.executedAt,
    module: `trading:${config.strategy}`,
    hypothesisOrVersion: `${config.instrument} ${config.timeframe} (${config.strategy})`,
    predictionSummary: `In-sample ${inEval.metrics.expectancyR}R`,
    observedOutcome: `OOS ${oosEval.metrics.expectancyR}R (${oosEval.metrics.trades} trades)`,
    weaknessIdentified: overfittingNotes[0] || 'None flagged',
    recommendedAdjustment: noTradeVerdict ? 'Hold NO-TRADE discipline or gather larger sample.' : 'Retain baseline parameters with regular walk-forward review.',
    status: noTradeVerdict ? 'tested_rolled_back' : 'tested_retained',
  });
  state.adaptiveHistory = state.adaptiveHistory.slice(0, 60);

  appendAscentAudit(state, 'strategy_lab', `Validated ${config.strategy} on ${config.instrument} (${bars.length} bars) -> ${noTradeVerdict ? 'NO-TRADE' : 'PASS'}.`);
  return report;
}

/**
 * Independent Risk Intelligence Gate. Evaluates proposed order independently of strategy appeal,
 * forbids Martingale/loss-recovery sizing, requires Stop-Loss & Invalidation, and can reject trades.
 */
export function evaluateAndExecuteSimulatedTrade(
  state: AscentEcosystemState,
  params: {
    accountId: string;
    instrument: string;
    timeframe: TradingTimeframe;
    strategy: TradingStrategyType;
    direction: 'long' | 'short';
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    invalidationCondition: string;
    riskPct: number;
    rationale: string;
    supportingEvidence: string[];
    contradictoryEvidence: string[];
    requestedLossRecoveryIncrease?: boolean;
  }
): {
  decision: TradingDecisionRecord;
  riskEvent: RiskEvent;
  position: SimPosition | null;
} {
  const now = new Date().toISOString();
  const account: SimAccount =
    state.accounts.find((a) => a.id === params.accountId) || state.accounts[0];
  const cfg = state.riskConfig;

  const feed = state.marketFeeds[params.instrument];
  const structure = analyzeMarketStructure(params.instrument, params.timeframe, feed?.bars || []);

  const reject = (reason: string, ruleTriggered: string) => {
    const decision: TradingDecisionRecord = {
      id: ascentUid('dec'),
      instrument: params.instrument,
      dateTime: now,
      session: structure.session,
      marketBias: structure.bias,
      timeframe: params.timeframe,
      marketStructure: `${structure.regime} (${structure.zone}, ATR ${structure.atr})`,
      strategyApplied: params.strategy,
      supportingEvidence: params.supportingEvidence.length ? params.supportingEvidence : ['User submitted candidate setup'],
      contradictoryEvidence: params.contradictoryEvidence,
      observation: `Last close ${params.entryPrice}; ATR volatility ${structure.volatilityPct}%.`,
      interpretation: params.rationale || 'Candidate setup evaluated against independent risk rules.',
      prediction: `${params.direction.toUpperCase()} toward TP ${params.takeProfit}`,
      proposedEntry: params.entryPrice,
      invalidationCondition: params.invalidationCondition || 'MISSING',
      stopLoss: params.stopLoss,
      takeProfit: params.takeProfit,
      rewardToRisk: computeRR(params.entryPrice, params.stopLoss, params.takeProfit),
      estimatedCostsBps: 4,
      rationale: params.rationale,
      confidencePct: 0,
      uncertaintyNotes: `Rejected by Independent Risk Intelligence: ${reason}`,
      riskDecision: 'rejected',
      riskReason: reason,
      simulationMode: state.simulationMode,
      subsequentOutcome: 'not_taken',
    };
    const ev: RiskEvent = {
      id: ascentUid('rsk'),
      at: now,
      severity: ruleTriggered === 'loss_recovery_forbidden' || ruleTriggered === 'emergency_shutdown' ? 'critical' : 'warning',
      action: 'rejected',
      instrument: params.instrument,
      reason,
      ruleTriggered,
    };
    state.decisions.unshift(decision);
    state.riskEvents.unshift(ev);
    appendAscentAudit(state, 'risk_engine', `REJECTED simulated ${params.instrument} trade: ${reason}`);
    return { decision, riskEvent: ev, position: null };
  };

  // Hard invariant checks
  if (cfg.emergencyShutdown) {
    return reject('Emergency risk shutdown is active.', 'emergency_shutdown');
  }
  if (params.requestedLossRecoveryIncrease || (account.consecutiveLosses > 0 && params.riskPct > cfg.maxRiskPerTradePct)) {
    return reject('Loss-recovery / post-loss sizing increases are strictly forbidden.', 'loss_recovery_forbidden');
  }
  if (state.simulationMode === 'analyst') {
    return reject('Analyst Mode is observation-only; switch Simulation Mode to Supervised or Autonomous to log virtual orders.', 'analyst_mode_read_only');
  }
  if (!Number.isFinite(params.stopLoss) || params.stopLoss <= 0 || params.stopLoss === params.entryPrice) {
    return reject('Valid Stop-Loss distinct from entry price is mandatory.', 'missing_stop_loss');
  }
  if (params.direction === 'long' && params.stopLoss >= params.entryPrice) {
    return reject('Long trade Stop-Loss must be strictly below entry price.', 'invalid_stop_direction');
  }
  if (params.direction === 'short' && params.stopLoss <= params.entryPrice) {
    return reject('Short trade Stop-Loss must be strictly above entry price.', 'invalid_stop_direction');
  }
  if (!params.invalidationCondition || params.invalidationCondition.trim().length < 8) {
    return reject('Explicit market invalidation condition (>= 8 chars) is required before entry.', 'missing_invalidation');
  }
  if (params.riskPct <= 0 || params.riskPct > cfg.maxRiskPerTradePct) {
    return reject(`Requested risk ${params.riskPct}% exceeds cap (${cfg.maxRiskPerTradePct}%).`, 'max_risk_per_trade');
  }
  const dailyLossPct = account.dailyPnlUsd < 0 ? (Math.abs(account.dailyPnlUsd) / account.startingBalanceUsd) * 100 : 0;
  if (dailyLossPct >= cfg.maxDailyLossPct) {
    return reject(`Daily loss limit reached (${dailyLossPct.toFixed(2)}% >= ${cfg.maxDailyLossPct}%).`, 'max_daily_loss');
  }
  const ddPct = ((account.peakEquityUsd - account.equityUsd) / Math.max(1, account.peakEquityUsd)) * 100;
  if (ddPct >= cfg.maxDrawdownPct) {
    return reject(`Maximum drawdown breach (${ddPct.toFixed(2)}% >= ${cfg.maxDrawdownPct}%).`, 'max_drawdown');
  }
  if (account.consecutiveLosses >= cfg.maxConsecutiveLosses) {
    return reject(`Consecutive loss limit reached (${account.consecutiveLosses} >= ${cfg.maxConsecutiveLosses}).`, 'consecutive_losses');
  }
  const openPositions = state.positions.filter((p) => p.status === 'open');
  const openExposurePct = openPositions.reduce((s, p) => s + p.riskPct, 0);
  if (openExposurePct + params.riskPct > cfg.maxTotalExposurePct) {
    return reject(`Total open portfolio risk (${(openExposurePct + params.riskPct).toFixed(2)}%) exceeds limit (${cfg.maxTotalExposurePct}%).`, 'total_exposure');
  }
  const correlatedCount = openPositions.filter((p) => {
    const instMeta = state.instruments.find((i) => i.symbol === p.instrument);
    return p.instrument === params.instrument || instMeta?.correlatedPair === params.instrument;
  }).length;
  if (correlatedCount >= cfg.maxCorrelatedPositions) {
    return reject(`Correlated open position limit reached (${correlatedCount} >= ${cfg.maxCorrelatedPositions}).`, 'correlated_positions');
  }
  if (structure.volatilityPct > cfg.maxVolatilityPct) {
    return reject(`Abnormal volatility (${structure.volatilityPct}% > ${cfg.maxVolatilityPct}% cap).`, 'volatility_spike');
  }

  // Approved: Create traceable decision record + simulated position
  const rr = computeRR(params.entryPrice, params.stopLoss, params.takeProfit);
  const decision: TradingDecisionRecord = {
    id: ascentUid('dec'),
    instrument: params.instrument,
    dateTime: now,
    session: structure.session,
    marketBias: structure.bias,
    timeframe: params.timeframe,
    marketStructure: `${structure.regime} (${structure.zone}, ATR ${structure.atr})`,
    strategyApplied: params.strategy,
    supportingEvidence: params.supportingEvidence.length ? params.supportingEvidence : [`${params.strategy} criteria aligned on ${params.timeframe}`],
    contradictoryEvidence: params.contradictoryEvidence.length ? params.contradictoryEvidence : ['Macro/headline slippage risk remains unpriced'],
    observation: `Entry ${params.entryPrice}, SL ${params.stopLoss}, TP ${params.takeProfit}, ATR ${structure.atr}.`,
    interpretation: params.rationale || `${params.strategy} setup within ${structure.zone} zone.`,
    prediction: `Expect ${params.direction} continuation with ${rr}:1 reward-to-risk.`,
    proposedEntry: params.entryPrice,
    invalidationCondition: params.invalidationCondition.trim(),
    stopLoss: params.stopLoss,
    takeProfit: params.takeProfit,
    rewardToRisk: rr,
    estimatedCostsBps: 4,
    rationale: params.rationale,
    confidencePct: Math.min(78, Math.max(45, 50 + (structure.events.length * 3))),
    uncertaintyNotes: 'Simulated paper trade only; slippage may vary during session opens.',
    riskDecision: 'approved',
    riskReason: `Passed all ${Object.keys(cfg).length} risk gates (${params.riskPct}% risk, RR ${rr}:1).`,
    simulationMode: state.simulationMode,
    subsequentOutcome: 'pending',
  };

  const position: SimPosition = {
    id: ascentUid('pos'),
    accountId: account.id,
    decisionId: decision.id,
    instrument: params.instrument,
    direction: params.direction,
    entryPrice: params.entryPrice,
    stopLoss: params.stopLoss,
    takeProfit: params.takeProfit,
    riskPct: params.riskPct,
    notionalUsd: Number(((account.balanceUsd * params.riskPct) / 100).toFixed(2)),
    strategy: params.strategy,
    openedAt: now,
    status: 'open',
  };

  const riskEvent: RiskEvent = {
    id: ascentUid('rsk'),
    at: now,
    severity: 'info',
    action: 'approved',
    instrument: params.instrument,
    reason: `Approved simulated ${params.direction} ${params.instrument} @ ${params.entryPrice} (${params.riskPct}% risk).`,
  };

  state.decisions.unshift(decision);
  state.positions.unshift(position);
  state.riskEvents.unshift(riskEvent);
  upsertAscentAlert(state, {
    category: 'informational',
    module: 'trading',
    dedupeKey: `sim_open_${decision.id}`,
    expiresAt: new Date(Date.now() + 12 * 3600_000).toISOString(),
    whatHappened: `Simulated ${params.direction.toUpperCase()} opened on ${params.instrument} @ ${params.entryPrice}.`,
    whereHappened: `Simulation Desk (${account.name})`,
    whenHappened: now,
    source: 'ASCENT Simulation & Risk Engine',
    reliabilityNote: 'Virtual paper execution only; zero real-money brokerage involvement.',
    relevanceNote: `Risk ${params.riskPct}% · SL ${params.stopLoss} · TP ${params.takeProfit}`,
    knownAndUnknown: 'Stop and invalidation defined; realized slippage outside simulation unknown.',
    expectedDuration: `Timeframe ${params.timeframe}`,
    officialRecommendations: 'Monitor invalidation condition; never widen stop-loss after entry.',
  });
  appendAscentAudit(state, 'trading_desk', `Opened simulated ${params.direction} ${params.instrument} on "${account.name}".`);
  return { decision, riskEvent, position };
}

export function closeSimulatedPosition(
  state: AscentEcosystemState,
  positionId: string,
  exitPrice: number
): SimPosition {
  const pos = state.positions.find((p) => p.id === positionId && p.status === 'open');
  if (!pos) throw new Error('Open simulated position not found.');
  const account = state.accounts.find((a) => a.id === pos.accountId) || state.accounts[0];
  const stopDist = Math.max(1e-6, Math.abs(pos.entryPrice - pos.stopLoss));
  const rawMove = pos.direction === 'long' ? exitPrice - pos.entryPrice : pos.entryPrice - exitPrice;
  const rRealized = rawMove / stopDist;
  const riskUsd = (account.balanceUsd * pos.riskPct) / 100;
  const pnlUsd = Number((rRealized * riskUsd).toFixed(2));

  pos.status = 'closed';
  pos.closedAt = new Date().toISOString();
  pos.exitPrice = exitPrice;
  pos.pnlUsd = pnlUsd;

  account.balanceUsd = Number((account.balanceUsd + pnlUsd).toFixed(2));
  account.equityUsd = account.balanceUsd;
  account.dailyPnlUsd = Number((account.dailyPnlUsd + pnlUsd).toFixed(2));
  if (account.equityUsd > account.peakEquityUsd) account.peakEquityUsd = account.equityUsd;
  account.consecutiveLosses = pnlUsd < 0 ? account.consecutiveLosses + 1 : 0;

  const dec = state.decisions.find((d) => d.id === pos.decisionId);
  if (dec) {
    dec.subsequentOutcome = pnlUsd > 0 ? 'win' : pnlUsd < 0 ? 'loss' : 'breakeven';
    dec.realizedPnlUsd = pnlUsd;
  }

  appendAscentAudit(state, 'trading_desk', `Closed simulated ${pos.instrument} @ ${exitPrice} (PnL: $${pnlUsd}).`);
  return pos;
}

function computeRR(entry: number, sl: number, tp: number): number {
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(tp - entry);
  return risk > 0 ? Number((reward / risk).toFixed(2)) : 0;
}

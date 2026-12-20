import type { OhlcvBar, TradingStrategyType } from '../types/ascent.ts';

export type StrategySignalAction = 'buy' | 'sell' | 'no_trade';

export interface StrategyRuleCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface StrategyDescriptor {
  id: TradingStrategyType;
  label: string;
  shortLabel: string;
  group: 'Classical' | 'ICT';
  ruleSummary: string;
}

export const TRADING_STRATEGY_CATALOG: StrategyDescriptor[] = [
  {
    id: 'trend_following',
    label: 'Trend Following (MA Alignment)',
    shortLabel: 'Trend Following',
    group: 'Classical',
    ruleSummary: 'SMA(8) aligned with SMA(20), price on trend side, and candle breaks prior high/low or closes with trend momentum.',
  },
  {
    id: 'breakout',
    label: 'Range Breakout',
    shortLabel: 'Range Breakout',
    group: 'Classical',
    ruleSummary: 'Close decisively breaks above/below the prior 15-bar high/low range with body expansion >= 0.4 ATR.',
  },
  {
    id: 'mean_reversion',
    label: 'Mean Reversion',
    shortLabel: 'Mean Reversion',
    group: 'Classical',
    ruleSummary: 'Price tests outer 18% extreme of 15-bar range and prints an opposite rejection candle toward range equilibrium.',
  },
  {
    id: 'momentum',
    label: 'Momentum Impulse',
    shortLabel: 'Momentum',
    group: 'Classical',
    ruleSummary: 'Displacement candle body >= 0.85 ATR, close near candle extreme, aligned SMA(8) slope, and 5-bar ROC confirmation.',
  },
  {
    id: 'ict_bos_choch',
    label: 'ICT BOS / CHOCH Structure Shift',
    shortLabel: 'ICT BOS / CHOCH',
    group: 'ICT',
    ruleSummary: 'Candle closes beyond the most recent confirmed 2-bar pivot swing high (bullish) or swing low (bearish).',
  },
  {
    id: 'ict_fvg',
    label: 'ICT Fair Value Gap (FVG)',
    shortLabel: 'ICT FVG',
    group: 'ICT',
    ruleSummary: '3-candle imbalance gap (> 0.15 ATR) in recent bars with trend/momentum alignment or active gap reclaim.',
  },
  {
    id: 'ict_order_block',
    label: 'ICT Order Block (OB)',
    shortLabel: 'ICT Order Block',
    group: 'ICT',
    ruleSummary: 'Price retests and rejects the last opposite-color candle prior to a strong (> 1.0 ATR) displacement candle.',
  },
  {
    id: 'ict_liquidity_sweep',
    label: 'ICT Liquidity Sweep / Stop Hunt',
    shortLabel: 'ICT Sweep',
    group: 'ICT',
    ruleSummary: 'Wick sweeps above/below the prior 15-bar liquidity pool and closes back inside the range (stop hunt reversal).',
  },
  {
    id: 'ict_eqh_eql',
    label: 'ICT Equal Highs / Equal Lows (EQH/EQL)',
    shortLabel: 'ICT EQH / EQL',
    group: 'ICT',
    ruleSummary: 'Clustered pivot highs/lows within 0.30 ATR form resting liquidity; triggers on sweep-and-reclaim rejection.',
  },
  {
    id: 'ict_premium_discount',
    label: 'ICT Premium / Discount Equilibrium',
    shortLabel: 'ICT Prem / Disc',
    group: 'ICT',
    ruleSummary: 'Buy only in Discount (< 45% of dealing range) with bullish confirmation; sell only in Premium (> 55%) with bearish confirmation.',
  },
  {
    id: 'ict_smt_divergence',
    label: 'ICT SMT Divergence',
    shortLabel: 'ICT SMT',
    group: 'ICT',
    ruleSummary: 'Compares 20-bar extremes against the correlated pair; requires loaded paired OHLCV data to confirm divergence.',
  },
  {
    id: 'ict_market_maker',
    label: 'ICT Market Maker Model',
    shortLabel: 'ICT Market Maker',
    group: 'ICT',
    ruleSummary: '4-stage MMBM/MMSM sequence: consolidation range -> stop raid sweep -> displacement shift across EQ -> continuation close.',
  },
];

export interface StrategyAnalysisResult {
  strategy: TradingStrategyType;
  strategyLabel: string;
  action: StrategySignalAction;
  direction: 'long' | 'short' | null;
  confidencePct: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  rewardToRisk: number;
  atr: number;
  invalidationCondition: string;
  rationale: string;
  supportingEvidence: string[];
  contradictoryEvidence: string[];
  rules: StrategyRuleCheck[];
  barTime: string;
}

export interface MultiStrategyScanResult {
  results: StrategyAnalysisResult[];
  buySignals: StrategyAnalysisResult[];
  sellSignals: StrategyAnalysisResult[];
  bestSignal: StrategyAnalysisResult | null;
  netAction: StrategySignalAction;
  summary: string;
}

function roundPrice(p: number): number {
  if (!Number.isFinite(p)) return 0;
  if (Math.abs(p) >= 1000) return Number(p.toFixed(2));
  if (Math.abs(p) >= 10) return Number(p.toFixed(3));
  return Number(p.toFixed(5));
}

function computeAtrAt(bars: OhlcvBar[], idx: number, period = 14): number {
  const start = Math.max(1, idx - period + 1);
  let sum = 0;
  let count = 0;
  for (let i = start; i <= idx; i++) {
    const c = bars[i];
    const p = bars[i - 1];
    sum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    count++;
  }
  return count > 0 ? sum / count : Math.max(1e-6, bars[idx].high - bars[idx].low);
}

function findPivots(bars: OhlcvBar[], start: number, end: number) {
  const highs: Array<{ idx: number; price: number }> = [];
  const lows: Array<{ idx: number; price: number }> = [];
  for (let i = Math.max(2, start); i <= Math.min(bars.length - 3, end); i++) {
    const b = bars[i];
    if (
      b.high > bars[i - 1].high &&
      b.high > bars[i - 2].high &&
      b.high >= bars[i + 1].high &&
      b.high >= bars[i + 2].high
    ) {
      highs.push({ idx: i, price: b.high });
    }
    if (
      b.low < bars[i - 1].low &&
      b.low < bars[i - 2].low &&
      b.low <= bars[i + 1].low &&
      b.low <= bars[i + 2].low
    ) {
      lows.push({ idx: i, price: b.low });
    }
  }
  return { highs, lows };
}

function sma(bars: OhlcvBar[], endIdx: number, len: number): number {
  const start = Math.max(0, endIdx - len + 1);
  let sum = 0;
  let count = 0;
  for (let i = start; i <= endIdx; i++) {
    sum += bars[i].close;
    count++;
  }
  return count > 0 ? sum / count : bars[endIdx].close;
}

function buildPlan(
  entry: number,
  dir: 'long' | 'short',
  stopAnchor: number | null,
  atr: number,
  rrTarget: number,
  takeProfitAnchor?: number | null
): { stopLoss: number; takeProfit: number; rewardToRisk: number } {
  const minStop = Math.max(atr * 0.6, entry * 0.0012);
  const maxStop = Math.max(atr * 2.5, entry * 0.025);
  const rawDist =
    stopAnchor !== null
      ? dir === 'long'
        ? entry - stopAnchor + atr * 0.2
        : stopAnchor - entry + atr * 0.2
      : atr * 1.2;
  const stopDist = Math.min(maxStop, Math.max(minStop, rawDist));
  const stopLoss = roundPrice(dir === 'long' ? entry - stopDist : entry + stopDist);
  const defaultTp = dir === 'long' ? entry + stopDist * rrTarget : entry - stopDist * rrTarget;

  let takeProfit = roundPrice(defaultTp);
  if (takeProfitAnchor && Number.isFinite(takeProfitAnchor)) {
    const anchorDist = dir === 'long' ? takeProfitAnchor - entry : entry - takeProfitAnchor;
    if (anchorDist >= stopDist * 1.35) {
      takeProfit = roundPrice(takeProfitAnchor);
    }
  }

  const finalRisk = Math.abs(entry - stopLoss);
  const finalReward = Math.abs(takeProfit - entry);
  const rewardToRisk = finalRisk > 0 ? Number((finalReward / finalRisk).toFixed(2)) : 0;
  return { stopLoss, takeProfit, rewardToRisk };
}

function pctScore(rules: StrategyRuleCheck[]): number {
  if (!rules.length) return 0;
  const passed = rules.filter((r) => r.passed).length;
  return Math.round((passed / rules.length) * 100);
}

/**
 * Analyzes a chart up to bar `idx` (defaults to latest bar) strictly according to the
 * rules of the specified strategy. Never fabricates a buy/sell when rules are not met.
 */
export function evaluateStrategyAtBar(
  bars: OhlcvBar[],
  strategy: TradingStrategyType,
  options?: {
    idx?: number;
    rrTarget?: number;
    pairedBars?: OhlcvBar[];
    pairedInstrument?: string;
    instrument?: string;
  }
): StrategyAnalysisResult {
  const desc = TRADING_STRATEGY_CATALOG.find((s) => s.id === strategy) || TRADING_STRATEGY_CATALOG[0];
  const rrTarget = Math.max(1.3, options?.rrTarget ?? 2.0);
  const idx = options?.idx ?? bars.length - 1;
  const instrument = options?.instrument || 'Instrument';

  if (!bars || bars.length < 25 || idx < 24 || idx >= bars.length) {
    return {
      strategy,
      strategyLabel: desc.label,
      action: 'no_trade',
      direction: null,
      confidencePct: 0,
      entryPrice: bars?.[bars.length - 1]?.close || 0,
      stopLoss: 0,
      takeProfit: 0,
      rewardToRisk: 0,
      atr: 0,
      invalidationCondition: 'Load at least 25 OHLCV bars before evaluating strategy rules.',
      rationale: `Insufficient bars (${bars?.length || 0}/25 required) to evaluate ${desc.shortLabel}.`,
      supportingEvidence: [],
      contradictoryEvidence: [`Only ${bars?.length || 0} bars loaded (minimum 25 required).`],
      rules: [
        {
          label: 'Minimum chart history (25 bars)',
          passed: false,
          detail: `${bars?.length || 0} bars loaded.`,
        },
      ],
      barTime: bars?.[bars.length - 1]?.time || new Date().toISOString(),
    };
  }

  const cur = bars[idx];
  const prev = bars[idx - 1];
  const prev2 = bars[idx - 2];
  const entry = roundPrice(cur.close);
  const atr = computeAtrAt(bars, idx, 14);
  const sma8 = sma(bars, idx, 8);
  const sma8Prev = sma(bars, idx - 2, 8);
  const sma20 = sma(bars, idx, 20);
  const sma50 = sma(bars, idx, Math.min(50, idx + 1));

  // Prior 15-bar liquidity range (excluding current candle)
  const prior15 = bars.slice(Math.max(0, idx - 15), idx);
  const hi15 = Math.max(...prior15.map((b) => b.high));
  const lo15 = Math.min(...prior15.map((b) => b.low));
  const span15 = Math.max(1e-6, hi15 - lo15);
  const eq15 = (hi15 + lo15) / 2;

  // Dealing range (50 bars or available)
  const dealingSlice = bars.slice(Math.max(0, idx - Math.min(49, idx)), idx + 1);
  const rangeHi = Math.max(...dealingSlice.map((b) => b.high));
  const rangeLo = Math.min(...dealingSlice.map((b) => b.low));
  const rangeSpan = Math.max(1e-6, rangeHi - rangeLo);
  const rangePosPct = Number((((cur.close - rangeLo) / rangeSpan) * 100).toFixed(1));
  const rangeEq = (rangeHi + rangeLo) / 2;

  const candleBody = cur.close - cur.open;
  const candleRange = Math.max(1e-6, cur.high - cur.low);
  const closePosInBar = (cur.close - cur.low) / candleRange;
  const roc5 = bars[idx - 5].close > 0 ? ((cur.close - bars[idx - 5].close) / bars[idx - 5].close) * 100 : 0;

  let direction: 'long' | 'short' | null = null;
  let stopAnchor: number | null = null;
  let tpAnchor: number | null = null;
  let invalidation = '';
  let rationale = '';
  let rules: StrategyRuleCheck[] = [];

  switch (strategy) {
    case 'trend_following': {
      const bullAlign = sma8 > sma20 && cur.close > sma20;
      const bearAlign = sma8 < sma20 && cur.close < sma20;
      const bullTrigger = cur.close > prev.high || (cur.low <= sma8 * 1.002 && cur.close > cur.open && cur.close > sma8);
      const bearTrigger = cur.close < prev.low || (cur.high >= sma8 * 0.998 && cur.close < cur.open && cur.close < sma8);
      const bullSlope = sma8 >= sma8Prev && sma20 >= sma50 * 0.998;
      const bearSlope = sma8 <= sma8Prev && sma20 <= sma50 * 1.002;

      if (bullAlign && bullTrigger && bullSlope) {
        direction = 'long';
        stopAnchor = Math.min(prev.low, cur.low, sma20);
        invalidation = `Close below SMA(20) (${roundPrice(sma20)}) or swing low ${roundPrice(Math.min(prev.low, cur.low))}`;
        rationale = `Bullish MA alignment (SMA8 ${roundPrice(sma8)} > SMA20 ${roundPrice(sma20)}) with upward momentum trigger.`;
      } else if (bearAlign && bearTrigger && bearSlope) {
        direction = 'short';
        stopAnchor = Math.max(prev.high, cur.high, sma20);
        invalidation = `Close above SMA(20) (${roundPrice(sma20)}) or swing high ${roundPrice(Math.max(prev.high, cur.high))}`;
        rationale = `Bearish MA alignment (SMA8 ${roundPrice(sma8)} < SMA20 ${roundPrice(sma20)}) with downward momentum trigger.`;
      }
      rules = [
        {
          label: 'SMA(8) vs SMA(20) alignment',
          passed: bullAlign || bearAlign,
          detail: `SMA8 ${roundPrice(sma8)} vs SMA20 ${roundPrice(sma20)} | Close ${entry}`,
        },
        {
          label: 'Macro slope filter (SMA8 & SMA20 vs SMA50)',
          passed: bullAlign ? bullSlope : bearAlign ? bearSlope : false,
          detail: `SMA8 prev ${roundPrice(sma8Prev)} | SMA50 ${roundPrice(sma50)}`,
        },
        {
          label: 'Entry trigger (prior high/low break or MA bounce)',
          passed: bullAlign ? bullTrigger : bearAlign ? bearTrigger : false,
          detail: `Close ${entry} vs Prev H/L ${roundPrice(prev.high)} / ${roundPrice(prev.low)}`,
        },
      ];
      break;
    }

    case 'breakout': {
      const bullBreak = cur.close > hi15;
      const bearBreak = cur.close < lo15;
      const expansionOk = Math.abs(candleBody) >= atr * 0.4;
      const bullCloseHigh = closePosInBar >= 0.6;
      const bearCloseLow = closePosInBar <= 0.4;

      if (bullBreak && expansionOk && bullCloseHigh) {
        direction = 'long';
        stopAnchor = hi15 - atr * 0.6;
        invalidation = `Close back inside prior 15-bar range below ${roundPrice(hi15)}`;
        rationale = `Decisive upside breakout above 15-bar high (${roundPrice(hi15)}) with expansion candle.`;
      } else if (bearBreak && expansionOk && bearCloseLow) {
        direction = 'short';
        stopAnchor = lo15 + atr * 0.6;
        invalidation = `Close back inside prior 15-bar range above ${roundPrice(lo15)}`;
        rationale = `Decisive downside breakout below 15-bar low (${roundPrice(lo15)}) with expansion candle.`;
      }
      rules = [
        {
          label: 'Close beyond 15-bar range extreme',
          passed: bullBreak || bearBreak,
          detail: `Close ${entry} vs range [${roundPrice(lo15)} – ${roundPrice(hi15)}]`,
        },
        {
          label: 'Displacement body >= 0.4 ATR',
          passed: expansionOk,
          detail: `Body ${roundPrice(Math.abs(candleBody))} vs min ${roundPrice(atr * 0.4)}`,
        },
        {
          label: 'Strong close near breakout extreme',
          passed: bullBreak ? bullCloseHigh : bearBreak ? bearCloseLow : false,
          detail: `Close position in bar: ${Math.round(closePosInBar * 100)}%`,
        },
      ];
      break;
    }

    case 'mean_reversion': {
      const lowerZone = lo15 + span15 * 0.18;
      const upperZone = hi15 - span15 * 0.18;
      const nearLow = cur.low <= lowerZone || cur.close <= lowerZone;
      const nearHigh = cur.high >= upperZone || cur.close >= upperZone;
      const bullReject = cur.close > cur.open && closePosInBar >= 0.55;
      const bearReject = cur.close < cur.open && closePosInBar <= 0.45;
      const notExtremeRun = Math.abs(candleBody) < atr * 2.2;

      if (nearLow && bullReject && notExtremeRun) {
        direction = 'long';
        stopAnchor = Math.min(cur.low, lo15) - atr * 0.25;
        tpAnchor = eq15;
        invalidation = `Close below range low ${roundPrice(Math.min(cur.low, lo15))}`;
        rationale = `Bullish rejection at lower 15-bar range extreme targeting mean equilibrium (${roundPrice(eq15)}).`;
      } else if (nearHigh && bearReject && notExtremeRun) {
        direction = 'short';
        stopAnchor = Math.max(cur.high, hi15) + atr * 0.25;
        tpAnchor = eq15;
        invalidation = `Close above range high ${roundPrice(Math.max(cur.high, hi15))}`;
        rationale = `Bearish rejection at upper 15-bar range extreme targeting mean equilibrium (${roundPrice(eq15)}).`;
      }
      rules = [
        {
          label: 'Price at outer 18% of 15-bar range',
          passed: nearLow || nearHigh,
          detail: `Low ${roundPrice(cur.low)} / High ${roundPrice(cur.high)} vs zones <=${roundPrice(lowerZone)} or >=${roundPrice(upperZone)}`,
        },
        {
          label: 'Opposite rejection candle confirmation',
          passed: nearLow ? bullReject : nearHigh ? bearReject : false,
          detail: `Open ${roundPrice(cur.open)} -> Close ${entry} (${Math.round(closePosInBar * 100)}% of bar)`,
        },
        {
          label: 'No runaway spike (< 2.2 ATR body)',
          passed: notExtremeRun,
          detail: `Body ${roundPrice(Math.abs(candleBody))} vs cap ${roundPrice(atr * 2.2)}`,
        },
      ];
      break;
    }

    case 'momentum': {
      const impulse = Math.abs(candleBody) >= atr * 0.85;
      const bullImpulse = candleBody > 0 && closePosInBar >= 0.65 && sma8 > sma8Prev && roc5 > 0.1;
      const bearImpulse = candleBody < 0 && closePosInBar <= 0.35 && sma8 < sma8Prev && roc5 < -0.1;

      if (impulse && bullImpulse) {
        direction = 'long';
        stopAnchor = cur.low;
        invalidation = `Loss of impulse candle low ${roundPrice(cur.low)}`;
        rationale = `Strong bullish momentum impulse (${(Math.abs(candleBody) / Math.max(1e-6, atr)).toFixed(2)}x ATR, 5-bar ROC +${roc5.toFixed(2)}%).`;
      } else if (impulse && bearImpulse) {
        direction = 'short';
        stopAnchor = cur.high;
        invalidation = `Break above impulse candle high ${roundPrice(cur.high)}`;
        rationale = `Strong bearish momentum impulse (${(Math.abs(candleBody) / Math.max(1e-6, atr)).toFixed(2)}x ATR, 5-bar ROC ${roc5.toFixed(2)}%).`;
      }
      rules = [
        {
          label: 'Impulse candle body >= 0.85 ATR',
          passed: impulse,
          detail: `Body ${roundPrice(Math.abs(candleBody))} vs min ${roundPrice(atr * 0.85)}`,
        },
        {
          label: 'Close within extreme 35% of candle',
          passed: candleBody >= 0 ? closePosInBar >= 0.65 : closePosInBar <= 0.35,
          detail: `Close position ${Math.round(closePosInBar * 100)}%`,
        },
        {
          label: '5-bar ROC & SMA(8) slope aligned',
          passed: candleBody >= 0 ? sma8 > sma8Prev && roc5 > 0.1 : sma8 < sma8Prev && roc5 < -0.1,
          detail: `5-bar ROC ${roc5.toFixed(2)}% | SMA8 ${roundPrice(sma8Prev)} -> ${roundPrice(sma8)}`,
        },
      ];
      break;
    }

    case 'ict_bos_choch': {
      const { highs, lows } = findPivots(bars, Math.max(2, idx - 60), idx - 3);
      const lastSwingH = highs[highs.length - 1];
      const lastSwingL = lows[lows.length - 1];
      const bullBreak = !!lastSwingH && cur.close > lastSwingH.price && prev.close <= lastSwingH.price;
      const bearBreak = !!lastSwingL && cur.close < lastSwingL.price && prev.close >= lastSwingL.price;
      const bullBody = cur.close > cur.open;
      const bearBody = cur.close < cur.open;
      const priorBear = sma8 < sma20;
      const priorBull = sma8 > sma20;

      if (bullBreak && bullBody && lastSwingH) {
        direction = 'long';
        const kind = priorBear ? 'Bullish CHOCH' : 'Bullish BOS';
        stopAnchor = lastSwingL ? Math.max(lastSwingL.price, cur.close - atr * 2.0) : cur.low;
        invalidation = `Close back below broken swing structure ${roundPrice(lastSwingH.price)}`;
        rationale = `${kind}: close (${entry}) broke confirmed pivot swing high (${roundPrice(lastSwingH.price)}).`;
      } else if (bearBreak && bearBody && lastSwingL) {
        direction = 'short';
        const kind = priorBull ? 'Bearish CHOCH' : 'Bearish BOS';
        stopAnchor = lastSwingH ? Math.min(lastSwingH.price, cur.close + atr * 2.0) : cur.high;
        invalidation = `Close back above broken swing structure ${roundPrice(lastSwingL.price)}`;
        rationale = `${kind}: close (${entry}) broke confirmed pivot swing low (${roundPrice(lastSwingL.price)}).`;
      }
      rules = [
        {
          label: 'Confirmed 2-bar swing high & low pivots',
          passed: !!(lastSwingH && lastSwingL),
          detail: `Swing H ${lastSwingH ? roundPrice(lastSwingH.price) : '—'} | Swing L ${lastSwingL ? roundPrice(lastSwingL.price) : '—'}`,
        },
        {
          label: 'Fresh candle close beyond swing pivot',
          passed: bullBreak || bearBreak,
          detail: `Prev close ${roundPrice(prev.close)} -> Close ${entry}`,
        },
        {
          label: 'Directional body confirmation',
          passed: bullBreak ? bullBody : bearBreak ? bearBody : false,
          detail: candleBody >= 0 ? 'Bullish close candle' : 'Bearish close candle',
        },
      ];
      break;
    }

    case 'ict_fvg': {
      // Search current & last 5 bars for valid 3-candle FVG (> 0.15 ATR)
      let fvgFound: { dir: 'long' | 'short'; low: number; high: number; age: number } | null = null;
      for (let j = idx; j >= Math.max(2, idx - 5); j--) {
        const c1 = bars[j - 2];
        const c3 = bars[j];
        if (c1.high < c3.low && c3.low - c1.high > atr * 0.15) {
          if (j === idx || (cur.low <= c3.low && cur.close >= c1.high)) {
            fvgFound = { dir: 'long', low: c1.high, high: c3.low, age: idx - j };
            break;
          }
        }
        if (c1.low > c3.high && c1.low - c3.high > atr * 0.15) {
          if (j === idx || (cur.high >= c3.high && cur.close <= c1.low)) {
            fvgFound = { dir: 'short', low: c3.high, high: c1.low, age: idx - j };
            break;
          }
        }
      }
      const bullAlign = sma8 >= sma20 && cur.close > cur.open;
      const bearAlign = sma8 <= sma20 && cur.close < cur.open;

      if (fvgFound?.dir === 'long' && bullAlign) {
        direction = 'long';
        stopAnchor = fvgFound.low - atr * 0.25;
        invalidation = `Full close below bullish FVG boundary ${roundPrice(fvgFound.low)}`;
        rationale = `Active bullish 3-candle FVG [${roundPrice(fvgFound.low)}–${roundPrice(fvgFound.high)}] aligned with upward structure.`;
      } else if (fvgFound?.dir === 'short' && bearAlign) {
        direction = 'short';
        stopAnchor = fvgFound.high + atr * 0.25;
        invalidation = `Full close above bearish FVG boundary ${roundPrice(fvgFound.high)}`;
        rationale = `Active bearish 3-candle FVG [${roundPrice(fvgFound.low)}–${roundPrice(fvgFound.high)}] aligned with downward structure.`;
      }
      rules = [
        {
          label: '3-candle FVG gap > 0.15 ATR detected (last 6 bars)',
          passed: !!fvgFound,
          detail: fvgFound
            ? `${fvgFound.dir.toUpperCase()} FVG [${roundPrice(fvgFound.low)}–${roundPrice(fvgFound.high)}] (${fvgFound.age} bars ago)`
            : 'No fresh or actively retested FVG imbalance',
        },
        {
          label: 'Trend alignment (SMA8 vs SMA20)',
          passed: fvgFound ? (fvgFound.dir === 'long' ? sma8 >= sma20 : sma8 <= sma20) : false,
          detail: `SMA8 ${roundPrice(sma8)} vs SMA20 ${roundPrice(sma20)}`,
        },
        {
          label: 'Candle direction confirmation',
          passed: fvgFound ? (fvgFound.dir === 'long' ? cur.close > cur.open : cur.close < cur.open) : false,
          detail: `Open ${roundPrice(cur.open)} -> Close ${entry}`,
        },
      ];
      break;
    }

    case 'ict_order_block': {
      // Find latest unmitigated OB in last 20 bars
      let bullOb: { low: number; high: number; idx: number } | null = null;
      let bearOb: { low: number; high: number; idx: number } | null = null;
      for (let j = idx - 1; j >= Math.max(2, idx - 22); j--) {
        const ob = bars[j - 1];
        const disp = bars[j];
        if (!bullOb && ob.close < ob.open && disp.close - disp.open > atr * 0.95) {
          bullOb = { low: ob.low, high: ob.high, idx: j - 1 };
        }
        if (!bearOb && ob.close > ob.open && ob.open - disp.close > atr * 0.95) {
          bearOb = { low: ob.low, high: ob.high, idx: j - 1 };
        }
        if (bullOb && bearOb) break;
      }

      const retestBull = !!bullOb && cur.low <= bullOb.high && cur.close >= bullOb.low && cur.close > cur.open;
      const retestBear = !!bearOb && cur.high >= bearOb.low && cur.close <= bearOb.high && cur.close < cur.open;

      if (retestBull && bullOb) {
        direction = 'long';
        stopAnchor = bullOb.low - atr * 0.25;
        invalidation = `Candle close below bullish Order Block low ${roundPrice(bullOb.low)}`;
        rationale = `Bullish Order Block [${roundPrice(bullOb.low)}–${roundPrice(bullOb.high)}] retested and held with bullish close.`;
      } else if (retestBear && bearOb) {
        direction = 'short';
        stopAnchor = bearOb.high + atr * 0.25;
        invalidation = `Candle close above bearish Order Block high ${roundPrice(bearOb.high)}`;
        rationale = `Bearish Order Block [${roundPrice(bearOb.low)}–${roundPrice(bearOb.high)}] retested and rejected with bearish close.`;
      }
      rules = [
        {
          label: 'Recent displacement Order Block (> 0.95 ATR)',
          passed: !!(bullOb || bearOb),
          detail: bullOb
            ? `Bull OB [${roundPrice(bullOb.low)}–${roundPrice(bullOb.high)}]`
            : bearOb
              ? `Bear OB [${roundPrice(bearOb.low)}–${roundPrice(bearOb.high)}]`
              : 'No qualifying opposite-candle OB before displacement',
        },
        {
          label: 'Price currently retesting OB zone',
          passed: !!(bullOb && cur.low <= bullOb.high && cur.close >= bullOb.low) || !!(bearOb && cur.high >= bearOb.low && cur.close <= bearOb.high),
          detail: `Current candle [${roundPrice(cur.low)}–${roundPrice(cur.high)}]`,
        },
        {
          label: 'Rejection close in OB direction',
          passed: retestBull || retestBear,
          detail: `Open ${roundPrice(cur.open)} -> Close ${entry}`,
        },
      ];
      break;
    }

    case 'ict_liquidity_sweep': {
      const priorPool = bars.slice(Math.max(0, idx - 22), Math.max(1, idx - 2));
      const poolHi = priorPool.length ? Math.max(...priorPool.map((b) => b.high)) : hi15;
      const poolLo = priorPool.length ? Math.min(...priorPool.map((b) => b.low)) : lo15;
      const last3 = [prev2, prev, cur];
      const sweptLowBar = last3.find((b) => b.low < poolLo && b.close > poolLo);
      const sweptHighBar = last3.find((b) => b.high > poolHi && b.close < poolHi);
      const bullReclaim = !!sweptLowBar && cur.close > poolLo && cur.close > cur.open;
      const bearReclaim = !!sweptHighBar && cur.close < poolHi && cur.close < cur.open;

      if (bullReclaim && sweptLowBar) {
        direction = 'long';
        stopAnchor = sweptLowBar.low - atr * 0.2;
        tpAnchor = poolHi;
        invalidation = `Close below sell-side sweep wick low ${roundPrice(sweptLowBar.low)}`;
        rationale = `Sell-side liquidity swept below ${roundPrice(poolLo)} (wick ${roundPrice(sweptLowBar.low)}) and reclaimed inside range.`;
      } else if (bearReclaim && sweptHighBar) {
        direction = 'short';
        stopAnchor = sweptHighBar.high + atr * 0.2;
        tpAnchor = poolLo;
        invalidation = `Close above buy-side sweep wick high ${roundPrice(sweptHighBar.high)}`;
        rationale = `Buy-side liquidity swept above ${roundPrice(poolHi)} (wick ${roundPrice(sweptHighBar.high)}) and rejected back inside range.`;
      }
      rules = [
        {
          label: 'Stop hunt wick past 20-bar liquidity pool',
          passed: !!(sweptLowBar || sweptHighBar),
          detail: `Pool [${roundPrice(poolLo)} – ${roundPrice(poolHi)}]`,
        },
        {
          label: 'Close reclaimed back inside prior range',
          passed: !!(sweptLowBar && cur.close > poolLo) || !!(sweptHighBar && cur.close < poolHi),
          detail: `Close ${entry}`,
        },
        {
          label: 'Directional confirmation candle',
          passed: bullReclaim || bearReclaim,
          detail: candleBody >= 0 ? 'Bullish confirmation' : 'Bearish confirmation',
        },
      ];
      break;
    }

    case 'ict_eqh_eql': {
      const { highs, lows } = findPivots(bars, Math.max(2, idx - 60), idx - 2);
      let eqhLevel: number | null = null;
      let eqlLevel: number | null = null;
      for (let a = highs.length - 1; a >= 1 && eqhLevel === null; a--) {
        for (let b = a - 1; b >= 0; b--) {
          if (Math.abs(highs[a].price - highs[b].price) <= atr * 0.3) {
            eqhLevel = (highs[a].price + highs[b].price) / 2;
            break;
          }
        }
      }
      for (let a = lows.length - 1; a >= 1 && eqlLevel === null; a--) {
        for (let b = a - 1; b >= 0; b--) {
          if (Math.abs(lows[a].price - lows[b].price) <= atr * 0.3) {
            eqlLevel = (lows[a].price + lows[b].price) / 2;
            break;
          }
        }
      }
      const sweptEql = eqlLevel !== null && (cur.low <= eqlLevel || prev.low <= eqlLevel) && cur.close > eqlLevel && cur.close > cur.open;
      const sweptEqh = eqhLevel !== null && (cur.high >= eqhLevel || prev.high >= eqhLevel) && cur.close < eqhLevel && cur.close < cur.open;

      if (sweptEql && eqlLevel !== null) {
        direction = 'long';
        stopAnchor = Math.min(cur.low, prev.low, eqlLevel) - atr * 0.25;
        invalidation = `Close below swept EQL cluster ${roundPrice(eqlLevel)}`;
        rationale = `Equal Lows (EQL) liquidity cluster at ${roundPrice(eqlLevel)} swept and reclaimed bullishly.`;
      } else if (sweptEqh && eqhLevel !== null) {
        direction = 'short';
        stopAnchor = Math.max(cur.high, prev.high, eqhLevel) + atr * 0.25;
        invalidation = `Close above swept EQH cluster ${roundPrice(eqhLevel)}`;
        rationale = `Equal Highs (EQH) liquidity cluster at ${roundPrice(eqhLevel)} swept and rejected bearishly.`;
      }
      rules = [
        {
          label: 'EQH or EQL pivot cluster (within 0.30 ATR)',
          passed: eqhLevel !== null || eqlLevel !== null,
          detail: `EQH: ${eqhLevel ? roundPrice(eqhLevel) : 'none'} | EQL: ${eqlLevel ? roundPrice(eqlLevel) : 'none'}`,
        },
        {
          label: 'Recent wick sweep of cluster level',
          passed:
            (eqlLevel !== null && (cur.low <= eqlLevel || prev.low <= eqlLevel)) ||
            (eqhLevel !== null && (cur.high >= eqhLevel || prev.high >= eqhLevel)),
          detail: `Latest low/high [${roundPrice(cur.low)} – ${roundPrice(cur.high)}]`,
        },
        {
          label: 'Reclaim/rejection close away from cluster',
          passed: sweptEql || sweptEqh,
          detail: `Close ${entry}`,
        },
      ];
      break;
    }

    case 'ict_premium_discount': {
      const inDiscount = rangePosPct <= 45;
      const inPremium = rangePosPct >= 55;
      const bullConfirm = cur.close > cur.open && cur.close > prev.close && sma8 >= sma20 * 0.999;
      const bearConfirm = cur.close < cur.open && cur.close < prev.close && sma8 <= sma20 * 1.001;

      if (inDiscount && bullConfirm) {
        direction = 'long';
        stopAnchor = Math.min(cur.low, prev.low);
        tpAnchor = rangeHi - rangeSpan * 0.1;
        invalidation = `Close below discount swing low ${roundPrice(Math.min(cur.low, prev.low))}`;
        rationale = `Price in Discount zone (${rangePosPct}% of dealing range, below 50% EQ ${roundPrice(rangeEq)}) with bullish confirmation.`;
      } else if (inPremium && bearConfirm) {
        direction = 'short';
        stopAnchor = Math.max(cur.high, prev.high);
        tpAnchor = rangeLo + rangeSpan * 0.1;
        invalidation = `Close above premium swing high ${roundPrice(Math.max(cur.high, prev.high))}`;
        rationale = `Price in Premium zone (${rangePosPct}% of dealing range, above 50% EQ ${roundPrice(rangeEq)}) with bearish confirmation.`;
      }
      rules = [
        {
          label: 'Outside equilibrium (Discount <=45% or Premium >=55%)',
          passed: inDiscount || inPremium,
          detail: `Range position: ${rangePosPct}% (EQ 50% = ${roundPrice(rangeEq)})`,
        },
        {
          label: 'Candle confirms direction away from extreme',
          passed: inDiscount ? cur.close > cur.open && cur.close > prev.close : inPremium ? cur.close < cur.open && cur.close < prev.close : false,
          detail: `Prev close ${roundPrice(prev.close)} -> Close ${entry}`,
        },
        {
          label: 'Short-term structure alignment (SMA8 vs SMA20)',
          passed: inDiscount ? sma8 >= sma20 * 0.999 : inPremium ? sma8 <= sma20 * 1.001 : false,
          detail: `SMA8 ${roundPrice(sma8)} vs SMA20 ${roundPrice(sma20)}`,
        },
      ];
      break;
    }

    case 'ict_smt_divergence': {
      const pairedBars = options?.pairedBars;
      const pairedName = options?.pairedInstrument || 'correlated pair';
      if (!pairedBars || pairedBars.length < 22) {
        rules = [
          {
            label: `Correlated pair (${pairedName}) chart loaded`,
            passed: false,
            detail: `Fetch or import at least 22 bars for ${pairedName} to compute true SMT divergence.`,
          },
        ];
        rationale = `NO TRADE: Correlated pair (${pairedName}) data is not loaded yet — SMT divergence requires comparing both instruments.`;
        break;
      }
      const aSlice = bars.slice(Math.max(0, idx - 19), idx + 1);
      const bSlice = pairedBars.slice(-20);
      const aPrevHi = Math.max(...aSlice.slice(0, -1).map((b) => b.high));
      const aPrevLo = Math.min(...aSlice.slice(0, -1).map((b) => b.low));
      const bPrevHi = Math.max(...bSlice.slice(0, -1).map((b) => b.high));
      const bPrevLo = Math.min(...bSlice.slice(0, -1).map((b) => b.low));
      const aCur = aSlice[aSlice.length - 1];
      const bCur = bSlice[bSlice.length - 1];

      const aNewLow = aCur.low < aPrevLo;
      const bNewLow = bCur.low < bPrevLo;
      const aNewHigh = aCur.high > aPrevHi;
      const bNewHigh = bCur.high > bPrevHi;
      const bullSmt = aNewLow !== bNewLow && cur.close > cur.open;
      const bearSmt = aNewHigh !== bNewHigh && cur.close < cur.open;

      if (bullSmt) {
        direction = 'long';
        stopAnchor = cur.low - atr * 0.25;
        invalidation = `Both ${instrument} and ${pairedName} confirm lower lows below ${roundPrice(aPrevLo)}`;
        rationale = `Bullish SMT divergence: ${instrument} vs ${pairedName} diverged at 20-bar lows (${aNewLow ? instrument : pairedName} swept low while the other held higher low).`;
      } else if (bearSmt) {
        direction = 'short';
        stopAnchor = cur.high + atr * 0.25;
        invalidation = `Both ${instrument} and ${pairedName} confirm higher highs above ${roundPrice(aPrevHi)}`;
        rationale = `Bearish SMT divergence: ${instrument} vs ${pairedName} diverged at 20-bar highs (${aNewHigh ? instrument : pairedName} swept high while the other failed).`;
      }
      rules = [
        {
          label: `Correlated pair (${pairedName}) chart loaded`,
          passed: true,
          detail: `${pairedBars.length} bars loaded for ${pairedName}`,
        },
        {
          label: '20-bar extreme divergence detected',
          passed: aNewLow !== bNewLow || aNewHigh !== bNewHigh,
          detail: `New High (${instrument}:${aNewHigh ? 'Y' : 'N'} / ${pairedName}:${bNewHigh ? 'Y' : 'N'}) | New Low (${instrument}:${aNewLow ? 'Y' : 'N'} / ${pairedName}:${bNewLow ? 'Y' : 'N'})`,
        },
        {
          label: 'Candle direction confirms reversal',
          passed: bullSmt || bearSmt,
          detail: `Open ${roundPrice(cur.open)} -> Close ${entry}`,
        },
      ];
      break;
    }

    case 'ict_market_maker': {
      // 4-stage MMBM/MMSM: prior consolidation -> liquidity raid -> shift across EQ -> continuation close
      const consol = bars.slice(Math.max(0, idx - 24), Math.max(1, idx - 8));
      const raidWin = bars.slice(Math.max(0, idx - 8), idx);
      const cHi = consol.length ? Math.max(...consol.map((b) => b.high)) : hi15;
      const cLo = consol.length ? Math.min(...consol.map((b) => b.low)) : lo15;
      const cEq = (cHi + cLo) / 2;
      const cWidth = cHi - cLo;
      const hasRange = cWidth > atr * 0.8;

      const lowRaid = raidWin.some((b) => b.low < cLo);
      const highRaid = raidWin.some((b) => b.high > cHi);
      const mmbmShift = lowRaid && cur.close > cEq && sma8 > sma20 * 0.999 && cur.close > cur.open;
      const mmsmShift = highRaid && cur.close < cEq && sma8 < sma20 * 1.001 && cur.close < cur.open;

      if (hasRange && mmbmShift) {
        direction = 'long';
        const raidLow = Math.min(...raidWin.map((b) => b.low));
        stopAnchor = Math.max(raidLow, cur.close - atr * 2.2);
        tpAnchor = cHi;
        invalidation = `Close back below Market Maker raid low ${roundPrice(raidLow)}`;
        rationale = `Market Maker Buy Model (MMBM): sell-side raid below ${roundPrice(cLo)} followed by shift back above consolidation EQ (${roundPrice(cEq)}).`;
      } else if (hasRange && mmsmShift) {
        direction = 'short';
        const raidHigh = Math.max(...raidWin.map((b) => b.high));
        stopAnchor = Math.min(raidHigh, cur.close + atr * 2.2);
        tpAnchor = cLo;
        invalidation = `Close back above Market Maker raid high ${roundPrice(raidHigh)}`;
        rationale = `Market Maker Sell Model (MMSM): buy-side raid above ${roundPrice(cHi)} followed by shift back below consolidation EQ (${roundPrice(cEq)}).`;
      }
      rules = [
        {
          label: 'Stage 1: Prior consolidation range (> 0.8 ATR)',
          passed: hasRange,
          detail: `Range [${roundPrice(cLo)} – ${roundPrice(cHi)}] EQ ${roundPrice(cEq)}`,
        },
        {
          label: 'Stage 2: Stop-raid sweep outside range',
          passed: lowRaid || highRaid,
          detail: lowRaid ? 'Sell-side raid detected' : highRaid ? 'Buy-side raid detected' : 'No raid detected',
        },
        {
          label: 'Stage 3–4: Shift across EQ & continuation close',
          passed: mmbmShift || mmsmShift,
          detail: `Close ${entry} vs EQ ${roundPrice(cEq)} | SMA8 ${roundPrice(sma8)}`,
        },
      ];
      break;
    }
  }

  const passedRules = rules.filter((r) => r.passed).map((r) => `${r.label}: ${r.detail}`);
  const failedRules = rules.filter((r) => !r.passed).map((r) => `${r.label}: ${r.detail}`);

  if (!direction) {
    return {
      strategy,
      strategyLabel: desc.label,
      action: 'no_trade',
      direction: null,
      confidencePct: Math.min(48, Math.round(pctScore(rules) * 0.5)),
      entryPrice: entry,
      stopLoss: 0,
      takeProfit: 0,
      rewardToRisk: 0,
      atr: roundPrice(atr),
      invalidationCondition: 'Waiting for all strategy entry rules to align.',
      rationale: rationale || `NO TRADE: ${desc.shortLabel} rules are not fully satisfied on the current chart (${passedRules.length}/${rules.length} passed).`,
      supportingEvidence: passedRules,
      contradictoryEvidence: failedRules.length ? failedRules : ['Current candle does not satisfy entry trigger.'],
      rules,
      barTime: cur.time,
    };
  }

  const plan = buildPlan(entry, direction, stopAnchor, atr, rrTarget, tpAnchor);
  const action: StrategySignalAction = direction === 'long' ? 'buy' : 'sell';
  const baseConf = pctScore(rules);
  const trendBonus =
    (direction === 'long' && sma8 > sma20) || (direction === 'short' && sma8 < sma20) ? 4 : -6;
  const confidencePct = Math.max(52, Math.min(90, Math.round(baseConf * 0.8 + 8 + trendBonus)));

  const contra: string[] = [];
  if (direction === 'long' && rangePosPct > 75) {
    contra.push(`Buying high in dealing range (${rangePosPct}% premium zone).`);
  }
  if (direction === 'short' && rangePosPct < 25) {
    contra.push(`Selling low in dealing range (${rangePosPct}% discount zone).`);
  }
  if (atr / Math.max(1e-6, entry) > 0.022) {
    contra.push(`Elevated volatility (${((atr / entry) * 100).toFixed(2)}% ATR).`);
  }

  return {
    strategy,
    strategyLabel: desc.label,
    action,
    direction,
    confidencePct,
    entryPrice: entry,
    stopLoss: plan.stopLoss,
    takeProfit: plan.takeProfit,
    rewardToRisk: plan.rewardToRisk,
    atr: roundPrice(atr),
    invalidationCondition: invalidation,
    rationale,
    supportingEvidence: passedRules,
    contradictoryEvidence: contra,
    rules,
    barTime: cur.time,
  };
}

/**
 * Lightweight bar-index adapter used by backtesting loops so backtests follow
 * the exact same rules as live Autonomous Chart Execution.
 */
export function getStrategyDirectionAtBar(
  bars: OhlcvBar[],
  idx: number,
  strategy: TradingStrategyType,
  pairedBars?: OhlcvBar[]
): 'long' | 'short' | null {
  return evaluateStrategyAtBar(bars, strategy, { idx, pairedBars }).direction;
}

/**
 * Runs ALL 12 strategies against the current chart and surfaces the strongest
 * rule-confirmed BUY or SELL setup (never forcing a trade if none qualify).
 */
export function scanAllStrategies(
  bars: OhlcvBar[],
  options?: {
    rrTarget?: number;
    pairedBars?: OhlcvBar[];
    pairedInstrument?: string;
    instrument?: string;
  }
): MultiStrategyScanResult {
  const results = TRADING_STRATEGY_CATALOG.map((s) =>
    evaluateStrategyAtBar(bars, s.id, options)
  );
  const buySignals = results.filter((r) => r.action === 'buy').sort((a, b) => b.confidencePct - a.confidencePct);
  const sellSignals = results.filter((r) => r.action === 'sell').sort((a, b) => b.confidencePct - a.confidencePct);

  const buyScore = buySignals.reduce((s, r) => s + r.confidencePct, 0);
  const sellScore = sellSignals.reduce((s, r) => s + r.confidencePct, 0);

  if (buySignals.length === 0 && sellSignals.length === 0) {
    return {
      results,
      buySignals,
      sellSignals,
      bestSignal: null,
      netAction: 'no_trade',
      summary: '0 of 12 strategies triggered a rule-confirmed BUY or SELL on the current chart.',
    };
  }

  // If both sides trigger evenly, report conflict honestly
  if (buySignals.length > 0 && sellSignals.length > 0 && Math.abs(buyScore - sellScore) < 40) {
    return {
      results,
      buySignals,
      sellSignals,
      bestSignal: null,
      netAction: 'no_trade',
      summary: `Conflicting signals: ${buySignals.length} BUY vs ${sellSignals.length} SELL strategies triggered — hold or pick a single strategy.`,
    };
  }

  const pick = buyScore >= sellScore ? buySignals[0] : sellSignals[0];
  const sideLabel = pick.action === 'buy' ? 'BUY' : 'SELL';
  const sideCount = pick.action === 'buy' ? buySignals.length : sellSignals.length;
  const oppCount = pick.action === 'buy' ? sellSignals.length : buySignals.length;

  return {
    results,
    buySignals,
    sellSignals,
    bestSignal: {
      ...pick,
      supportingEvidence: [
        `Confluence: ${sideCount} ${sideLabel} strategy rule(s) aligned (${oppCount} opposing).`,
        ...pick.supportingEvidence,
      ],
    },
    netAction: pick.action,
    summary: `${sideCount} of 12 strategies agree on ${sideLabel} (${oppCount} opposing). Best setup: ${pick.strategyLabel} (${pick.confidencePct}%).`,
  };
}

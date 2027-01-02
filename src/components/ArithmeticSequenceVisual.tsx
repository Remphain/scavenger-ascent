import React, { useEffect, useMemo, useState } from 'react';
import { Play, Pause, RotateCcw, ChevronRight, ChevronLeft, Sparkles, Layers } from 'lucide-react';

interface ArithmeticSequenceVisualProps {
  initialA?: number;
  initialD?: number;
  initialTermsCount?: number;
}

export const ArithmeticSequenceVisual: React.FC<ArithmeticSequenceVisualProps> = ({
  initialA = 7,
  initialD = 4,
  initialTermsCount = 6,
}) => {
  const [a, setA] = useState(initialA);
  const [d, setD] = useState(initialD);
  const [termsCount] = useState(initialTermsCount);
  const [activeStep, setActiveStep] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [viewMode, setViewMode] = useState<'progression' | 'gauss_pairing'>('progression');

  useEffect(() => {
    setA(initialA);
    setD(initialD);
    setActiveStep(1);
    setIsPlaying(false);
    setViewMode('progression');
  }, [initialA, initialD, initialTermsCount]);

  // Generate sequence terms
  const terms = useMemo(() => {
    return Array.from({ length: termsCount }, (_, i) => {
      const n = i + 1;
      const value = a + (n - 1) * d;
      return { n, value, formula: `${a} + (${n - 1})(${d})` };
    });
  }, [a, d, termsCount]);

  // Autoplay animation
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= termsCount) {
          setIsPlaying(false);
          return termsCount;
        }
        return prev + 1;
      });
    }, 1400);
    return () => clearInterval(interval);
  }, [isPlaying, termsCount]);

  const maxVal = Math.max(...terms.map((t) => t.value), 1);
  const minVal = Math.min(...terms.map((t) => t.value), 0);
  const range = Math.max(maxVal - minVal, 10);

  // Gauss pairs for the series
  const pairs = useMemo(() => {
    const list: Array<{
      left: { n: number; val: number };
      right: { n: number; val: number };
      pairSum: number;
    }> = [];
    const count = terms.length;
    const half = Math.floor(count / 2);
    for (let i = 0; i < half; i++) {
      const left = { n: terms[i].n, val: terms[i].value };
      const right = { n: terms[count - 1 - i].n, val: terms[count - 1 - i].value };
      list.push({ left, right, pairSum: left.val + right.val });
    }
    return list;
  }, [terms]);

  const totalSum = useMemo(() => terms.reduce((acc, t) => acc + t.value, 0), [terms]);

  return (
    <div className="w-full bg-stone-900 text-stone-100 rounded-xl p-4 sm:p-5 border border-stone-800 space-y-4">
      {/* Title & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Interactive Moving Visual</span>
          </div>
          <h3 className="text-sm sm:text-base font-bold text-white">
            {viewMode === 'progression'
              ? 'Sequence Progression & Common Difference (+d)'
              : 'Gauss Pairing: Proving the Series Sum Formula (Sn)'}
          </h3>
        </div>

        <div className="inline-flex rounded-lg p-0.5 bg-stone-800 border border-stone-700 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('progression')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
              viewMode === 'progression'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            Term Jumps (Tn)
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('gauss_pairing');
              setIsPlaying(false);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
              viewMode === 'gauss_pairing'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            Gauss Pairing (Sn)
          </button>
        </div>
      </div>

      {/* SVG Motion Canvas */}
      {viewMode === 'progression' ? (
        <div className="space-y-3">
          <div className="w-full h-52 sm:h-60 bg-stone-950/80 rounded-lg p-3 relative overflow-hidden flex flex-col justify-end border border-stone-800/80">
            {/* SVG Plot for Bars and Jump Arcs */}
            <svg
              className="w-full h-full"
              viewBox="0 0 600 220"
              preserveAspectRatio="xMidYMid meet"
              aria-label="Moving visual of arithmetic sequence"
            >
              <defs>
                <linearGradient id="barGradActive" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="100%" stopColor="#047857" />
                </linearGradient>
                <linearGradient id="barGradPast" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.4" />
                </linearGradient>
                <linearGradient id="barGradFuture" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#44403c" />
                  <stop offset="100%" stopColor="#292524" />
                </linearGradient>
              </defs>

              {/* Base line */}
              <line x1="20" y1="180" x2="580" y2="180" stroke="#57534e" strokeWidth="1.5" />

              {/* Render Bars and Arcs */}
              {terms.map((t, idx) => {
                const total = terms.length;
                const slotWidth = 520 / total;
                const cx = 50 + idx * slotWidth + slotWidth / 2;
                const barWidth = Math.min(slotWidth * 0.6, 44);
                const x = cx - barWidth / 2;
                // Height scaled
                const normalized = Math.max(0.1, (t.value - minVal + 5) / (range + 5));
                const barH = normalized * 120;
                const y = 180 - barH;

                const isCurrent = t.n === activeStep;
                const isPast = t.n < activeStep;

                // Jump Arc to next term
                const nextT = terms[idx + 1];
                let arcEl = null;
                if (nextT) {
                  const nextCx = 50 + (idx + 1) * slotWidth + slotWidth / 2;
                  const nextH = Math.max(0.1, (nextT.value - minVal + 5) / (range + 5)) * 120;
                  const nextY = 180 - nextH;
                  const arcTopY = Math.min(y, nextY) - 24;
                  const arcActive = activeStep === t.n + 1;

                  arcEl = (
                    <g key={`arc-${idx}`}>
                      <path
                        d={`M ${cx} ${y - 4} Q ${(cx + nextCx) / 2} ${arcTopY} ${nextCx} ${nextY - 4}`}
                        fill="none"
                        stroke={arcActive ? '#fbbf24' : isPast ? '#059669' : '#57534e'}
                        strokeWidth={arcActive ? 2.5 : 1.5}
                        strokeDasharray={arcActive ? 'none' : '4 3'}
                        className="transition-all duration-300"
                      />
                      {/* Jump Label */}
                      <text
                        x={(cx + nextCx) / 2}
                        y={arcTopY - 4}
                        fill={arcActive ? '#fbbf24' : isPast ? '#34d399' : '#78716c'}
                        fontSize="11"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        +{d}
                      </text>
                    </g>
                  );
                }

                return (
                  <g key={`bar-${idx}`}>
                    {arcEl}

                    {/* Bar */}
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barH}
                      rx="4"
                      fill={
                        isCurrent
                          ? 'url(#barGradActive)'
                          : isPast
                            ? 'url(#barGradPast)'
                            : 'url(#barGradFuture)'
                      }
                      stroke={isCurrent ? '#34d399' : isPast ? '#10b981' : '#44403c'}
                      strokeWidth={isCurrent ? 2 : 1}
                      className="transition-all duration-300"
                    />

                    {/* Value on top of bar */}
                    <text
                      x={cx}
                      y={y - 8}
                      fill={isCurrent ? '#34d399' : '#e7e5e4'}
                      fontSize="12"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {t.value}
                    </text>

                    {/* Term index label T_n below line */}
                    <text
                      x={cx}
                      y="198"
                      fill={isCurrent ? '#34d399' : '#a8a29e'}
                      fontSize="11"
                      fontWeight={isCurrent ? 'bold' : 'normal'}
                      textAnchor="middle"
                    >
                      T{t.n}
                    </text>
                    <text
                      x={cx}
                      y="212"
                      fill="#78716c"
                      fontSize="9"
                      textAnchor="middle"
                    >
                      n={t.n}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Stepper info card */}
          <div className="p-3 rounded-lg bg-stone-950 border border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-stone-400">Current Position: </span>
              <strong className="text-emerald-400 font-mono text-sm">
                T{activeStep} = {terms[activeStep - 1]?.value}
              </strong>
              <span className="text-stone-400 ml-2">
                (Formula: a + (n−1)d = {a} + ({activeStep - 1})×{d} = {terms[activeStep - 1]?.value})
              </span>
            </div>
            <div className="text-[11px] text-stone-400">
              Each step adds the constant difference <span className="text-emerald-300 font-bold">d = {d}</span>
            </div>
          </div>
        </div>
      ) : (
        /* Gauss Pairing Series Visualizer */
        <div className="space-y-3">
          <div className="p-4 rounded-lg bg-stone-950 border border-stone-800 space-y-3">
            <div className="text-xs text-stone-300 leading-relaxed">
              When adding <strong className="text-white">{terms.map((t) => t.value).join(' + ')}</strong>, pair the first and last terms, then second and second-last:
            </div>

            <div className="space-y-2">
              {pairs.map((p, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between p-2.5 rounded-lg bg-stone-900 border border-emerald-900/60 text-xs gap-2"
                >
                  <div className="flex items-center gap-2 font-mono">
                    <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                      Pair {idx + 1}
                    </span>
                    <span className="text-stone-300">
                      T{p.left.n} ({p.left.val}) + T{p.right.n} ({p.right.val})
                    </span>
                  </div>
                  <div className="font-bold text-emerald-400 font-mono text-sm">
                    = {p.pairSum}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-800/80 text-xs text-emerald-200 space-y-1">
              <div className="font-bold">Why the Sum Formula Works:</div>
              <div>
                We have <strong className="text-white">{terms.length / 2} pairs</strong>, each summing to{' '}
                <strong className="text-white">{pairs[0]?.pairSum}</strong>.
              </div>
              <div className="font-mono text-sm pt-1 text-emerald-300">
                S{terms.length} = ({terms.length} ÷ 2) × {pairs[0]?.pairSum} = {totalSum}
              </div>
              <div className="text-[11px] text-stone-400 pt-0.5">
                Formula check: Sn = n/2 [2a + (n−1)d] = {terms.length}/2 [2({a}) + ({terms.length - 1})({d})] = {totalSum}.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-stone-800 text-xs">
        {/* Playback buttons */}
        <div className="flex items-center gap-2">
          {viewMode === 'progression' && (
            <>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Pause' : 'Play Motion'}</span>
              </button>

              <button
                type="button"
                disabled={activeStep <= 1}
                onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                aria-label="Previous step"
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={activeStep >= termsCount}
                onClick={() => setActiveStep((s) => Math.min(termsCount, s + 1))}
                aria-label="Next step"
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-40 text-stone-200"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveStep(1);
                }}
                aria-label="Reset to beginning"
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Change a and d parameters */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-[11px]">
            <span className="text-stone-400">First term (a):</span>
            <div className="inline-flex items-center gap-0.5">
              {[3, 5, 7].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setA(val);
                    setActiveStep(1);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-semibold ${
                    a === val
                      ? 'bg-emerald-700 text-white'
                      : 'bg-stone-800 text-stone-400 hover:text-white'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 text-[11px]">
            <span className="text-stone-400">Diff (d):</span>
            <div className="inline-flex items-center gap-0.5">
              {[2, 3, 4, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setD(val);
                    setActiveStep(1);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-semibold ${
                    d === val
                      ? 'bg-emerald-700 text-white'
                      : 'bg-stone-800 text-stone-400 hover:text-white'
                  }`}
                >
                  +{val}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import type { InvestigationCase } from '../types/investigation.ts';
import { buildProvenanceGraph, type DetailSheetItem } from '../lib/spine.ts';

interface SpaceTimeViewProps {
  activeCase: InvestigationCase | null;
  onOpenDetail: (item: DetailSheetItem) => void;
}

const W = 380;
const H = 340;
const ROWS = 6;
const Y_BOTTOM = 214;
const Y_STEP = 31;

export const SpaceTimeView: React.FC<SpaceTimeViewProps> = ({
  activeCase,
  onOpenDetail,
}) => {
  const graph = useMemo(() => buildProvenanceGraph(activeCase), [activeCase]);

  const datedNodes = useMemo(() => {
    return graph.nodes
      .filter((n) => /^\d{4}/.test(n.date))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [graph.nodes]);

  const [windowPct, setWindowPct] = useState(100);

  const visibleCount = Math.max(0, Math.ceil((datedNodes.length * windowPct) / 100));
  const visibleNodes = datedNodes.slice(0, visibleCount);
  const visibleEvents = visibleNodes.filter((n) => n.kind === 'event');
  const visibleClaims = visibleNodes.filter((n) => n.kind === 'claim');
  const visibleSingle = visibleClaims.filter((n) => n.singleSource);

  const placeList = useMemo(() => {
    return Array.from(new Set(datedNodes.map((n) => n.place)));
  }, [datedNodes]);

  const minTime = datedNodes.length ? new Date(datedNodes[0].date).getTime() || 0 : 0;
  const maxTime = datedNodes.length
    ? new Date(datedNodes[datedNodes.length - 1].date).getTime() || minTime + 1
    : 1;
  const span = Math.max(1, maxTime - minTime);

  const axisDates = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i < ROWS; i++) {
      if (!datedNodes.length) {
        out.push(`Step ${i + 1}`);
      } else {
        const t = minTime + (span * i) / (ROWS - 1);
        out.push(new Date(t).toISOString().slice(5, 10));
      }
    }
    return out;
  }, [datedNodes.length, minTime, span]);

  const coordsFor = (n: (typeof datedNodes)[number]) => {
    const placeIdx = Math.max(0, placeList.indexOf(n.place));
    const x =
      placeList.length <= 1
        ? 185
        : 78 + (placeIdx / (placeList.length - 1)) * 212;
    const t = new Date(n.date).getTime() || minTime;
    const y = Y_BOTTOM - ((t - minTime) / span) * (Y_STEP * (ROWS - 1));
    return { x, y };
  };

  const pathPoints = visibleNodes
    .map((n) => {
      const p = coordsFor(n);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const openNode = (n: (typeof datedNodes)[number]) =>
    onOpenDetail({
      title: n.title,
      badges: [n.kind, 'order of appearance only'],
      place: n.place,
      date: n.date,
      step: n.step,
      grade: n.grade,
      gradeReason: n.gradeReason,
      origins: n.origins.map((o) => ({ label: o.label, verified: o.verified, url: o.url })),
      rawRef: n.rawRef,
      rootCount: n.rootCount,
      singleSource: n.singleSource,
      timingNote: `${n.timingNote} (order of appearance only — not proof of coordination.)`,
      possibleDriver: n.possibleDriver,
      competingStory: n.competingStory,
      savePayload: {
        statement: n.title,
        grade: n.grade,
        reason: n.gradeReason,
      },
      isDemoData: graph.isDemoData,
    });

  return (
    <section className="rounded-2xl p-4 sm:p-5 space-y-3 border border-slate-200 dark:border-cyan-400/20 bg-white dark:bg-[#0a1628]/90">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#e2eefb]">
            Space-Time View
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#7f95b2]">
            Shared provenance graph over place × date. Path = <strong>order of appearance only</strong> — not proof of coordination.
          </p>
        </div>
        <div className="text-[11px] font-mono-tabular text-cyan-700 dark:text-[#22d3ee]">
          {visibleEvents.length} events visible · {visibleClaims.length} claims · {visibleSingle.length} single-source flags
        </div>
      </div>

      {/* Isometric glowing terrain slab + vertical date grid */}
      <div className="w-full max-w-[440px] mx-auto rounded-2xl overflow-hidden bg-[#040914] border border-cyan-400/20 p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Space-time cube with isometric terrain slab, vertical date axis, dashed stems, and spread path"
          className="w-full h-auto block"
        >
          {/* Horizontal date grid */}
          <g stroke="rgba(127,149,178,0.16)" strokeWidth="0.7">
            {Array.from({ length: ROWS }).map((_, i) => (
              <line
                key={`hl-${i}`}
                x1="44"
                y1={Y_BOTTOM - i * Y_STEP}
                x2="328"
                y2={Y_BOTTOM - i * Y_STEP}
              />
            ))}
          </g>
          <g fill="#7f95b2" fontSize="8">
            {axisDates.map((lbl, i) => (
              <text key={`dl-${i}`} x="6" y={Y_BOTTOM - i * Y_STEP + 3}>
                {lbl}
              </text>
            ))}
          </g>

          {/* Vertical place guides */}
          <g stroke="rgba(127,149,178,0.18)" strokeWidth="0.7">
            {[74, 120, 166, 212, 258, 304].map((vx) => (
              <line key={vx} x1={vx} y1="30" x2={vx} y2="236" />
            ))}
          </g>

          {/* Isometric cyan terrain slab */}
          <polygon
            points="28,248 268,236 356,292 106,318"
            fill="#12303f"
            stroke="#22d3ee"
            strokeWidth="1"
            opacity="0.92"
          />
          <g fill="none" stroke="rgba(103,232,249,0.28)" strokeWidth="0.8">
            <path d="M75 270 Q160 252 235 268 T325 292" />
            <path d="M95 288 Q175 272 250 284" />
          </g>

          {/* Dashed amber alert zone */}
          <polygon
            points="100,274 190,264 222,294 132,304"
            fill="rgba(245,158,11,0.12)"
            stroke="#f59e0b"
            strokeWidth="1"
            strokeDasharray="4 3"
          />
          <text x="108" y="316" fill="#f8c56b" fontSize="8">
            Alert Zone (order of appearance only)
          </text>

          {/* Spread path polyline */}
          {visibleNodes.length >= 2 && (
            <polyline
              points={pathPoints}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="1.75"
              opacity="0.9"
            >
              <title>Order of appearance only</title>
            </polyline>
          )}

          {/* Stems + glowing nodes */}
          {visibleNodes.map((n) => {
            const p = coordsFor(n);
            const fill =
              n.grade === 'supported (multiple roots)'
                ? '#22c55e'
                : n.singleSource
                ? '#f59e0b'
                : n.kind === 'source'
                ? '#a78bfa'
                : '#22d3ee';
            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => openNode(n)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openNode(n);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <line
                  x1={p.x}
                  y1={p.y}
                  x2={p.x}
                  y2="262"
                  stroke="rgba(103,232,249,0.45)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="8"
                  fill={fill}
                  className={n.singleSource ? 'scav-svg-glow-am' : 'scav-svg-glow'}
                />
                <title>{`${n.date} · ${n.place} · ${n.title}`}</title>
              </g>
            );
          })}

          {visibleNodes.length === 0 && (
            <text x={W / 2} y="150" textAnchor="middle" fill="#7f95b2" fontSize="11">
              No events recorded in this window.
            </text>
          )}
        </svg>
      </div>

      {/* Date scrubber card */}
      <div className="rounded-xl p-3 border border-slate-200 dark:border-cyan-400/20 bg-slate-50 dark:bg-[#040a16]/65 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="spacetime-scrubber" className="text-slate-600 dark:text-[#7f95b2]">
            Date window
          </label>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-[#e2eefb]">
            {datedNodes.length > 0 && visibleNodes.length > 0
              ? `${datedNodes[0].date} → ${visibleNodes[visibleNodes.length - 1].date}`
              : 'No dated window'}
          </span>
        </div>
        <input
          id="spacetime-scrubber"
          type="range"
          min={0}
          max={100}
          value={windowPct}
          onChange={(e) => setWindowPct(Number(e.target.value))}
          className="w-full accent-[#22d3ee] min-h-[36px]"
        />
        <div className="text-[11px] text-slate-500 dark:text-[#7f95b2]">
          Path = <strong>order of appearance only</strong> — not proof of coordination.
        </div>
      </div>
    </section>
  );
};

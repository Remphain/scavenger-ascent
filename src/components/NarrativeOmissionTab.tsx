import React, { useState } from 'react';
import { AlertTriangle, Cpu, Layers, Loader2, RefreshCw, Scale } from 'lucide-react';
import type { InvestigationCase, ToneClassification } from '../types/investigation.ts';

interface NarrativeOmissionTabProps {
  activeCase: InvestigationCase;
  isAnalyzingCorpus: boolean;
  onRunCorpusAnalysis: () => Promise<void>;
  onRunStatisticalNlp?: () => Promise<void>;
}

const TONE_LABELS: Record<ToneClassification, string> = {
  neutral_factual: 'Neutral / Factual',
  analytical: 'Analytical',
  advocacy: 'Advocacy',
  adversarial: 'Adversarial',
  sensationalist: 'Sensationalist',
};

const COVERAGE_STYLE: Record<string, string> = {
  included: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  omitted: 'text-red-700 dark:text-red-400 font-semibold',
  minimized: 'text-amber-700 dark:text-amber-400 font-semibold',
  contested: 'text-blue-700 dark:text-blue-400 font-semibold',
};

export const NarrativeOmissionTab: React.FC<NarrativeOmissionTabProps> = ({
  activeCase,
  isAnalyzingCorpus,
  onRunCorpusAnalysis,
  onRunStatisticalNlp,
}) => {
  const [selectedClusterId, setSelectedClusterId] = useState<string>('all');
  const analysis = activeCase.corpusAnalysis;

  const docsWithTone = activeCase.docs.filter((d) => d.toneProfile);
  const toneCounts: Record<ToneClassification, number> = {
    neutral_factual: 0,
    analytical: 0,
    advocacy: 0,
    adversarial: 0,
    sensationalist: 0,
  };
  for (const d of docsWithTone) {
    if (d.toneProfile) {
      toneCounts[d.toneProfile.tone] = (toneCounts[d.toneProfile.tone] || 0) + 1;
    }
  }

  const docLookup = new Map(activeCase.docs.map((d) => [d.id, d]));

  const visibleClusters =
    analysis?.clusters.filter(
      (c) => selectedClusterId === 'all' || c.id === selectedClusterId
    ) || [];

  return (
    <div className="space-y-8">
      {/* Header & Trigger */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-stone-900 dark:text-zinc-100">
              Computational NLP: Tone, Narrative Grouping & Omission Matrix
            </h2>
            {analysis?.engineMode && (
              <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded border border-stone-300 dark:border-zinc-700 text-stone-600 dark:text-zinc-300">
                {analysis.engineMode === 'hybrid_gemini_nlp'
                  ? 'Hybrid Gemini + TF-IDF NLP'
                  : 'Statistical TF-IDF NLP'}
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Measures negation-windowed emotional valence, subjectivity, attribution density, and TF-IDF similarity to group sources into narrative clusters and expose significant factual omissions across competing accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRunStatisticalNlp && (
            <button
              disabled={isAnalyzingCorpus || activeCase.docs.length === 0}
              onClick={onRunStatisticalNlp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5" />
              Run Statistical NLP
            </button>
          )}
          <button
            disabled={isAnalyzingCorpus || activeCase.docs.length === 0}
            onClick={onRunCorpusAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            {isAnalyzingCorpus ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {analysis ? 'Recompute Narrative & Omissions' : 'Analyze Narratives & Omissions'}
          </button>
        </div>
      </section>

      {/* Corpus Balance Telemetry */}
      {analysis?.balanceMetrics && (
        <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                Corpus Impartiality & Balance Diagnostics
              </h3>
            </div>
            <span className="text-xs text-stone-500 dark:text-zinc-400 font-mono-tabular">
              {analysis.docCount} documents analyzed
            </span>
          </div>

          <p className="text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">
            <strong>Balance flag (not a verdict):</strong>{' '}
            {String(analysis.balanceMetrics.balanceVerdict || '').replace(/\bverdict\b/gi, 'flag')}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md">
              <div className="text-stone-500 dark:text-zinc-400">Mean Valence</div>
              <div className="mt-1 text-base font-semibold font-mono-tabular text-stone-900 dark:text-zinc-100">
                {analysis.balanceMetrics.meanValence >= 0 ? '+' : ''}
                {analysis.balanceMetrics.meanValence.toFixed(2)}
              </div>
            </div>
            <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md">
              <div className="text-stone-500 dark:text-zinc-400">Valence Spread</div>
              <div className="mt-1 text-base font-semibold font-mono-tabular text-stone-900 dark:text-zinc-100">
                {analysis.balanceMetrics.valenceSpread.toFixed(2)}
              </div>
            </div>
            <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md">
              <div className="text-stone-500 dark:text-zinc-400">Mean Subjectivity</div>
              <div className="mt-1 text-base font-semibold font-mono-tabular text-stone-900 dark:text-zinc-100">
                {Math.round(analysis.balanceMetrics.meanSubjectivity * 100)}%
              </div>
            </div>
            <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md">
              <div className="text-stone-500 dark:text-zinc-400">Tone / Source Types</div>
              <div className="mt-1 text-base font-semibold font-mono-tabular text-stone-900 dark:text-zinc-100">
                {analysis.balanceMetrics.toneDiversityCount} /{' '}
                {analysis.balanceMetrics.categoryDiversityCount}
              </div>
            </div>
            <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md">
              <div className="text-stone-500 dark:text-zinc-400">Primary / Academic</div>
              <div className="mt-1 text-base font-semibold font-mono-tabular text-stone-900 dark:text-zinc-100">
                {Math.round(analysis.balanceMetrics.primaryRecordShare * 100)}%
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Tone Distribution Spectrum */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
            Source Tone & Framing Distribution
          </h3>
          <span className="text-xs font-mono-tabular text-stone-500 dark:text-zinc-400">
            {docsWithTone.length} of {activeCase.docs.length} sources tone-profiled
          </span>
        </div>

        {docsWithTone.length === 0 ? (
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Run extraction on ingested documents in the Sources view to populate per-source tone, emotional valence, subjectivity, attribution ratio, and omission profiles.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            {(Object.keys(TONE_LABELS) as ToneClassification[]).map((t) => {
              const count = toneCounts[t];
              const pct = Math.round((count / docsWithTone.length) * 100);
              return (
                <div
                  key={t}
                  className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1.5"
                >
                  <div className="text-xs text-stone-500 dark:text-zinc-400">
                    {TONE_LABELS[t]}
                  </div>
                  <div className="text-lg font-semibold font-mono-tabular text-stone-900 dark:text-zinc-100">
                    {count}{' '}
                    <span className="text-xs font-normal text-stone-400 dark:text-zinc-500">
                      ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-stone-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-700 dark:bg-blue-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {docsWithTone.length > 0 && (
          <div className="divide-y divide-stone-200 dark:divide-zinc-800 border-t border-stone-200 dark:border-zinc-800 pt-2">
            {docsWithTone.map((d) => (
              <div
                key={d.id}
                className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-stone-900 dark:text-zinc-100 truncate">
                    {d.title}
                  </div>
                  <div className="text-stone-500 dark:text-zinc-400">
                    {d.provider} · {TONE_LABELS[d.toneProfile!.tone]} · Valence{' '}
                    <span className="font-mono-tabular">
                      {d.toneProfile!.emotionalValence >= 0 ? '+' : ''}
                      {d.toneProfile!.emotionalValence.toFixed(2)}
                    </span>{' '}
                    · Certainty: {d.toneProfile!.certaintyLevel}
                    {d.toneProfile!.nlpMetrics && (
                      <>
                        {' '}
                        · Subj:{' '}
                        <span className="font-mono-tabular">
                          {Math.round(d.toneProfile!.nlpMetrics.subjectivityScore * 100)}%
                        </span>{' '}
                        · Attribution:{' '}
                        <span className="font-mono-tabular">
                          {Math.round(d.toneProfile!.nlpMetrics.attributionRatio * 100)}%
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-stone-600 dark:text-zinc-300 lg:text-right max-w-xl">
                  {d.toneProfile!.loadedTerms.length > 0 ? (
                    <span>
                      Loaded markers: {d.toneProfile!.loadedTerms.slice(0, 4).join(', ')}
                    </span>
                  ) : (
                    <span>No loaded rhetoric flagged</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Narrative Clusters & Omission Matrix */}
      {!analysis ? (
        <section className="p-10 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg text-center space-y-2">
          <Layers className="w-6 h-6 mx-auto text-stone-400" />
          <div className="text-sm font-medium text-stone-800 dark:text-zinc-200">
            No cross-corpus narrative grouping generated yet
          </div>
          <p className="text-xs text-stone-500 dark:text-zinc-400 max-w-lg mx-auto">
            Click "Analyze Narratives & Omissions" or "Run Statistical NLP" once your corpus contains ingested sources to cluster competing perspectives and expose factual omissions.
          </p>
        </section>
      ) : (
        <>
          {/* Impartiality Summary & Cluster Filter */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Narrative Clusters ({analysis.clusters.length})
              </h3>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-zinc-950 rounded-md">
                <button
                  onClick={() => setSelectedClusterId('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap ${
                    selectedClusterId === 'all'
                      ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400'
                  }`}
                >
                  All Clusters
                </button>
                {analysis.clusters.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedClusterId(c.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap max-w-[180px] truncate ${
                      selectedClusterId === c.id
                        ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 shadow-xs'
                        : 'text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-sm text-stone-700 dark:text-zinc-300 leading-relaxed border-y border-stone-200 dark:border-zinc-800 py-3">
              {analysis.impartialitySummary}
            </p>

            {/* Side-by-side Comparative Cluster Summary Table */}
            {analysis.clusters.length > 1 && (
              <div className="overflow-x-auto border border-stone-200 dark:border-zinc-800 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-50 dark:bg-zinc-950 border-b border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 font-semibold">Narrative Cluster</th>
                      <th className="py-2.5 px-3 font-semibold">Tone</th>
                      <th className="py-2.5 px-3 font-semibold">Valence</th>
                      <th className="py-2.5 px-3 font-semibold">Subjectivity</th>
                      <th className="py-2.5 px-3 font-semibold">Cohesion</th>
                      <th className="py-2.5 px-3 font-semibold">Representative Terms</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {analysis.clusters.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-3 font-medium text-stone-900 dark:text-zinc-100">
                          {c.label} ({c.docIds.length})
                        </td>
                        <td className="py-2.5 px-3 text-stone-600 dark:text-zinc-300">
                          {TONE_LABELS[c.dominantTone] || c.dominantTone}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular">
                          {(c.averageValence ?? 0) >= 0 ? '+' : ''}
                          {(c.averageValence ?? 0).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular">
                          {Math.round((c.subjectivityScore ?? 0) * 100)}%
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular">
                          {Math.round((c.cohesionScore ?? 1) * 100)}%
                        </td>
                        <td className="py-2.5 px-3 text-stone-500 dark:text-zinc-400">
                          {(c.representativeTerms || []).slice(0, 4).join(', ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {visibleClusters.map((cluster) => (
                <div
                  key={cluster.id}
                  className="p-5 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-stone-500 dark:text-zinc-400 flex flex-wrap gap-x-2">
                      <span>
                        Dominant Tone: {TONE_LABELS[cluster.dominantTone] || cluster.dominantTone}
                      </span>
                      <span>·</span>
                      <span className="font-mono-tabular">{cluster.docIds.length} source(s)</span>
                      {cluster.cohesionScore !== undefined && (
                        <>
                          <span>·</span>
                          <span className="font-mono-tabular">
                            Cohesion {Math.round(cluster.cohesionScore * 100)}%
                          </span>
                        </>
                      )}
                      {cluster.averageValence !== undefined && (
                        <>
                          <span>·</span>
                          <span className="font-mono-tabular">
                            Valence {cluster.averageValence >= 0 ? '+' : ''}
                            {cluster.averageValence.toFixed(2)}
                          </span>
                        </>
                      )}
                    </div>
                    <h4 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                      {cluster.label}
                    </h4>
                  </div>

                  <p className="text-sm text-stone-700 dark:text-zinc-300 leading-relaxed">
                    <span className="font-semibold">Core Premise: </span>
                    {cluster.corePremise}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                    <span className="font-semibold text-stone-700 dark:text-zinc-300">
                      Framing Mechanism:{' '}
                    </span>
                    {cluster.framingMechanism}
                  </p>

                  {cluster.representativeTerms && cluster.representativeTerms.length > 0 && (
                    <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                      <span className="font-semibold text-stone-700 dark:text-zinc-300">
                        TF-IDF Key Terms:{' '}
                      </span>
                      <span className="font-mono-tabular">
                        {cluster.representativeTerms.join(', ')}
                      </span>
                    </div>
                  )}

                  {cluster.sharedOmissions.length > 0 && (
                    <div className="pt-2 border-t border-stone-100 dark:border-zinc-800">
                      <div className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">
                        Shared Omissions in This Group
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-stone-600 dark:text-zinc-300">
                        {cluster.sharedOmissions.map((om, idx) => (
                          <li key={idx}>{om}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {cluster.docIds.length > 0 && (
                    <div className="pt-2 border-t border-stone-100 dark:border-zinc-800 text-xs text-stone-500 dark:text-zinc-400">
                      <span className="font-semibold text-stone-700 dark:text-zinc-300">
                        Grouped Sources:{' '}
                      </span>
                      {cluster.docIds
                        .map((id) => docLookup.get(id)?.title || id)
                        .join(' / ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Omission Comparison Matrix */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div>
              <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Cross-Corpus Omission Matrix
              </h3>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                Compares verified baseline facts against how each narrative cluster reports, minimizes, contests, or omits them.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-zinc-800 text-stone-500 dark:text-zinc-400">
                    <th className="py-2.5 pr-4 font-semibold">Baseline Fact & Source Basis</th>
                    <th className="py-2.5 px-4 font-semibold">Cluster Coverage vs. Omission</th>
                    <th className="py-2.5 pl-4 font-semibold">Framing Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-zinc-800">
                  {analysis.omissionMatrix.map((row) => (
                    <tr key={row.factId} className="align-top">
                      <td className="py-3.5 pr-4 max-w-xs">
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          {row.baselineFact}
                        </div>
                        <div className="mt-1 text-stone-500 dark:text-zinc-400">
                          Basis: {row.sourceBasis}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1.5">
                          {row.coverage.map((cov, idx) => (
                            <div key={idx} className="flex items-start gap-2">
                              <span
                                className={`uppercase tracking-wide w-20 shrink-0 ${
                                  COVERAGE_STYLE[cov.status] || 'text-stone-600'
                                }`}
                              >
                                {cov.status}
                              </span>
                              <div>
                                <span className="font-medium text-stone-800 dark:text-zinc-200">
                                  {cov.clusterLabel}:{' '}
                                </span>
                                <span className="text-stone-600 dark:text-zinc-400">
                                  {cov.note}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 pl-4 max-w-xs text-stone-600 dark:text-zinc-300">
                        {row.framingImpact}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Association vs Coordination Warnings */}
          {analysis.associationWarnings.length > 0 && (
            <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                  Association vs. Coordination Safeguards
                </h3>
              </div>
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {analysis.associationWarnings.map((w, idx) => (
                  <div key={idx} className="py-3 space-y-1 text-xs">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100">
                      {w.claim} · {w.evidenceLevel >= 5 ? 'supported (multiple roots)' : 'unproven (so far)'}
                    </div>
                    <p className="text-stone-600 dark:text-zinc-300">{w.reason}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

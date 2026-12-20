import React, { useState } from 'react';
import { Camera, Download, FileText, Loader2, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import type { InvestigationCase } from '../types/investigation.ts';
import type { StudioHandoffPayload } from './ChatImageAttachmentCard.tsx';

interface ReportTabProps {
  activeCase: InvestigationCase;
  isGeneratingReport: boolean;
  isCritiquing: boolean;
  onGenerateReport: () => Promise<void>;
  onCritiqueReport: () => Promise<void>;
  onSaveWorkingNotes: (notes: string) => void;
  onAddKillCondition: (condition: string) => void;
  onRemoveKillCondition: (idx: number) => void;
  onRemoveReportVisual?: (visualId: string) => void;
  onOpenInPhotoStudio?: (handoff: StudioHandoffPayload) => void;
}

export const ReportTab: React.FC<ReportTabProps> = ({
  activeCase,
  isGeneratingReport,
  isCritiquing,
  onGenerateReport,
  onCritiqueReport,
  onSaveWorkingNotes,
  onAddKillCondition,
  onRemoveKillCondition,
  onRemoveReportVisual,
  onOpenInPhotoStudio,
}) => {
  const [notesDraft, setNotesDraft] = useState(activeCase.report);
  const [killDraft, setKillDraft] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);

  React.useEffect(() => {
    setNotesDraft(activeCase.report);
  }, [activeCase.id, activeCase.report]);

  const report = activeCase.structuredReport;
  const consolidated = activeCase.orchestration?.consolidatedReport;
  const critique = activeCase.critique;
  const reportVisuals = Array.isArray(activeCase.reportVisuals) ? activeCase.reportVisuals : [];

  const handleDownloadMarkdown = () => {
    let md =
      consolidated?.markdown ||
      report?.markdown ||
      `# ${activeCase.title}\n\n## Research Question\n${activeCase.question}\n\n## Working Conclusions\n${notesDraft}\n`;

    if (
      report?.comparativeClusters?.length &&
      !md.includes('Comparative Narrative') &&
      !md.includes('Narrative Cluster')
    ) {
      const compLines = [
        '',
        '## Comparative Narrative Cluster & Omission Breakdown',
        ...report.comparativeClusters.map(
          (c) =>
            `- **${c.clusterLabel}** (${c.sourceCount} source(s), tone: ${c.dominantTone}, valence: ${c.averageValence.toFixed(
              2
            )}, subjectivity: ${Math.round(c.subjectivityScore * 100)}%): ${
              c.framingSummary
            } | Omissions: ${c.significantOmissions.join('; ') || 'None flagged'}`
        ),
      ];
      md += '\n' + compLines.join('\n');
    }

    if (reportVisuals.length > 0) {
      const visLines = [
        '',
        '## Inserted Visuals & Diagrams (Synthetic / Non-Evidentiary)',
        ...reportVisuals.map(
          (v) =>
            `### ${v.title}\n- Origin: ${v.origin} (${v.providerLabel}) · SHA-256: \`${v.sha256}\`\n- Notice: ${v.syntheticWarning}\n- Caption: ${v.caption}\n- Asset Path: ${v.url}`
        ),
      ];
      md += '\n' + visLines.join('\n');
    }

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeCase.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-8">
      {/* Report Action Header */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-xl font-semibold text-stone-900 dark:text-zinc-100">
            Impartial Investigative Report & Adversarial Audit
          </h2>
          <p className="text-xs text-stone-500 dark:text-zinc-400">
            Synthesizes verified facts, narrative/omission comparisons, plausible unverified leads, unsupported claims, and falsification tests in clear, unbiased prose.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            disabled={isGeneratingReport}
            onClick={onGenerateReport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            {isGeneratingReport ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            {report ? 'Regenerate Unbiased Report' : 'Generate Unbiased Report'}
          </button>

          <button
            disabled={isCritiquing}
            onClick={onCritiqueReport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md hover:bg-stone-800 dark:hover:bg-zinc-200 disabled:opacity-50 whitespace-nowrap"
          >
            {isCritiquing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            Run Adversarial Critique
          </button>

          <button
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Markdown
          </button>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      </section>

      {/* Pre-Release Verification Sign-Off Receipt */}
      <section
        aria-label="Verification Release Receipt"
        className="p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-lg text-xs"
      >
        {(() => {
          const categoryCount = new Set(activeCase.docs.map((d) => d.category)).size;
          const unreviewedContra = activeCase.edges.reduce(
            (sum, e) => sum + e.contra.filter((c) => c.status === 'unreviewed').length,
            0
          );
          const customKills = activeCase.killConditions.filter(
            (k) =>
              k.trim().length >= 8 &&
              k.trim() !== 'A primary regulatory or statutory filing contradicts the alleged mechanism.' &&
              k.trim() !== 'Independent cross-spectrum sources corroborate an alternative non-coordinated explanation.' &&
              k.trim() !== 'Discovery of undisclosed compensation or communications overriding the recorded recusal.' &&
              k.trim() !== 'Audit logs showing Tender #NMA-2025-04 specifications were altered after bid opening.'
          ).length;

          const checks = [
            { label: 'Source Categories (2+)', ok: activeCase.docs.length >= 2 && categoryCount >= 2 },
            { label: `Counter-Evidence Reviewed (${unreviewedContra} open)`, ok: unreviewedContra === 0 },
            { label: `Custom Kill Test (${customKills})`, ok: customKills > 0 },
            { label: 'Adversarial Critique', ok: Boolean(critique) },
          ];

          return (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-semibold text-stone-800 dark:text-zinc-200">
                Verification Sign-Off Receipt:
              </span>
              <div className="flex flex-wrap items-center gap-4">
                {checks.map((ch) => (
                  <span
                    key={ch.label}
                    className={
                      ch.ok
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-amber-700 dark:text-amber-400 font-medium'
                    }
                  >
                    {ch.ok ? 'Pass' : 'Pending'} · {ch.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })()}
      </section>

      {/* Orchestrated 11-Section Consolidated Intelligence Report */}
      {consolidated && (
        <article className="p-6 sm:p-8 bg-white dark:bg-zinc-900 border border-blue-200 dark:border-blue-900/50 rounded-lg space-y-6">
          <header className="border-b border-stone-200 dark:border-zinc-800 pb-4 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-blue-700 dark:text-blue-400 font-semibold">
              <span>Multi-System Consolidated Intelligence Report</span>
              <span>·</span>
              <span>Confidence: {consolidated.confidenceAndEvidence.overallConfidence}</span>
              <span>·</span>
              <span className="font-mono-tabular">
                {new Date(consolidated.generatedAt).toLocaleString()}
              </span>
            </div>
            <h2 className="text-xl lg:text-2xl font-semibold text-stone-900 dark:text-zinc-100">
              {consolidated.originalQuestion}
            </h2>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-sm">
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                1. Executive Summary
              </h3>
              <p className="text-stone-700 dark:text-zinc-300 leading-relaxed">
                {consolidated.executiveSummary}
              </p>
            </section>
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                2. Direct Answer to Original Question
              </h3>
              <p className="text-stone-700 dark:text-zinc-300 leading-relaxed">
                {consolidated.directAnswer}
              </p>
            </section>
          </div>

          <section className="space-y-1.5 text-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              3. Research Methodology
            </h3>
            <p className="text-stone-700 dark:text-zinc-300 leading-relaxed">
              {consolidated.researchMethodology}
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              4. Main Findings ({consolidated.mainFindings.length})
            </h3>
            <div className="divide-y divide-stone-200 dark:divide-zinc-800 border border-stone-200 dark:border-zinc-800 rounded-md">
              {consolidated.mainFindings.map((mf, idx) => (
                <div key={idx} className="p-3.5 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold uppercase text-blue-700 dark:text-blue-400">
                      {mf.originatingSystem} · Grade {mf.evidenceGrade}/7
                    </span>
                    <span className="text-stone-500 dark:text-zinc-400">{mf.sourceReliability}</span>
                  </div>
                  <p className="text-sm text-stone-800 dark:text-zinc-200">{mf.finding}</p>
                  {mf.sourceReferences.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-stone-500 dark:text-zinc-400">
                      {mf.sourceReferences.map((sr, i) =>
                        sr.url ? (
                          <a
                            key={i}
                            href={sr.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-blue-600"
                          >
                            {sr.title} ({sr.provider})
                          </a>
                        ) : (
                          <span key={i}>
                            {sr.title} ({sr.provider})
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              5. Supporting Evidence &amp; Citations ({consolidated.supportingEvidenceAndCitations.length})
            </h3>
            <div className="max-h-56 overflow-y-auto divide-y divide-stone-200 dark:divide-zinc-800 border border-stone-200 dark:border-zinc-800 rounded-md text-xs">
              {consolidated.supportingEvidenceAndCitations.map((c, idx) => (
                <div key={idx} className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    {c.url ? (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        {c.sourceTitle}
                      </a>
                    ) : (
                      <span className="font-medium">{c.sourceTitle}</span>
                    )}
                    <div className="text-stone-500 dark:text-zinc-400">
                      {c.provider} · {c.category} · {c.retrievalDepth}
                      {c.date ? ` · ${c.date}` : ''}
                    </div>
                  </div>
                  <span className="text-[11px] text-stone-500 dark:text-zinc-400 shrink-0">
                    {c.reliabilityAssessment}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              6. Contributions from Participating Systems
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {consolidated.systemContributions.map((sc) => (
                <div
                  key={sc.system}
                  className="p-3 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-stone-900 dark:text-zinc-100">
                      {sc.label}
                    </span>
                    <span className="font-mono-tabular text-[11px] uppercase text-stone-500 dark:text-zinc-400">
                      {sc.status}
                    </span>
                  </div>
                  <p className="text-stone-600 dark:text-zinc-300">{sc.summary}</p>
                  {sc.disagreementsOrCaveats.length > 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      {sc.disagreementsOrCaveats.join('; ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <section className="space-y-2">
              <h3 className="font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                7. Contradictory Findings &amp; Disagreements
              </h3>
              <ul className="space-y-2">
                {consolidated.contradictoryFindings.map((cf, idx) => (
                  <li
                    key={idx}
                    className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded-md space-y-1"
                  >
                    <div className="font-semibold text-stone-900 dark:text-zinc-100">
                      {cf.topic} ({cf.raisedBy} · {cf.status})
                    </div>
                    <div className="text-stone-600 dark:text-zinc-300">
                      {cf.positions.join(' vs. ')}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                8. Alternative Explanations
              </h3>
              <ul className="list-disc pl-4 space-y-1.5 text-stone-700 dark:text-zinc-300">
                {consolidated.alternativeExplanations.map((alt, idx) => (
                  <li key={idx}>{alt}</li>
                ))}
              </ul>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-3 border-t border-stone-200 dark:border-zinc-800 text-xs">
            <section className="space-y-1.5">
              <h3 className="font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                9. Confidence &amp; Evidence
              </h3>
              <div className="font-semibold text-stone-900 dark:text-zinc-100 uppercase">
                {consolidated.confidenceAndEvidence.overallConfidence} confidence · Mean{' '}
                {consolidated.confidenceAndEvidence.meanEvidenceGrade}/7
              </div>
              <p className="text-stone-600 dark:text-zinc-300">
                {consolidated.confidenceAndEvidence.rationale}
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                10. Unanswered Questions
              </h3>
              <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-zinc-300">
                {consolidated.unansweredQuestions.map((uq, idx) => (
                  <li key={idx}>{uq}</li>
                ))}
              </ul>
            </section>

            <section className="space-y-1.5">
              <h3 className="font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                11. Final Assessment
              </h3>
              <p className="text-stone-700 dark:text-zinc-200 leading-relaxed">
                {consolidated.finalAssessment}
              </p>
            </section>
          </div>
        </article>
      )}

      {/* Main Editorial Report Canvas */}
      {report && (
        <article className="p-8 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-8">
          <header className="border-b border-stone-200 dark:border-zinc-800 pb-6 space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-widest text-stone-500 dark:text-zinc-400">
              <span>Provisional Verdict · {report.verdictLabel}</span>
              <span>·</span>
              <span className="font-mono-tabular">
                Generated {new Date(report.generatedAt).toLocaleDateString()}
              </span>
              {report.engineMode && (
                <>
                  <span>·</span>
                  <span className="font-mono-tabular text-blue-700 dark:text-blue-400">
                    {report.engineMode === 'hybrid_gemini_nlp'
                      ? 'Hybrid Gemini + NLP'
                      : 'Statistical NLP'}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-2xl lg:text-3xl font-semibold text-stone-900 dark:text-zinc-100 text-balance">
              {activeCase.title}
            </h2>
            <p className="text-base text-stone-700 dark:text-zinc-300 leading-relaxed pt-2">
              {report.executiveSummary}
            </p>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Primary Reading Column */}
            <div className="lg:col-span-8 space-y-8 max-w-prose">
              <section className="space-y-3">
                <h3 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                  01. Confirmed Findings
                </h3>
                {report.confirmedFindings.length === 0 ? (
                  <p className="text-sm text-stone-500 dark:text-zinc-400">
                    No findings currently meet the threshold for verified primary confirmation.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {report.confirmedFindings.map((item, idx) => (
                      <div key={idx} className="py-3 space-y-1">
                        <p className="text-sm text-stone-800 dark:text-zinc-200 leading-relaxed">
                          {item.finding}
                        </p>
                        <div className="text-xs text-stone-500 dark:text-zinc-400">
                          Evidence Level {item.evidenceLevel}/7 · Sources:{' '}
                          {item.sources.join(', ') || 'See workspace citations'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-4">
                <h3 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                  02. Balanced Comparative Narrative & Omission Analysis
                </h3>
                {report.balanceAssessment && (
                  <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md text-xs text-stone-700 dark:text-zinc-300">
                    <span className="font-semibold text-stone-900 dark:text-zinc-100">
                      Corpus Balance Assessment:{' '}
                    </span>
                    {report.balanceAssessment}
                  </div>
                )}
                <p className="text-sm text-stone-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                  {report.narrativeAndOmissionSynthesis}
                </p>

                {report.comparativeClusters && report.comparativeClusters.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    {report.comparativeClusters.map((cc) => (
                      <div
                        key={cc.clusterId}
                        className="p-4 border border-stone-200 dark:border-zinc-800 rounded-md space-y-2 text-xs"
                      >
                        <div className="font-semibold text-stone-900 dark:text-zinc-100">
                          {cc.clusterLabel}
                        </div>
                        <div className="text-stone-500 dark:text-zinc-400 font-mono-tabular">
                          {cc.sourceCount} source(s) · {cc.dominantTone.replace('_', ' ')} · Valence{' '}
                          {cc.averageValence >= 0 ? '+' : ''}
                          {cc.averageValence.toFixed(2)} · Subj {Math.round(cc.subjectivityScore * 100)}%
                        </div>
                        <p className="text-stone-600 dark:text-zinc-300 leading-relaxed">
                          {cc.framingSummary}
                        </p>
                        {cc.keyEmphasis.length > 0 && (
                          <div>
                            <span className="font-semibold text-stone-800 dark:text-zinc-200">
                              Central Emphasis:{' '}
                            </span>
                            <span className="text-stone-600 dark:text-zinc-400">
                              {cc.keyEmphasis[0]}
                            </span>
                          </div>
                        )}
                        {cc.significantOmissions.length > 0 && (
                          <div className="text-red-700 dark:text-red-400">
                            <span className="font-semibold">Significant Omissions: </span>
                            {cc.significantOmissions.join('; ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {report.omissionHighlights && report.omissionHighlights.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                      Comparative Baseline Omissions
                    </div>
                    <div className="divide-y divide-stone-200 dark:divide-zinc-800 border border-stone-200 dark:border-zinc-800 rounded-md">
                      {report.omissionHighlights.map((oh, idx) => (
                        <div key={idx} className="p-3 space-y-1 text-xs">
                          <div className="font-medium text-stone-900 dark:text-zinc-100">
                            {oh.baselineFact}
                          </div>
                          <div className="text-stone-600 dark:text-zinc-400">
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Included:{' '}
                            </span>
                            {oh.includedByClusters.join(', ') || 'None'} ·{' '}
                            <span className="text-red-700 dark:text-red-400 font-medium">
                              Omitted/Minimized:{' '}
                            </span>
                            {oh.omittedByClusters.join(', ') || 'None'}
                          </div>
                          <div className="text-stone-500 dark:text-zinc-400 italic">
                            Impact: {oh.editorialImpact}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                  03. Plausible but Unverified Leads
                </h3>
                {report.plausibleLeads.length === 0 ? (
                  <p className="text-sm text-stone-500 dark:text-zinc-400">
                    None recorded.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {report.plausibleLeads.map((lead, idx) => (
                      <div key={idx} className="py-3 space-y-1">
                        <div className="text-sm font-medium text-stone-900 dark:text-zinc-100">
                          {lead.lead}
                        </div>
                        <div className="text-xs text-stone-600 dark:text-zinc-400">
                          Evidentiary Gap: {lead.gap} · Level {lead.evidenceLevel}/7
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
                  04. Unsupported or Contradicted Claims
                </h3>
                {report.unsupportedOrContradicted.length === 0 ? (
                  <p className="text-sm text-stone-500 dark:text-zinc-400">
                    None flagged.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {report.unsupportedOrContradicted.map((u, idx) => (
                      <div key={idx} className="py-2.5 text-sm">
                        <span className="font-medium text-stone-900 dark:text-zinc-100">
                          {u.claim}
                        </span>
                        <span className="text-stone-500 dark:text-zinc-400">
                          {' — '}
                          {u.disposition}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Margin Rail: Missing Evidence & Next Leads */}
            <aside className="lg:col-span-4 space-y-6 border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-zinc-800 pt-6 lg:pt-0 lg:pl-6">
              <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-widest font-semibold text-stone-500 dark:text-zinc-400">
                  Missing Documentary Evidence
                </h4>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-stone-700 dark:text-zinc-300">
                  {report.missingDocumentaryEvidence.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-4 border-t border-stone-200 dark:border-zinc-800">
                <h4 className="text-xs uppercase tracking-widest font-semibold text-stone-500 dark:text-zinc-400">
                  Priority Next Leads
                </h4>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-stone-700 dark:text-zinc-300">
                  {report.topNextLeads.map((l, idx) => (
                    <li key={idx}>{l}</li>
                  ))}
                </ol>
              </div>
            </aside>
          </div>
        </article>
      )}

      {/* Inserted Visuals & Diagrams Section (Always Non-Evidentiary) */}
      {reportVisuals.length > 0 && (
        <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
                Inserted Visuals &amp; Diagrams ({reportVisuals.length})
              </h3>
              <p className="text-xs text-stone-500 dark:text-zinc-400">
                Synthetic / AI-generated illustrations &amp; diagrams inserted from chat or Photo Studio. Never treated as primary evidence of real-world events or identities.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reportVisuals.map((vis) => (
              <div
                key={vis.id}
                className="rounded-lg border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    <ShieldAlert className="w-3 h-3" /> SYNTHETIC / NOT EVIDENCE
                  </span>
                  <span className="font-mono-tabular text-[10px] text-stone-500 dark:text-zinc-400">
                    {vis.providerLabel} · SHA {vis.sha256.slice(0, 10)}
                  </span>
                </div>

                <div className="h-52 rounded border border-stone-300 dark:border-zinc-800 bg-[#0B0E14] flex items-center justify-center overflow-hidden">
                  <img
                    src={vis.url}
                    alt={vis.title}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

                <div className="space-y-1">
                  <div className="font-semibold text-stone-900 dark:text-zinc-100">{vis.title}</div>
                  <div className="text-stone-600 dark:text-zinc-300">{vis.caption}</div>
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">
                    {vis.syntheticWarning}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 dark:border-zinc-800">
                  {onOpenInPhotoStudio && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInPhotoStudio({
                          url: vis.url,
                          assetId: vis.assetId,
                          title: vis.title,
                          prompt: vis.caption,
                          sha256: vis.sha256,
                          origin: vis.origin,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800"
                    >
                      <Camera className="w-3 h-3" /> Open in Photo Studio
                    </button>
                  )}
                  {onRemoveReportVisual && (
                    <button
                      type="button"
                      onClick={() => onRemoveReportVisual(vis.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Working Notes, Critique & Kill Conditions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              Investigator Working Conclusion
            </h3>
            {notesSaved && (
              <span className="text-xs text-emerald-700 dark:text-emerald-400">Saved</span>
            )}
          </div>
          <textarea
            rows={5}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            placeholder="Record only conclusions strictly supported by verified sources..."
            className="w-full px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
          />
          <button
            onClick={() => {
              onSaveWorkingNotes(notesDraft);
              setNotesSaved(true);
              setTimeout(() => setNotesSaved(false), 2000);
            }}
            className="px-4 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md whitespace-nowrap"
          >
            Save Working Notes
          </button>

          {/* Critique Results */}
          {critique && (
            <div className="pt-4 mt-4 border-t border-stone-200 dark:border-zinc-800 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                Adversarial Critique
              </div>
              <p className="text-xs text-stone-700 dark:text-zinc-300 leading-relaxed">
                {critique.summary}
              </p>
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {critique.issues.map((iss, idx) => (
                  <div key={idx} className="py-2.5 text-xs space-y-1">
                    <div className="font-semibold text-stone-900 dark:text-zinc-100">
                      <span className="uppercase text-amber-700 dark:text-amber-400 mr-2">
                        [{iss.severity}]
                      </span>
                      {iss.issue}
                    </div>
                    <div className="text-stone-500 dark:text-zinc-400">
                      Verification test: {iss.test}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <div>
            <h3 className="text-base font-semibold text-stone-900 dark:text-zinc-100">
              Falsification & Kill Conditions
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
              State explicitly what documentary observation would disprove your working hypothesis.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              value={killDraft}
              onChange={(e) => setKillDraft(e.target.value)}
              placeholder="e.g., Earlier independent draft predating the lobbying contact..."
              className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <button
              onClick={() => {
                if (!killDraft.trim()) return;
                onAddKillCondition(killDraft.trim());
                setKillDraft('');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
          {activeCase.killConditions.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              No kill conditions defined yet.
            </p>
          ) : (
            <ul className="divide-y divide-stone-200 dark:divide-zinc-800 text-xs">
              {activeCase.killConditions.map((kc, idx) => (
                <li
                  key={idx}
                  className="py-2.5 flex items-start justify-between gap-3 text-stone-700 dark:text-zinc-300"
                >
                  <span>{kc}</span>
                  <button
                    onClick={() => onRemoveKillCondition(idx)}
                    className="text-stone-400 hover:text-red-700 dark:hover:text-red-400 shrink-0"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

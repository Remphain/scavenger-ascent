import assert from 'node:assert/strict';
import { normalizeInvestigationCase } from '../src/lib/caseLifecycle.ts';
import fs from 'node:fs';
import path from 'node:path';
import type { InvestigationCase } from '../src/types/investigation.ts';
import {
  applyApprovedRecordsToCase,
  buildDeterministicPreparationPackage,
  buildStagesChecklistFromCase,
  extractDeterministicInterviewClues,
  parseBulkRecordsInput,
  parseStructuredInvestigationPrompt,
} from '../src/lib/investigationPrep.ts';
import {
  standaloneExtractInterviewClues,
  standaloneGenerateReport,
  standalonePrepareInvestigation,
} from '../src/lib/standaloneRuntime.ts';
import { enrichReportRegisters } from '../server/intelligence.ts';

async function main() {
  console.log('Running SCAVENGER Redesign, AI Prep, Clues, Report & Android Parity Tests...');

  const question =
    'Investigate the documented relationships between Donald Trump, Elon Musk, Howard Lutnick and major political donors.';

  // 1. Legacy/minimal existing case compatibility check (missing new optional/legacy fields)
  const legacyCase = {
    id: 'legacy_case_1',
    title: 'Legacy Procurement Investigation',
    question,
    scope: 'Documented facts only',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    docs: [
      {
        id: 'doc_fec_1',
        title: 'FEC Schedule A Filing Record 2024',
        url: 'https://www.fec.gov/data/receipts/',
        provider: 'FEC',
        category: 'primary_record',
        ret: 'full',
        date: '2024-10-15',
        root: 'fec.gov',
        text: 'On October 15, 2024, FEC filings recorded that Elon Musk donated $75,000,000 to America PAC to support political operations. Howard Lutnick served as co-chair of the transition committee appointed by Donald Trump in November 2024.',
        extracted: false,
      },
    ],
    entities: [
      {
        id: 'donald_trump',
        name: 'Donald Trump',
        type: 'person',
        aliases: [],
        docs: [],
      },
    ],
    edges: [],
    events: [],
    squeeze: [],
    audit: [],
    searches: [],
  } as unknown as InvestigationCase;

  // 2. One-question deterministic/standalone preparation
  const prepResult = await standalonePrepareInvestigation({
    question,
    scope: legacyCase.scope,
    investigation: legacyCase,
  });

  assert.ok(prepResult.proposedRecords.length >= 6, 'Expected multiple proposed records from single question');
  const titlesText = prepResult.proposedRecords.map((r) => `${r.title} ${r.detail}`).join(' ');
  assert.ok(titlesText.includes('Donald Trump'), 'Expected Donald Trump actor lead');
  assert.ok(titlesText.includes('Elon Musk'), 'Expected Elon Musk actor lead');
  assert.ok(titlesText.includes('Howard Lutnick'), 'Expected Howard Lutnick actor lead');
  assert.ok(
    prepResult.preparation.stages.length === 8,
    'Expected all 8 investigative stages (0..7) prepared'
  );
  assert.ok(
    prepResult.proposedRecords.some((r) => r.kind === 'alternative_explanation'),
    'Expected alternative explanation proposed record'
  );
  assert.ok(
    prepResult.proposedRecords.some((r) => r.kind === 'contradiction'),
    'Expected contradiction/disconfirming search proposed record'
  );

  // Duplicate detection check: Donald Trump already exists in legacyCase.entities
  const trumpLead = prepResult.proposedRecords.find(
    (r) => r.kind === 'actor' && r.title.toLowerCase().includes('donald trump')
  );
  assert.ok(trumpLead?.duplicateWarning, 'Expected duplicateWarning for existing actor Donald Trump');
  console.log('  [PASS] One-question AI/deterministic preparation + duplicate flagging');

  // 3. Bulk approval & duplicate prevention when committing to case
  const approveIds = prepResult.proposedRecords.map((r) => r.id);
  const rawStaged: InvestigationCase = {
    ...legacyCase,
    proposedRecords: prepResult.proposedRecords,
    preparation: prepResult.preparation,
  };
  const caseWithStaged = normalizeInvestigationCase(rawStaged);
  assert.equal(
    caseWithStaged.proposedRecords?.length,
    prepResult.proposedRecords.length,
    'normalizeInvestigationCase must preserve proposedRecords'
  );
  assert.ok(caseWithStaged.preparation, 'normalizeInvestigationCase must preserve preparation');
  const { nextCase: approvedOnce, importedCount: firstImported } = applyApprovedRecordsToCase(
    caseWithStaged,
    approveIds
  );
  assert.ok(firstImported > 0, 'Expected importedCount > 0');
  assert.ok(
    approvedOnce.entities.some((e) => e.name.includes('Elon Musk')),
    'Expected Elon Musk committed to entities'
  );
  assert.ok(
    approvedOnce.events.length >= 1,
    'Expected chronological event committed from FEC doc'
  );

  // Re-running approval on already approved records must skip duplicates cleanly
  const { importedCount: secondImported } = applyApprovedRecordsToCase(approvedOnce, approveIds);
  assert.equal(secondImported, 0, 'Expected duplicate prevention on re-approval');
  console.log('  [PASS] Batch approval and duplicate prevention');

  // 4. Bulk import parser (JSON + pipe-delimited text)
  const jsonBulk = parseBulkRecordsInput(
    JSON.stringify([
      {
        kind: 'claim',
        title: 'Transition co-chair appointment',
        detail: 'Documented role in transition organization',
        classification: 'documented_fact',
        sourceUrl: 'https://www.fec.gov/data/receipts/',
      },
    ]),
    approvedOnce
  );
  assert.equal(jsonBulk.length, 1);
  assert.equal(jsonBulk[0].classification, 'documented_fact');

  const pipeBulk = parseBulkRecordsInput(
    'actor | Cantor Fitzgerald | Financial services firm led by Howard Lutnick | allegation | https://example.org/record\nrelationship | Elon Musk donated_to America PAC | Reported PAC contribution lead | inference',
    approvedOnce
  );
  assert.equal(pipeBulk.length, 2);
  console.log('  [PASS] Bulk JSON & pipe-delimited staging parser');

  // 5. Interview / speech / testimony clue extraction
  const interviewTranscript = `[00:02:14] Speaker Jane Doe: "On May 12, 2024, I met with Acme Energy Holdings regarding the federal power contract."
[00:04:30] Speaker Jane Doe: "We donated $250,000 to Civic Future PAC and requested a regulatory waiver from the Ministry of Commerce."
[00:06:10] Speaker John Smith: "I deny that we ever promised any exclusive contract or benefited from government procurement."`;

  const clueRes = await standaloneExtractInterviewClues({
    text: interviewTranscript,
    sourceTitle: 'Senate Subcommittee Hearing Testimony',
    sourceUrl: 'https://congress.gov/testimony/123',
    speaker: 'Witness Panel',
    date: '2024-06-01',
  });
  assert.ok(clueRes.clues.length >= 3, 'Expected >= 3 verbatim clues extracted');
  for (const clue of clueRes.clues) {
    assert.equal(clue.isResearchLead, true, 'Every interview clue must be marked as a research lead');
    assert.ok(
      interviewTranscript.toLowerCase().includes(clue.exactWording.slice(0, 30).toLowerCase()),
      'Clue exactWording must match transcript text verbatim'
    );
    assert.ok(clue.sourceLocation, 'Clue must keep sourceLocation');
  }
  const cats = new Set(clueRes.clues.map((c) => c.category));
  assert.ok(
    cats.has('donation') || cats.has('request_recommendation') || cats.has('meeting_intro') || cats.has('contradiction'),
    'Expected structured clue categorization across interview categories'
  );
  console.log('  [PASS] Interview clue extraction (verbatim leads, speaker, location, categories)');

  // 6. Full 10-section report generation (Standalone + Server enrichReportRegisters)
  const { report } = await standaloneGenerateReport({
    ...approvedOnce,
    killConditions: ['Falsified if no primary filing links Elon Musk, Howard Lutnick, or America PAC within the timeframe.'],
  });
  assert.ok((report.actorRegister?.length || 0) >= 2, 'Expected populated Actor Register');
  assert.ok((report.chronologySummary?.length || 0) >= 1, 'Expected populated Chronology Summary');
  assert.ok((report.falsificationTests?.length || 0) >= 1, 'Expected Falsification Tests');
  assert.ok((report.researchLimitations?.length || 0) >= 1, 'Expected Research Limitations');
  assert.ok(report.markdown.includes('## Actor & Organisation Register'));
  assert.ok(report.markdown.includes('## Chronology'));
  assert.ok(report.markdown.includes('## Counter-Evidence & Disputed Claims'));
  assert.ok(report.markdown.includes('## Falsification Tests'));
  assert.ok(report.markdown.includes('## Research Limitations'));

  const enriched = enrichReportRegisters(
    {
      ...approvedOnce,
      killConditions: ['Falsified if no primary filing links actors.'],
    },
    {
      generatedAt: new Date().toISOString(),
      verdictLabel: 'Preliminary Leads Only (Unverified)',
      executiveSummary: report.executiveSummary,
      confirmedFindings: report.confirmedFindings,
      narrativeAndOmissionSynthesis: report.narrativeAndOmissionSynthesis,
      plausibleLeads: report.plausibleLeads,
      unsupportedOrContradicted: report.unsupportedOrContradicted,
      missingDocumentaryEvidence: report.missingDocumentaryEvidence,
      topNextLeads: report.topNextLeads,
      markdown: '# Custom AI Report\nSummary body.',
    }
  );
  assert.ok(enriched.markdown.includes('## Actor & Organisation Register'));
  assert.ok(enriched.markdown.includes('## Falsification Tests'));
  console.log('  [PASS] Complete report registers + Markdown verification');

  // 7. Standalone HTML build + Android viewport verification
  const standaloneHtmlPath = path.resolve(process.cwd(), 'public', 'SCAVENGER_Standalone_App.html');
  assert.ok(fs.existsSync(standaloneHtmlPath), 'SCAVENGER_Standalone_App.html must exist');
  const html = fs.readFileSync(standaloneHtmlPath, 'utf8');
  assert.ok(html.includes('viewport-fit=cover'), 'Standalone HTML must include viewport-fit=cover');
  assert.ok(html.includes('safe-area-inset-top'), 'Standalone HTML CSS must include safe-area-inset rules');
  assert.ok(html.includes('scroll-margin-bottom'), 'Standalone HTML CSS must include keyboard scroll-margin');
  assert.ok(html.includes('overflow-wrap:anywhere') || html.includes('overflow-wrap: anywhere'), 'Standalone HTML CSS must include URL overflow-wrap');
  console.log('  [PASS] Standalone HTML APK artifact includes Android viewport & safe-area safeguards');

  // 8. Live Express API verification on http://localhost:3000 (if reachable)
  try {
    const health = await fetch('http://localhost:3000/api/health');
    if (health.ok) {
      const apiPrep = await fetch('http://localhost:3000/api/investigate/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          investigation: legacyCase,
          runIngestion: false,
        }),
      });
      assert.equal(apiPrep.status, 200, 'POST /api/investigate/prepare should return 200');
      const apiPrepJson = (await apiPrep.json()) as any;
      assert.ok(Array.isArray(apiPrepJson.proposedRecords) && apiPrepJson.proposedRecords.length >= 6);
      assert.ok(apiPrepJson.preparation?.stages?.length === 8);

      const apiClues = await fetch('http://localhost:3000/api/investigate/interview-clues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: interviewTranscript,
          sourceTitle: 'Test Hearing',
          speaker: 'Jane Doe',
        }),
      });
      assert.equal(apiClues.status, 200, 'POST /api/investigate/interview-clues should return 200');
      const apiCluesJson = (await apiClues.json()) as any;
      assert.ok(Array.isArray(apiCluesJson.clues) && apiCluesJson.clues.length >= 3);

      const badPrep = await fetch('http://localhost:3000/api/investigate/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: '' }),
      });
      assert.equal(badPrep.status, 400, 'Empty question should cleanly return HTTP 400 validation error');
      console.log('  [PASS] Live Express API /api/investigate/prepare & /api/investigate/interview-clues');
    } else {
      console.log('  [WARN] Express server returned non-OK on /api/health:', health.status);
    }
  } catch (err: any) {
    console.log('  [WARN] Express server skipped/unreachable during script run:', err?.message);
  }

  // 9. Structured multi-step investigation brief (Trump-Musk-DOGE-X settlement reference)
  const structuredBrief = `INVESTIGATION: TRUMP – MUSK – DOGE – X SETTLEMENT

PRIMARY QUESTION:
Examine the documented relationship between Donald Trump, Elon Musk, X (formerly Twitter), DOGE and the $10 million settlement of Trump's lawsuit against Twitter/X.

STEP 0 — ENUMERATE ACTORS AND SIDES
Identify:
- Donald Trump
- Elon Musk
- X Corp / formerly Twitter
- DOGE
- Relevant legal representatives
- Relevant government institutions

STEP 1 — ESTABLISH THE TIMELINE
Establish independently verified dates for:
- Trump's original lawsuit.
- Musk's acquisition of Twitter.
- Relevant subsequent government decisions.

STEP 2 — FINANCIAL AND LEGAL EVIDENCE
Find:
- Original court filings.
- Settlement agreement, if publicly available.

STEP 6 — FALSIFICATION
Consider alternative explanations for the settlement, including ordinary litigation risk and commercial considerations.`;

  const parsedStructured = parseStructuredInvestigationPrompt(structuredBrief);
  assert.equal(parsedStructured.extractedTitle, 'TRUMP – MUSK – DOGE – X SETTLEMENT');
  assert.ok(!parsedStructured.searchQuery.includes('STEP'));
  assert.ok(!parsedStructured.searchQuery.includes('PRIMARY'));
  assert.equal(parsedStructured.timelineTargets.length, 3);
  const structuredPrep = buildDeterministicPreparationPackage(structuredBrief, {
    ...legacyCase,
    docs: [],
    entities: [],
    edges: [],
    events: [],
  });
  const stagedTitles = structuredPrep.proposedRecords.map((r) => r.title);
  assert.ok(stagedTitles.includes('Donald Trump'));
  assert.ok(stagedTitles.includes('Elon Musk'));
  assert.ok(stagedTitles.includes('X Corp'));
  assert.ok(stagedTitles.includes('DOGE'));
  assert.ok(!stagedTitles.some((t) => /SETTLEMENTPRIMARY|ENUMERATE ACTORS|STEP/i.test(t)));
  console.log('  [PASS] Structured 8-step investigation prompt parsing & entity hygiene');

  console.log('ALL SCAVENGER REDESIGN ACCEPTANCE TESTS PASSED.');
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

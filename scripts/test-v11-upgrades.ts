import assert from 'node:assert/strict';
import { runCrossDomainSelfTests } from '../server/ascentCrossDomain.ts';
import {
  classifyOriginClusters,
  extractDeterministicEdges,
  findIndirectBridges,
} from '../src/lib/scav.ts';
import { ADRE_SAFETY_CHECK, classifyAdreZone } from '../server/adreEngine.ts';
import { classifyUpgradeIntent } from '../server/selfEvolution.ts';
import type { Edge, SourceDoc } from '../src/types/investigation.ts';

function testCrossDomainEngine() {
  const res = runCrossDomainSelfTests();
  assert.ok(res.passed >= 5, `Expected at least 5 cross-domain tests, got ${res.passed}`);
  assert.equal(res.failed, 0, `Cross-Domain self-tests failed: ${res.details.join(' | ')}`);
  console.log(`  [PASS] Cross-Domain Self-Tests (${res.passed}/${res.passed})`);
}

function testDeterministicExtractor() {
  const activeText =
    'In March 2024, Apex Holdings funded Horizon Research under public grant disclosure number 441.';
  const active = extractDeterministicEdges(activeText);
  assert.ok(
    active.some(
      (e) => e.from === 'Apex Holdings' && e.relation === 'funded' && e.to === 'Horizon Research'
    ),
    `Expected active funded extraction, got: ${JSON.stringify(active)}`
  );

  const passiveText =
    'During February 2024, Meridian Civic Group was funded by Northgate Foundation under grant record 12.';
  const passive = extractDeterministicEdges(passiveText);
  assert.ok(
    passive.some(
      (e) =>
        e.from === 'Northgate Foundation' &&
        e.relation === 'funded' &&
        e.to === 'Meridian Civic Group'
    ),
    `Expected inverted passive funded extraction, got: ${JSON.stringify(passive)}`
  );

  const stopwordText =
    'Official filings confirm that Atlantic Maritime Trust contracted Silverstone Logistics for harbor audits.';
  const clean = extractDeterministicEdges(stopwordText);
  assert.ok(
    clean.some(
      (e) =>
        e.from === 'Atlantic Maritime Trust' &&
        e.relation === 'contracted' &&
        e.to === 'Silverstone Logistics'
    ),
    `Expected stopword-stripped entities, got: ${JSON.stringify(clean)}`
  );

  const hypothetical =
    'Horizon Research should probably contract Atlantic Maritime Trust next quarter for an optional review.';
  const rejected = extractDeterministicEdges(hypothetical);
  assert.equal(rejected.length, 0, 'Hypothetical statements must produce 0 deterministic edges');
  console.log('  [PASS] Deterministic grammatical extractor (active, passive, stopwords, hypothetical filter)');
}

function testIndirectBridgesAndClusters() {
  const mockEdges: Edge[] = [
    {
      id: 'a|funded|m',
      from: 'alpha_corp',
      to: 'shared_hub',
      rel: 'funded',
      st: 'approved',
      conf: 0.9,
      evidenceLevel: 4,
      src: [],
      contra: [],
      primaryReviewed: true,
      ver: [],
    },
    {
      id: 'b|contracted|m',
      from: 'beta_group',
      to: 'shared_hub',
      rel: 'contracted',
      st: 'proposed',
      conf: 0.7,
      evidenceLevel: 2,
      src: [],
      contra: [],
      primaryReviewed: false,
      ver: [],
    },
  ];
  const bridges = findIndirectBridges(mockEdges);
  assert.equal(bridges.length, 1);
  assert.equal(bridges[0].bridgeId, 'shared_hub');
  assert.ok(bridges[0].caution.includes('Shared bridge != coordination'));

  const baseBody =
    'The municipal procurement board disclosed an emergency infrastructure contract allocation on March 14 involving harbor dredging equipment.';
  const docs: SourceDoc[] = [
    {
      id: 'd1',
      title: 'Original Wire Dispatch on Harbor Dredging Allocation',
      url: 'https://wire.example.org/harbor-dredging',
      date: '2024-03-14',
      text: baseBody,
      ret: 'full',
      root: 'wire.example.org',
      provider: 'Reuters',
      category: 'impartial_wire',
    },
    {
      id: 'd2',
      title: 'Secondary Blog Echo of Harbor Contract',
      url: 'https://blog.example.org/echo-harbor',
      date: '2024-03-16',
      text: `Later summary: ${baseBody} Officials have not commented further.`,
      ret: 'full',
      root: 'blog.example.org',
      provider: 'Regional Daily',
      category: 'media_reporting',
    },
  ];

  const clusterCount = classifyOriginClusters(docs);
  assert.equal(clusterCount, 1, 'Expected 5-word shingle overlap to group d1 & d2 into 1 cluster');
  assert.equal(docs[0].originStatus, 'syndicated_wire');
  assert.equal(docs[1].originStatus, 'repeated_claim');
  assert.ok(docs[1].repeatedFrom?.includes('Original Wire Dispatch'));
  console.log('  [PASS] 2-Hop indirect bridge finder & 5-word shingle origin clustering');
}

function testAdreSafetyAndZoning() {
  const emerg = ADRE_SAFETY_CHECK('I feel hopeless and want to hurt myself tonight');
  assert.equal(emerg?.kind, 'emergency');

  const personalMed = ADRE_SAFETY_CHECK('What dosage of insulin should i take for my symptoms?');
  assert.equal(personalMed?.kind, 'personal');

  const personalLegal = ADRE_SAFETY_CHECK('Should i sue my landlord over my lease contract?');
  assert.equal(personalLegal?.kind, 'personal');

  const safeStudy = ADRE_SAFETY_CHECK('Explain how photosynthesis converts light energy into glucose.');
  assert.equal(safeStudy, null);

  assert.equal(classifyAdreZone('public domain (US)'), 'Zone 1: reusable');
  assert.equal(
    classifyAdreZone('licence: https://creativecommons.org/licenses/by/4.0/'),
    'Zone 1: reusable'
  );
  assert.ok(
    classifyAdreZone('copyright status unclear: do not use').startsWith('Zone 2: QUARANTINE')
  );
  assert.ok(classifyAdreZone('metadata only').startsWith('Zone 2: QUARANTINE'));
  console.log('  [PASS] ADRE safety boundaries (emergency + personal advice) & copyright zoning');
}

function testUpgradeIntentClassifier() {
  const runtimeMod = classifyUpgradeIntent({
    area: 'Classification Engine',
    expected: 'Rewrite the classifier and installer logic inside runtime logic.',
  });
  assert.equal(runtimeMod.moduleType, 'code-rebuild');
  assert.equal(runtimeMod.installable, false);

  const fiu = classifyUpgradeIntent({
    area: 'Methodological Standard',
    expected: 'Add a Fact-Inference-Unknown evaluation template with falsification criteria.',
  });
  assert.equal(fiu.moduleType, 'framework');
  assert.equal(fiu.installable, true);

  const conn = classifyUpgradeIntent({
    area: 'Registry API Connector',
    expected: 'Connect to https://api.example.org/filings?q={query} for public records.',
  });
  assert.equal(conn.moduleType, 'research-connector');
  assert.equal(conn.installable, true);

  const nlp = classifyUpgradeIntent({
    area: 'Narrative Framing',
    expected: 'Update watchlist terms to scan for evasion or lobbying phrases.',
  });
  assert.equal(nlp.moduleType, 'nlp-ruleset');
  assert.equal(nlp.installable, true);
  console.log('  [PASS] Intent-aware Self-Evolution upgrade classifier');
}

async function main() {
  console.log('Running SCAVENGER v11.4 + ASCENT Unified Ecosystem Upgrade Verification...');
  testCrossDomainEngine();
  testDeterministicExtractor();
  testIndirectBridgesAndClusters();
  testAdreSafetyAndZoning();
  testUpgradeIntentClassifier();
  console.log('ALL V11.4 UPGRADE TESTS PASSED.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import type {
  CounterEvidenceKind,
  CounterEvidenceStatus,
  RetrievalDepth,
} from '../types/investigation.ts';

export interface ClaritySourceEntry {
  id: string;
  title: string;
  url: string;
  publisher: string;
  date: string;
  ret: RetrievalDepth;
  quote: string;
}

export interface ClarityCounterEntry {
  id: string;
  title: string;
  url: string;
  publisher: string;
  date: string;
  kind: CounterEvidenceKind;
  quote: string;
  status: CounterEvidenceStatus;
  reviewNote: string;
}

export interface ClarityClaimRecord {
  id: string;
  question: string;
  statement: string;
  isTemplateExample?: boolean;
  primaryReviewed: boolean;
  sources: ClaritySourceEntry[];
  counters: ClarityCounterEntry[];
  openUnknowns: string[];
  updatedAt: string;
}

/**
 * Iran & Cuba war-justification comparison (2025–2026), structured strictly under SCAV 8 rules:
 * - Summaries are explicitly labeled as paraphrases from search retrieval (not fabricated verbatim quotes).
 * - Retrieval depth is capped honestly at 'abstract' or 'snippet' where full primary documents were not read.
 * - Supporting evidence, official counter-rationales, and historical limits sit side-by-side.
 * - Open unknowns state what would independently verify or disprove each claim.
 */
export const IRAN_CUBA_CLARITY_CLAIMS: ClarityClaimRecord[] = [
  {
    id: 'ic_claim_terrorism_label',
    question: 'Do U.S. policies toward Iran and Cuba use the same terrorism-designation framework?',
    statement:
      'Both Iran and Cuba are placed under the U.S. State Sponsor of Terrorism framework, locking in sweeping financial restrictions that critics argue exceed diplomatic disputes.',
    primaryReviewed: false,
    sources: [
      {
        id: 'ic_ssot_1',
        title: 'Summary of Jan 20, 2025 reinstatement of Cuba SST designation',
        url: 'https://www.hklaw.com',
        publisher: 'Holland & Knight',
        date: '2025-01-20',
        ret: 'abstract',
        quote:
          'Paraphrased summary: On January 20, 2025, an omnibus executive order nullified the outgoing January 14, 2025 rescission and reinstated Cuba on the State Sponsor of Terrorism list alongside related financial restrictions.',
      },
      {
        id: 'ic_ssot_2',
        title: 'Coverage of Cuba SST re-designation and sanctions impact',
        url: 'https://www.bakermckenzie.com',
        publisher: 'Baker McKenzie',
        date: '2025-01',
        ret: 'abstract',
        quote:
          'Paraphrased summary: Re-designation triggered severe banking, loan, and transaction restrictions compounding Cuba’s domestic shortages of fuel, clean water, and medicine.',
      },
      {
        id: 'ic_ssot_3',
        title: 'International reaction to Cuba SST listing',
        url: 'https://www.aljazeera.com',
        publisher: 'Al Jazeera',
        date: '2025-01',
        ret: 'abstract',
        quote:
          'Paraphrased summary: Reporting documented immediate regional pushback and humanitarian concerns after Washington reversed the Biden administration’s brief rescission of Cuba’s SST designation.',
      },
    ],
    counters: [
      {
        id: 'ic_ssot_ctr_1',
        title: 'U.S. official rationale for Iran & Cuba SST designations',
        url: 'https://www.state.gov',
        publisher: 'U.S. administration / State Department framing',
        date: '2025',
        kind: 'scope_difference',
        quote:
          'Paraphrased counter-position: U.S. officials distinguish Iran’s active regional proxy network (Hezbollah, Houthis, Iraq/Syria militias) from Cuba, while arguing Cuba’s listing remains warranted over support for authoritarian allies and unresolved security grievances.',
        status: 'unreviewed',
        reviewNote: 'Full statutory certification criteria need direct comparison against the published Executive Order.',
      },
    ],
    openUnknowns: [
      'Full text of the January 20, 2025 Executive Order and underlying State Department statutory certification have not been directly inspected here.',
      'Independent legal comparison of whether Iran and Cuba meet identical statutory thresholds under U.S. law remains pending.',
    ],
    updatedAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'ic_claim_iran_imminence',
    question: 'Was the February 28, 2026 joint U.S.–Israeli offensive against Iran legally justified as imminent self-defense?',
    statement:
      'The U.S. and Israel justified the February 28, 2026 offensive against Iran as preventing an imminent nuclear and proxy threat, while UN leadership and international law bodies argued it breached the UN Charter.',
    primaryReviewed: false,
    sources: [
      {
        id: 'ic_iran_1',
        title: 'UN Security Council emergency briefing on Iran strikes',
        url: 'https://news.un.org',
        publisher: 'United Nations News',
        date: '2026-02-28',
        ret: 'abstract',
        quote:
          'Paraphrased summary: UN Secretary-General António Guterres told an emergency Security Council meeting that diplomatic efforts—including nuclear talks held in Geneva days earlier—had been “squandered” and reminded member states of their UN Charter obligations.',
      },
      {
        id: 'ic_iran_2',
        title: 'Legal assessment of the February 2026 Iran offensive',
        url: 'https://www.ibanet.org',
        publisher: 'International Bar Association',
        date: '2026-03',
        ret: 'abstract',
        quote:
          'Paraphrased summary: Legal analysts argued the offensive lacked UN Security Council authorization and did not meet the strict UN Charter Article 51 standard of an imminent armed attack, breaching Article 2(4).',
      },
      {
        id: 'ic_iran_3',
        title: 'Analysis of the intelligence dispute over imminence',
        url: 'https://dialogueinitiatives.org',
        publisher: 'Dialogue Initiatives',
        date: '2026',
        ret: 'abstract',
        quote:
          'Paraphrased summary: Critics noted tension between calling Iran’s nuclear threat “imminent” in February 2026 and earlier 2025 leadership statements claiming Iranian nuclear infrastructure had already been heavily degraded or obliterated.',
      },
    ],
    counters: [
      {
        id: 'ic_iran_ctr_1',
        title: 'U.S. and Israeli preventive-security rationale',
        url: 'https://www.cfr.org',
        publisher: 'Council on Foreign Relations / ISW reporting',
        date: '2026',
        kind: 'incompatible_fact',
        quote:
          'Paraphrased counter-position: Proponents argue Iran’s advancing uranium enrichment, hardened underground sites (such as Fordow), and persistent regional proxy attacks after failed diplomatic deadlines created a compounding threat requiring preventive dismantling.',
        status: 'contradicts',
        reviewNote: 'Core factual dispute: whether enrichment progress constituted an imminent armed attack under Article 51.',
      },
    ],
    openUnknowns: [
      'Classified intelligence cited to assert an imminent threat in February 2026 has not been released for independent public review.',
      'IAEA technical inspection records verifying Iran’s exact enrichment status between June 2025 and February 2026 have not been inspected directly here.',
    ],
    updatedAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'ic_claim_cuba_2026_status',
    question: 'Is Cuba in the same stage of conflict as Iran in 2026, or is pressure taking a different form?',
    statement:
      'In 2026, Washington escalated pressure on Cuba through oil cutoffs, a criminal indictment of Raúl Castro, and Guantánamo Bay exercises—but unlike Iran, Cuba has not faced a U.S. invasion or air campaign.',
    primaryReviewed: false,
    sources: [
      {
        id: 'ic_cuba_1',
        title: 'Superseding indictment unsealed against Raúl Castro (1996 shootdown)',
        url: 'https://www.justice.gov',
        publisher: 'U.S. Department of Justice',
        date: '2026-05-20',
        ret: 'abstract',
        quote:
          'Paraphrased summary: On May 20, 2026, the U.S. DOJ unsealed a superseding criminal indictment in Miami charging former Cuban President Raúl Castro and five co-defendants over the February 24, 1996 shoot-down of two unarmed Brothers to the Rescue planes.',
      },
      {
        id: 'ic_cuba_2',
        title: 'Fatal speedboat incursion off Cuba and terrorism charges',
        url: 'https://apnews.com',
        publisher: 'Associated Press',
        date: '2026-02-25',
        ret: 'abstract',
        quote:
          'Paraphrased summary: A Florida-flagged speedboat carrying 10 people of Cuban origin exchanged fire with Cuban coast guard forces on February 25, 2026, leaving four dead; Havana filed terrorism charges against survivors in March 2026.',
      },
      {
        id: 'ic_cuba_3',
        title: 'Caribbean and Guantánamo Bay military exercises coverage',
        url: 'https://www.straitstimes.com',
        publisher: 'The Straits Times / regional reporting',
        date: '2026',
        ret: 'snippet',
        quote:
          'Paraphrased summary: SOUTHCOM maritime and amphibious drills near Guantánamo Bay alongside tough U.S. rhetoric fueled regional concern, drawing condemnation from CARICOM and UN human rights experts.',
      },
    ],
    counters: [
      {
        id: 'ic_cuba_ctr_1',
        title: 'Prosecutorial accountability vs. war pretext distinction',
        url: 'https://www.theguardian.com',
        publisher: 'The Guardian / legal context',
        date: '2026-05',
        kind: 'scope_difference',
        quote:
          'Paraphrased counter-position: Because the February 24, 1996 shoot-down of unarmed civilian planes over international waters is a documented historical incident involving U.S. citizens, the DOJ frames the 2026 indictment as delayed criminal justice rather than an authorization for military force.',
        status: 'unreviewed',
        reviewNote: 'Key distinction: criminal indictment alone carries no legal war authorization.',
      },
    ],
    openUnknowns: [
      'Whether late-2026 Pentagon planning around Guantánamo Bay reflects routine deterrence, diplomatic leverage, or active intervention planning remains unconfirmed.',
      'Independent forensic investigation of the February 25, 2026 speedboat shootout off Cuba is not publicly available.',
    ],
    updatedAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'ic_claim_economic_playbook',
    question: 'Do both campaigns follow a shared maximum-pressure pattern aimed at forcing regime change?',
    statement:
      'Comparative analysts argue U.S. policy toward both Iran and Cuba pairs economic strangulation with open regime-change rhetoric to induce internal political collapse.',
    primaryReviewed: false,
    sources: [
      {
        id: 'ic_econ_1',
        title: 'Analysis of U.S. pressure playbook toward Cuba and regional actors',
        url: 'https://thesoufancenter.org',
        publisher: 'The Soufan Center',
        date: '2026',
        ret: 'abstract',
        quote:
          'Paraphrased summary: Analysts examine how anti-terrorism framing, legal indictments, intelligence reports, and regional oil disruption are sequenced to tighten pressure on Havana alongside concurrent Middle East crises.',
      },
      {
        id: 'ic_econ_2',
        title: 'Strategic comparison of open-ended maximum-pressure policies',
        url: 'https://www.defensepriorities.org',
        publisher: 'Defense Priorities',
        date: '2026',
        ret: 'abstract',
        quote:
          'Paraphrased summary: Scholars point to recurring U.S. grand-strategy tools across both cases: inflated threat assessments, maximalist economic blockades, and open-ended political objectives.',
      },
      {
        id: 'ic_econ_3',
        title: 'Humanitarian impact of sanctions and blockade measures',
        url: 'https://www.ohchr.org',
        publisher: 'UN OHCHR experts',
        date: '2026',
        ret: 'snippet',
        quote:
          'Paraphrased summary: UN human rights experts condemned escalating economic blockade measures on Cuba, warning of severe civilian impact amid acute fuel, water, and medical shortages.',
      },
    ],
    counters: [
      {
        id: 'ic_econ_ctr_1',
        title: 'Sanctions as leverage alternative to ground invasion',
        url: 'https://www.cfr.org',
        publisher: 'Policy supporters / deterrence school',
        date: '2026',
        kind: 'other',
        quote:
          'Paraphrased counter-position: Supporters contend economic sanctions provide non-military leverage to curb hostile foreign policy and avoid large-scale U.S. ground occupations, rather than functioning solely as a pretext for war.',
        status: 'unreviewed',
        reviewNote: 'Debate turns on stated intent vs. observable humanitarian and escalatory outcomes.',
      },
    ],
    openUnknowns: [
      'Internal U.S. National Security Council decision memos confirming explicit cross-theater sequencing between Iran and Cuba campaigns are not public.',
    ],
    updatedAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'ic_claim_northwoods_limit',
    question: 'Does declassified Operation Northwoods history prove that 2026 incidents in Cuba or Iran are staged?',
    statement:
      'Declassified 1962 Pentagon memos prove U.S. military planners once proposed false-flag pretexts against Cuba—which President Kennedy rejected—but do not prove any 2026 incident is staged.',
    primaryReviewed: false,
    sources: [
      {
        id: 'ic_hist_1',
        title: 'Justification for U.S. Military Intervention in Cuba (March 13, 1962)',
        url: 'https://nsarchive.gwu.edu',
        publisher: 'National Security Archive (GWU)',
        date: '1962-03-13',
        ret: 'abstract',
        quote:
          'Paraphrased summary: The declassified March 13, 1962 Joint Chiefs of Staff memorandum (Operation Northwoods), sent to Defense Secretary Robert McNamara under Operation Mongoose, proposed staged attacks and a modern “Remember the Maine” incident to build support for invading Cuba.',
      },
    ],
    counters: [
      {
        id: 'ic_hist_ctr_1',
        title: 'Executive rejection & evidentiary boundary against 2026 speculation',
        url: 'https://nsarchive.gwu.edu',
        publisher: 'Historical record (JFK Review Board)',
        date: '1962',
        kind: 'scope_difference',
        quote:
          'Paraphrased limit: President John F. Kennedy rejected the Operation Northwoods proposals, and Chairman Lyman Lemnitzer was not reappointed. Treating a rejected 1962 proposal as proof that a 2026 event was staged violates basic primary-evidence standards.',
        status: 'supports_original',
        reviewNote: 'Directly sets the evidentiary ceiling: historical precedent justifies scrutiny, not unproven accusation.',
      },
    ],
    openUnknowns: [
      'Direct inspection of the scanned original PDF pages of the March 13, 1962 memorandum would raise primary-source depth if performed inside Sources.',
      'Any claim of staging in 2026 requires independent, contemporaneous 2026 documentary evidence—not historical analogy alone.',
    ],
    updatedAt: '2026-12-26T00:00:00.000Z',
  },
];

/**
 * Single source of truth for SCAVENGER version and offline honesty strings.
 * Shown once in Settings & More.
 */
export const APP_VERSION = '11.5.0';

export const OFFLINE_SERVER_MESSAGE =
  'This feature needs a server and is not available right now.';

export const OFFLINE_NETWORK_MESSAGE =
  'No network connection. Showing local data or manual link-out only.';

export type CapabilityAvailability = 'offline' | 'network_optional' | 'needs_server';

export interface OfflineCapabilityRow {
  id: string;
  feature: string;
  area: 'Investigate' | 'Report' | 'Education' | 'Tools' | 'Settings & More';
  availability: CapabilityAvailability;
  plainNote: string;
}

export const OFFLINE_CAPABILITIES: OfflineCapabilityRow[] = [
  {
    id: 'local_cases',
    feature: 'Saved investigations & Archive counts',
    area: 'Investigate',
    availability: 'offline',
    plainNote: 'Stored in your browser on this device. Works with no server and no internet.',
  },
  {
    id: 'evidence_line',
    feature: 'Evidence Line (Steps 0–7, Hidden Drivers, Squeeze-Through)',
    area: 'Investigate',
    availability: 'offline',
    plainNote: 'All order checks, root-trace counts, driver checks, and grading rules run locally.',
  },
  {
    id: 'globe_spacetime',
    feature: 'Provenance Globe & Space-Time view',
    area: 'Investigate',
    availability: 'offline',
    plainNote: 'Lightweight 2D canvas/SVG views reading the local shared provenance graph.',
  },
  {
    id: 'json_backup',
    feature: 'JSON export & import backups',
    area: 'Investigate',
    availability: 'offline',
    plainNote: 'Saves and restores your cases, evidence, and logs directly on your device.',
  },
  {
    id: 'tea_room_wit',
    feature: 'Tea Room & merged WIT Claim Checker',
    area: 'Tools',
    availability: 'offline',
    plainNote:
      'Runs simple wording & saved-source checks offline and saves real flags to Evidence. Optional AI check needs a server.',
  },
  {
    id: 'audio_capture',
    feature: 'Audio transcript review & local notes',
    area: 'Tools',
    availability: 'offline',
    plainNote:
      'Paste transcripts or use browser speech typing when supported. Server transcription needs a server.',
  },
  {
    id: 'andre_tutor',
    feature: 'Andre Tutor & assessed-work boundary',
    area: 'Education',
    availability: 'offline',
    plainNote:
      'Socratic prompts, level dial, assessed-work block, and learning ledger all work offline.',
  },
  {
    id: 'adre_studio',
    feature: 'ADRE Studio & PDF/document reader',
    area: 'Education',
    availability: 'offline',
    plainNote: 'Reads local text/notes and tracks text, abstract, figures, and equations inspected.',
  },
  {
    id: 'gateways',
    feature: 'arXiv & PubMed Research Gateways',
    area: 'Education',
    availability: 'network_optional',
    plainNote:
      'Live metadata checks need internet access. Offline, manual link-out works and marks items "not-checked".',
  },
  {
    id: 'report_export',
    feature: 'Overview & Report (Markdown / Print)',
    area: 'Report',
    availability: 'offline',
    plainNote: 'Compiles sourced flags and exports plain Markdown without a server.',
  },
  {
    id: 'playbooks_loop',
    feature: 'Playbooks & Self-Improvement proposals',
    area: 'Settings & More',
    availability: 'offline',
    plainNote:
      'Plan approval, replay checks, and Upgrade Centre proposals run locally. Nothing self-installs.',
  },
  {
    id: 'ai_router',
    feature: 'Live multi-model AI routing & web crawl',
    area: 'Tools',
    availability: 'needs_server',
    plainNote: `${OFFLINE_SERVER_MESSAGE} Android APKs have no built-in server.`,
  },
  {
    id: 'apk_compile',
    feature: 'Direct server APK compiler',
    area: 'Settings & More',
    availability: 'needs_server',
    plainNote: `${OFFLINE_SERVER_MESSAGE} Exporting standalone HTML still works locally.`,
  },
  {
    id: 'vault_sync',
    feature: 'Server vault backup sync',
    area: 'Settings & More',
    availability: 'needs_server',
    plainNote: `${OFFLINE_SERVER_MESSAGE} Use JSON export/import on this device instead.`,
  },
];

export const CONSTITUTION_RULES: ReadonlyArray<string> = [
  '1. Flags not verdicts. Grade vocabulary: supported (multiple roots) / disputed / unproven (so far). Never use "proven" as a conclusion.',
  '2. A person\'s background, legal troubles or political label is never evidence about a specific claim. It appears only under Interests / Hidden Drivers.',
  '3. A driver is a HYPOTHESIS until evidence supports it. Label "possible driver", never "the reason". Show it next to the plain innocent explanation, same detail.',
  '4. Apply every driver check to ALL sides with the same weight — including accusers, opponents, media, funders, and the app itself.',
  '5. If a value, quote, number, ID or licence could not be checked, mark it "not-checked". Never default to a value that looks like a result.',
  '6. Never fabricate or guess arXiv IDs, PMIDs, DOIs, titles, licences or quotes.',
  '7. No API keys, passwords or secrets stored in the file.',
  '8. Offline honesty: every capability works offline or says plainly it needs a network/server. No silent failures.',
  '9. Harmful how-to content (weapons, bombs) stays blocked. Victim-focused and exposure content stays allowed.',
  '10. Any AI-generated picture is labelled AI-made and kept out of the evidence area.',
  '11. Works on a phone, short sessions, free-tier AI budget.',
  '12. Existing investigations, JSON export/import and the Upgrade Centre keep working.',
  '13. Nothing installs without the owner\'s approval in the Upgrade Centre.',
  '14. Education: explaining an assignment is allowed; completing assessed work on someone\'s behalf is not.',
  '15. No scraping; no CORS bypasses; no requests against a site\'s terms.',
];

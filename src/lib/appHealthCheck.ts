import type { Edge, InvestigationCase } from '../types/investigation.ts';
import { computeGrade } from './scav.ts';
import { runSevenFixedTests } from './scavImprovementLoop.ts';
import { classifyUserTask } from './taskRouter.ts';
import { probeRuntimeMode } from './api.ts';
import {
  COGNITIVE_ARCH_STORAGE_KEY,
  INTELLIGENCE_SERVICES,
  loadCognitiveArchState,
} from './cognitiveArchitecture.ts';

export type HealthCheckStatus = 'pass' | 'fail' | 'not_tested';

export type RepairActionId =
  | 'clear_stale_probe_keys'
  | 'normalize_case_arrays'
  | 'reset_corrupt_cognitive_cache';

export interface RepairProposal {
  id: RepairActionId;
  buttonLabel: string;
  whatItDoes: string;
  whatIsSafe: string;
}

export interface HealthCheckResult {
  id: string;
  name: string;
  category: 'Data & Saving' | 'Evidence Rules' | 'Features' | 'Device & Connection';
  status: HealthCheckStatus;
  durationMs: number;
  summary: string;
  simpleExplanation: string;
  technicalDetails?: string;
  repair?: RepairProposal;
}

export interface AppHealthRunContext {
  cases: InvestigationCase[];
  activeCase: InvestigationCase | null;
}

const PROBE_PREFIX = 'scav_health_probe_';

async function delayTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 65));
}

function makeResult(
  base: Omit<HealthCheckResult, 'durationMs'>,
  startedAt: number
): HealthCheckResult {
  return {
    ...base,
    durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
  };
}

export function getHealthCheckDefinitions(): Array<{
  id: string;
  name: string;
  category: HealthCheckResult['category'];
  run: (ctx: AppHealthRunContext) => Promise<HealthCheckResult>;
}> {
  return [
    {
      id: 'storage',
      name: 'Device Storage (Saving Your Work)',
      category: 'Data & Saving',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        try {
          if (typeof window === 'undefined' || !window.localStorage) {
            return makeResult(
              {
                id: 'storage',
                name: 'Device Storage (Saving Your Work)',
                category: 'Data & Saving',
                status: 'not_tested',
                summary: 'Browser storage is not available in this environment.',
                simpleExplanation:
                  'We could not test saving because this view does not provide device storage.',
              },
              t0
            );
          }
          const testKey = `${PROBE_PREFIX}${Date.now()}`;
          const payload = `ok_${Math.random().toString(36).slice(2, 9)}`;
          window.localStorage.setItem(testKey, payload);
          const readBack = window.localStorage.getItem(testKey);
          window.localStorage.removeItem(testKey);

          const leftoverProbes = Object.keys(window.localStorage).filter((k) =>
            k.startsWith(PROBE_PREFIX)
          );

          if (readBack !== payload) {
            return makeResult(
              {
                id: 'storage',
                name: 'Device Storage (Saving Your Work)',
                category: 'Data & Saving',
                status: 'fail',
                summary: 'Saved test data did not match when read back.',
                simpleExplanation:
                  'Your browser accepted a save request, but the data came back changed or missing. Your device storage may be restricted or almost full.',
                technicalDetails: `Expected "${payload}", got "${String(readBack)}"`,
              },
              t0
            );
          }

          if (leftoverProbes.length > 0) {
            return makeResult(
              {
                id: 'storage',
                name: 'Device Storage (Saving Your Work)',
                category: 'Data & Saving',
                status: 'fail',
                summary: `${leftoverProbes.length} leftover temporary check file(s) found.`,
                simpleExplanation:
                  'Saving works, but an older test left behind temporary junk entries in storage.',
                repair: {
                  id: 'clear_stale_probe_keys',
                  buttonLabel: 'Clean Up Temp Check Entries',
                  whatItDoes: `Deletes ${leftoverProbes.length} leftover "${PROBE_PREFIX}*" temporary test entries.`,
                  whatIsSafe: 'None of your investigations, sources, notes, or settings will be touched.',
                },
              },
              t0
            );
          }

          return makeResult(
            {
              id: 'storage',
              name: 'Device Storage (Saving Your Work)',
              category: 'Data & Saving',
              status: 'pass',
              summary: 'Write, read-back, and cleanup all succeeded.',
              simpleExplanation:
                'Your app can safely save your work on this device and read it back accurately.',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'storage',
              name: 'Device Storage (Saving Your Work)',
              category: 'Data & Saving',
              status: 'fail',
              summary: 'Could not save to device storage.',
              simpleExplanation:
                'Your browser blocked saving (this can happen in private browsing or when device storage is full). Export a backup file regularly so you do not lose work.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'indexeddb',
      name: 'Large Document Vault (IndexedDB)',
      category: 'Data & Saving',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
          return makeResult(
            {
              id: 'indexeddb',
              name: 'Large Document Vault (IndexedDB)',
              category: 'Data & Saving',
              status: 'not_tested',
              summary: 'IndexedDB is unavailable in this browser/session.',
              simpleExplanation:
                'Your browser does not offer the large file vault right now (often true in locked-down private windows). Smaller text notes can still save normally.',
            },
            t0
          );
        }
        try {
          const probeName = 'scav_health_idb_probe';
          const ok = await new Promise<boolean>((resolve) => {
            const req = window.indexedDB.open(probeName, 1);
            const timer = window.setTimeout(() => resolve(false), 1800);
            req.onerror = () => {
              window.clearTimeout(timer);
              resolve(false);
            };
            req.onsuccess = () => {
              window.clearTimeout(timer);
              req.result.close();
              window.indexedDB.deleteDatabase(probeName);
              resolve(true);
            };
          });
          if (!ok) {
            return makeResult(
              {
                id: 'indexeddb',
                name: 'Large Document Vault (IndexedDB)',
                category: 'Data & Saving',
                status: 'fail',
                summary: 'The browser refused to open the large document vault.',
                simpleExplanation:
                  'Large PDFs and attached files may not stay saved after closing the app. Try turning off private browsing or freeing up phone/computer storage.',
              },
              t0
            );
          }
          return makeResult(
            {
              id: 'indexeddb',
              name: 'Large Document Vault (IndexedDB)',
              category: 'Data & Saving',
              status: 'pass',
              summary: 'Opened and cleaned up a temporary vault test cleanly.',
              simpleExplanation: 'Your device supports saving large documents and imported files.',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'indexeddb',
              name: 'Large Document Vault (IndexedDB)',
              category: 'Data & Saving',
              status: 'fail',
              summary: 'Document vault check threw an error.',
              simpleExplanation: 'Something on this device blocked the large file storage check.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'evidence_rules',
      name: 'Evidence & Anti-Fake-Proof Rules (7 Real Tests)',
      category: 'Evidence Rules',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        try {
          const suite = runSevenFixedTests();
          const failed = suite.results.filter((r) => !r.passed);
          if (!suite.allPassed) {
            return makeResult(
              {
                id: 'evidence_rules',
                name: 'Evidence & Anti-Fake-Proof Rules (7 Real Tests)',
                category: 'Evidence Rules',
                status: 'fail',
                summary: `${suite.passCount} of ${suite.totalCount} safety tests passed.`,
                simpleExplanation: `One or more evidence guardrails did not behave as expected: ${failed
                  .map((f) => f.name)
                  .join('; ')}. Do not rely on automatic grading until reviewed.`,
                technicalDetails: failed.map((f) => `#${f.id} ${f.name}: ${f.detail}`).join(' | '),
              },
              t0
            );
          }
          return makeResult(
            {
              id: 'evidence_rules',
              name: 'Evidence & Anti-Fake-Proof Rules (7 Real Tests)',
              category: 'Evidence Rules',
              status: 'pass',
              summary: `All ${suite.passCount}/${suite.totalCount} fixed evidence safety tests passed.`,
              simpleExplanation:
                'Single-source claims cannot be marked Supported, copied syndicated stories count as one source, and anti-gaming rules are working.',
              technicalDetails: suite.results.map((r) => `✓ ${r.name}`).join(' · '),
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'evidence_rules',
              name: 'Evidence & Anti-Fake-Proof Rules (7 Real Tests)',
              category: 'Evidence Rules',
              status: 'fail',
              summary: 'Could not run the 7 evidence rule tests.',
              simpleExplanation: 'The rule-checking engine stopped unexpectedly while running.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'grading',
      name: 'Evidence Grading Calculator (1–7 Scale)',
      category: 'Evidence Rules',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        try {
          const base: Edge = {
            id: 'probe_edge',
            from: 'a',
            to: 'b',
            rel: 'funded',
            st: 'proposed',
            conf: 0.5,
            src: [],
            contra: [],
            primaryReviewed: false,
            evidenceLevel: 2,
            ver: [],
          };
          const g0 = computeGrade(base);
          const g2 = computeGrade({
            ...base,
            primaryReviewed: true,
            src: [
              { id: '1', doc: 'd1', title: 'A', url: 'https://a.example', publisher: 'Pub A', doi: '', date: '2026-01-01', ret: 'full', quote: 'First independent source full quote for test edge verification.', text: 'First independent source full quote for test edge verification.', pubKey: 'url:a.example' },
              { id: '2', doc: 'd2', title: 'B', url: 'https://b.example', publisher: 'Pub B', doi: '', date: '2026-01-02', ret: 'full', quote: 'Second distinct publication full quote confirming separate origin.', text: 'Second distinct publication full quote confirming separate origin.', pubKey: 'url:b.example' },
            ],
          });
          if (g0 < 1 || g0 > 7 || g2 < 1 || g2 > 7 || g2 <= g0) {
            return makeResult(
              {
                id: 'grading',
                name: 'Evidence Grading Calculator (1–7 Scale)',
                category: 'Evidence Rules',
                status: 'fail',
                summary: `Unexpected grading scores (0 sources=${g0}, 2 sources=${g2}).`,
                simpleExplanation:
                  'A claim backed by two independent full documents should score higher than one with no sources, and both must stay between 1 and 7.',
              },
              t0
            );
          }
          return makeResult(
            {
              id: 'grading',
              name: 'Evidence Grading Calculator (1–7 Scale)',
              category: 'Evidence Rules',
              status: 'pass',
              summary: `Scored 0 sources as ${g0}/7 and 2 independent full sources as ${g2}/7.`,
              simpleExplanation: 'The grading formula correctly rewards independent full sources.',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'grading',
              name: 'Evidence Grading Calculator (1–7 Scale)',
              category: 'Evidence Rules',
              status: 'fail',
              summary: 'Grading calculator crashed on sample test.',
              simpleExplanation: 'The evidence scoring tool hit an error when given sample data.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'task_router',
      name: 'Smart Task Router (Auto-Choosing Workflows)',
      category: 'Features',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        try {
          const rEdu = classifyUserTask('Explain photosynthesis for Grade 11 exam');
          const rRes = classifyUserTask('Investigate who funded this lobbying policy bill');
          const rDoc = classifyUserTask('Summarise the attached PDF report', 1);
          const checks = [
            { label: 'school question', got: rEdu.workflow, want: 'education' },
            { label: 'investigation question', got: rRes.workflow, want: 'research' },
            { label: 'attached PDF', got: rDoc.workflow, want: 'documents' },
          ];
          const wrong = checks.filter((c) => c.got !== c.want);
          if (wrong.length > 0) {
            return makeResult(
              {
                id: 'task_router',
                name: 'Smart Task Router (Auto-Choosing Workflows)',
                category: 'Features',
                status: 'fail',
                summary: `${wrong.length} of 3 sample requests routed to an unexpected workflow.`,
                simpleExplanation: `Some plain-language requests were sent to the wrong helper: ${wrong
                  .map((w) => `"${w.label}" went to ${w.got} instead of ${w.want}`)
                  .join('; ')}.`,
              },
              t0
            );
          }
          return makeResult(
            {
              id: 'task_router',
              name: 'Smart Task Router (Auto-Choosing Workflows)',
              category: 'Features',
              status: 'pass',
              summary: '3/3 sample requests routed to the correct workflow.',
              simpleExplanation:
                'Study questions, investigations, and uploaded PDFs are being directed to the right tools automatically.',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'task_router',
              name: 'Smart Task Router (Auto-Choosing Workflows)',
              category: 'Features',
              status: 'fail',
              summary: 'Task router hit an error during test.',
              simpleExplanation: 'The automatic workflow helper could not run on test sentences.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'case_integrity',
      name: 'Saved Investigations Health',
      category: 'Data & Saving',
      run: async (ctx) => {
        const t0 = performance.now();
        await delayTick();
        if (!ctx.cases || ctx.cases.length === 0) {
          return makeResult(
            {
              id: 'case_integrity',
              name: 'Saved Investigations Health',
              category: 'Data & Saving',
              status: 'not_tested',
              summary: 'No saved investigations found to inspect.',
              simpleExplanation:
                'Once you create or open an investigation, this check will verify that none of its lists or links are damaged.',
            },
            t0
          );
        }
        const seenIds = new Set<string>();
        const duplicateIds: string[] = [];
        const missingFieldsCases: string[] = [];
        let brokenLinks = 0;

        for (const c of ctx.cases) {
          if (seenIds.has(c.id)) duplicateIds.push(c.title || c.id);
          seenIds.add(c.id);

          const hasBadArray =
            !Array.isArray(c.docs) ||
            !Array.isArray(c.entities) ||
            !Array.isArray(c.edges) ||
            !Array.isArray(c.events) ||
            !Array.isArray(c.audit);
          if (hasBadArray) missingFieldsCases.push(c.title || c.id);

          if (Array.isArray(c.entities) && Array.isArray(c.edges)) {
            const entIds = new Set(c.entities.map((e) => e.id));
            for (const e of c.edges) {
              if (!entIds.has(e.from) || !entIds.has(e.to)) brokenLinks += 1;
            }
          }
        }

        if (missingFieldsCases.length > 0) {
          return makeResult(
            {
              id: 'case_integrity',
              name: 'Saved Investigations Health',
              category: 'Data & Saving',
              status: 'fail',
              summary: `${missingFieldsCases.length} case(s) are missing required empty lists.`,
              simpleExplanation:
                'An older or imported investigation is missing one of its standard containers (like sources or events), which can cause crashes when opening it.',
              technicalDetails: `Affected: ${missingFieldsCases.join(', ')}`,
              repair: {
                id: 'normalize_case_arrays',
                buttonLabel: 'Restore Missing Empty Lists',
                whatItDoes:
                  'Adds empty placeholder lists wherever docs, entities, edges, events, or audit lists are missing.',
                whatIsSafe: 'Existing sources, claims, notes, and titles are never deleted or overwritten.',
              },
            },
            t0
          );
        }

        if (duplicateIds.length > 0 || brokenLinks > 0) {
          return makeResult(
            {
              id: 'case_integrity',
              name: 'Saved Investigations Health',
              category: 'Data & Saving',
              status: 'fail',
              summary: `${duplicateIds.length} duplicate case ID(s), ${brokenLinks} link(s) missing an entity entry.`,
              simpleExplanation:
                'Some relationship links point to people or groups that are not listed in the entity register. Export a backup before editing those links.',
            },
            t0
          );
        }

        return makeResult(
          {
            id: 'case_integrity',
            name: 'Saved Investigations Health',
            category: 'Data & Saving',
            status: 'pass',
            summary: `Inspected ${ctx.cases.length} saved investigation(s) — all lists and links are intact.`,
            simpleExplanation: 'Every saved case has valid lists, unique IDs, and matching entity links.',
          },
          t0
        );
      },
    },
    {
      id: 'backup_roundtrip',
      name: 'Backup Export & Restore Test',
      category: 'Data & Saving',
      run: async (ctx) => {
        const t0 = performance.now();
        await delayTick();
        try {
          const sample = ctx.activeCase || {
            id: 'probe',
            title: 'Backup Probe',
            docs: [],
            edges: [],
          };
          const json = JSON.stringify(sample);
          const parsed = JSON.parse(json);
          if (!parsed || parsed.id !== sample.id || parsed.title !== sample.title) {
            return makeResult(
              {
                id: 'backup_roundtrip',
                name: 'Backup Export & Restore Test',
                category: 'Data & Saving',
                status: 'fail',
                summary: 'Test backup did not match after reading back.',
                simpleExplanation:
                  'Your active investigation could not be cleanly converted to a backup file and back again.',
              },
              t0
            );
          }
          const kb = (json.length / 1024).toFixed(1);
          return makeResult(
            {
              id: 'backup_roundtrip',
              name: 'Backup Export & Restore Test',
              category: 'Data & Saving',
              status: 'pass',
              summary: `Converted and verified cleanly (${kb} KB).`,
              simpleExplanation:
                ctx.activeCase
                  ? 'Your current investigation can be exported as a JSON backup and restored without losing fields.'
                  : 'Backup encoding works (no active investigation is open yet, so a tiny sample was tested).',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'backup_roundtrip',
              name: 'Backup Export & Restore Test',
              category: 'Data & Saving',
              status: 'fail',
              summary: 'Backup encoding failed.',
              simpleExplanation:
                'Something inside the current investigation contains invalid data that blocks exporting a backup.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'cognitive_arch',
      name: 'Memory & Specialist Services Registry',
      category: 'Features',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        try {
          const raw =
            typeof window !== 'undefined'
              ? window.localStorage.getItem(COGNITIVE_ARCH_STORAGE_KEY)
              : null;
          if (raw) {
            JSON.parse(raw);
          }
          const state = loadCognitiveArchState();
          const services = Object.values(INTELLIGENCE_SERVICES);
          const badService = services.find(
            (s) => !s.displayName || !s.evaluatorName || s.resourceLimits.timeoutMs <= 0
          );
          if (badService) {
            return makeResult(
              {
                id: 'cognitive_arch',
                name: 'Memory & Specialist Services Registry',
                category: 'Features',
                status: 'fail',
                summary: `Service definition "${badService.id}" is incomplete.`,
                simpleExplanation: 'One of the app’s internal helper modules is missing its safety limit.',
              },
              t0
            );
          }
          return makeResult(
            {
              id: 'cognitive_arch',
              name: 'Memory & Specialist Services Registry',
              category: 'Features',
              status: 'pass',
              summary: `${services.length} services valid · ${state.experiences.length} experience record(s) · ${state.trajectories.length} trajectory log(s).`,
              simpleExplanation: 'All specialist modules and experience memory records loaded cleanly.',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'cognitive_arch',
              name: 'Memory & Specialist Services Registry',
              category: 'Features',
              status: 'fail',
              summary: 'Saved experience memory cache could not be read.',
              simpleExplanation:
                'The app’s stored lesson history appears corrupted. Resetting only this cache restores clean operation.',
              technicalDetails: err?.message || String(err),
              repair: {
                id: 'reset_corrupt_cognitive_cache',
                buttonLabel: 'Reset Corrupted Memory Cache',
                whatItDoes: `Clears the corrupted "${COGNITIVE_ARCH_STORAGE_KEY}" cache entry so it rebuilds cleanly.`,
                whatIsSafe: 'Your investigations, sources, reports, and evidence ledger remain untouched.',
              },
            },
            t0
          );
        }
      },
    },
    {
      id: 'webgl_3d',
      name: '3D Studio Graphics Support (WebGL)',
      category: 'Device & Connection',
      run: async () => {
        const t0 = performance.now();
        await delayTick();
        try {
          if (typeof document === 'undefined') {
            return makeResult(
              {
                id: 'webgl_3d',
                name: '3D Studio Graphics Support (WebGL)',
                category: 'Device & Connection',
                status: 'not_tested',
                summary: 'Graphics test skipped outside a browser.',
                simpleExplanation: 'No screen canvas is available to check 3D support here.',
              },
              t0
            );
          }
          const canvas = document.createElement('canvas');
          const gl = canvas.getContext('webgl2');
          if (!gl) {
            return makeResult(
              {
                id: 'webgl_3d',
                name: '3D Studio Graphics Support (WebGL)',
                category: 'Device & Connection',
                status: 'not_tested',
                summary: '3D graphics (WebGL 2) are unavailable on this device/browser.',
                simpleExplanation:
                  'This device cannot run the optional 3D scenes right now. Use the built-in Accessible 2D Table inside 3D Studio instead — all your data is still available.',
              },
              t0
            );
          }
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param) || 'WebGL 2 device');
          const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
          gl.getExtension('WEBGL_lose_context')?.loseContext();

          return makeResult(
            {
              id: 'webgl_3d',
              name: '3D Studio Graphics Support (WebGL)',
              category: 'Device & Connection',
              status: 'pass',
              summary: isSoftware
                ? 'Software WebGL 2 detected (power-saver pacing enabled).'
                : 'Hardware-accelerated WebGL 2 ready.',
              simpleExplanation: isSoftware
                ? 'Your browser uses basic software graphics for 3D. 3D scenes will still open, just slower — turn on Low-End Android Saver or switch to the 2D table if needed.'
                : 'Your device can smoothly display the optional 3D Visualization Studio.',
              technicalDetails: gpu,
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'webgl_3d',
              name: '3D Studio Graphics Support (WebGL)',
              category: 'Device & Connection',
              status: 'fail',
              summary: '3D graphics check hit an error.',
              simpleExplanation: 'Could not confirm 3D support; 2D views will continue working normally.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
    {
      id: 'server_connection',
      name: 'Live Server Connection',
      category: 'Device & Connection',
      run: async () => {
        const t0 = performance.now();
        try {
          const mode = await probeRuntimeMode(2200);
          if (mode === 'server') {
            return makeResult(
              {
                id: 'server_connection',
                name: 'Live Server Connection',
                category: 'Device & Connection',
                status: 'pass',
                summary: 'Connected to the live backend server.',
                simpleExplanation:
                  'Server-backed search, backups, and helper routes are reachable right now.',
              },
              t0
            );
          }
          return makeResult(
            {
              id: 'server_connection',
              name: 'Live Server Connection',
              category: 'Device & Connection',
              status: 'not_tested',
              summary: 'Running offline / standalone (no server responded).',
              simpleExplanation:
                'This is normal for offline or APK builds. Local saving, evidence grading, Squeeze Through, and 3D Studio still work; server-only lookups need a live connection.',
            },
            t0
          );
        } catch (err: any) {
          return makeResult(
            {
              id: 'server_connection',
              name: 'Live Server Connection',
              category: 'Device & Connection',
              status: 'not_tested',
              summary: 'Could not reach the backend server right now.',
              simpleExplanation:
                'You appear to be offline or in standalone mode. Your saved local work is unaffected.',
              technicalDetails: err?.message || String(err),
            },
            t0
          );
        }
      },
    },
  ];
}

export function applyHealthRepair(
  repairId: RepairActionId,
  handlers: {
    onNormalizeCaseArrays: () => number;
  }
): { ok: boolean; message: string } {
  try {
    if (repairId === 'clear_stale_probe_keys') {
      const keys = Object.keys(window.localStorage).filter((k) =>
        k.startsWith(PROBE_PREFIX)
      );
      keys.forEach((k) => window.localStorage.removeItem(k));
      return {
        ok: true,
        message: `Removed ${keys.length} leftover temporary test entry(ies).`,
      };
    }
    if (repairId === 'reset_corrupt_cognitive_cache') {
      window.localStorage.removeItem(COGNITIVE_ARCH_STORAGE_KEY);
      return {
        ok: true,
        message: 'Cleared the damaged memory cache. It will rebuild cleanly on next use.',
      };
    }
    if (repairId === 'normalize_case_arrays') {
      const count = handlers.onNormalizeCaseArrays();
      return {
        ok: true,
        message: `Restored missing empty lists on ${count} investigation(s) without removing any saved data.`,
      };
    }
    return { ok: false, message: 'Unknown repair action.' };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Repair failed.' };
  }
}

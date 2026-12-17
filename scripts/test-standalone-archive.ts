import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const htmlPath = path.resolve(process.cwd(), 'public', 'ASCENT_PANOPTIC_Platform.html');
const html = fs.readFileSync(htmlPath, 'utf8');

// Extract all <script> tags
const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const scripts: { attrs: string; body: string; index: number }[] = [];
let m: RegExpExecArray | null;
let idx = 0;
while ((m = scriptRe.exec(html)) !== null) {
  idx++;
  const attrs = m[1] || '';
  const body = m[2] || '';
  if (/\bsrc\s*=/i.test(attrs)) {
    throw new Error(`External <script src=...> found (forbidden in standalone APK build): ${attrs}`);
  }
  if (/type\s*=\s*["']application\/json["']/i.test(attrs)) continue;
  scripts.push({ attrs, body, index: idx });
}

console.log(`Found ${scripts.length} inline executable script block(s). Checking syntax...`);
for (const s of scripts) {
  new vm.Script(s.body, { filename: `ASCENT_PANOPTIC_Platform.script.${s.index}.js` });
}
console.log('Syntax check passed for all inline <script> blocks.');

// Build minimal headless DOM + storage sandbox to execute standalone runtime
class FakeEl {
  tagName: string;
  id = '';
  className = '';
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  children: FakeEl[] = [];
  parentNode: FakeEl | null = null;
  parentElement: FakeEl | null = null;
  hidden = false;
  open = false;
  disabled = false;
  checked = false;
  value = '';
  textContent = '';
  private _innerHTML = '';
  onclick: any = null;
  onchange: any = null;
  oninput: any = null;
  ontoggle: any = null;
  listeners: Record<string, Function[]> = {};

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v: string) { this._innerHTML = String(v ?? ''); }
  get firstElementChild() { return this.children[0] || new FakeEl('div'); }
  get firstChild() { return this.children[0] || new FakeEl('div'); }
  setAttribute(k: string, v: string) {
    this.attributes[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k: string) { return this.attributes[k] ?? null; }
  appendChild(c: FakeEl) { if (!c) return c; c.parentNode = this; c.parentElement = this; this.children.push(c); return c; }
  prepend(c: FakeEl) { if (!c) return; c.parentNode = this; c.parentElement = this; this.children.unshift(c); }
  insertBefore(c: FakeEl, ref: FakeEl | null) { return this.appendChild(c); }
  insertAdjacentHTML(_pos: string, frag: string) { this._innerHTML += frag; }
  remove() { this.parentNode = null; }
  focus() {}
  select() {}
  click() { if (typeof this.onclick === 'function') this.onclick(); }
  addEventListener(ev: string, fn: Function) { (this.listeners[ev] ||= []).push(fn); }
  removeEventListener() {}
  closest() { return null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getContext() {
    return {
      clearRect() {}, beginPath() {}, arc() {}, fill() {}, fillText() {}, setTransform() {},
      globalAlpha: 1, fillStyle: '', font: '', textAlign: '', textBaseline: ''
    };
  }
  classList = {
    set: new Set<string>(),
    add: (c: string) => this.classList.set.add(c),
    remove: (c: string) => this.classList.set.delete(c),
    toggle: (c: string) => {
      if (this.classList.set.has(c)) { this.classList.set.delete(c); return false; }
      this.classList.set.add(c); return true;
    },
    contains: (c: string) => this.classList.set.has(c),
  };
}

const byId: Record<string, FakeEl> = {};
const ensureEl = (id: string, tag = 'div') => {
  if (!byId[id]) { byId[id] = new FakeEl(tag); byId[id].id = id; }
  return byId[id];
};
for (const id of ['tabs', 'main', 'export', 'importBtn', 'importFile', 'diag', 'toast9', 'live', 'banner', 'net', 'apBar', 'scavSubLine']) {
  ensureEl(id);
}
const jsonRegMatch = html.match(/<script[^>]*id=["']registry["'][^>]*>([\s\S]*?)<\/script>/i);
if (jsonRegMatch) {
  const r = ensureEl('registry', 'script');
  r.textContent = jsonRegMatch[1];
}

const lsStore: Record<string, string> = {};
const docListeners: Record<string, Function[]> = {};
const sandbox: any = {
  console,
  setTimeout,
  clearTimeout,
  setInterval: () => 1,
  clearInterval: () => {},
  requestAnimationFrame: () => 1,
  URL,
  Blob,
  TextEncoder,
  TextDecoder,
  atob: (s: string) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s: string) => Buffer.from(s, 'binary').toString('base64'),
  escape: (globalThis as any).escape,
  unescape: (globalThis as any).unescape,
  crypto: crypto.webcrypto,
  navigator: { onLine: true, userAgent: 'NodeSandbox/1.0' },
  location: { href: 'http://localhost:3000/ASCENT_PANOPTIC_Platform.html', protocol: 'http:' },
  localStorage: {
    getItem: (k: string) => (k in lsStore ? lsStore[k] : null),
    setItem: (k: string, v: string) => { lsStore[k] = String(v); },
    removeItem: (k: string) => { delete lsStore[k]; },
  },
  document: {
    title: (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || 'SCAVENGER',
    documentElement: { style: { setProperty() {} }, dataset: {} },
    head: new FakeEl('head'),
    body: new FakeEl('body'),
    activeElement: null,
    createElement: (t: string) => new FakeEl(t),
    getElementById: (id: string) => byId[id] || null,
    querySelector: (sel: string) => sel.startsWith('#') ? (byId[sel.slice(1)] || null) : null,
    querySelectorAll: () => [],
    addEventListener: (ev: string, fn: Function) => { (docListeners[ev] ||= []).push(fn); },
    execCommand: () => false,
  },
  fetch: async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' }),
  matchMedia: () => ({ matches: true }),
  innerWidth: 1024,
  innerHeight: 768,
  devicePixelRatio: 1,
  performance: { now: () => Date.now() },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;

const ctx = vm.createContext(sandbox);
for (const s of scripts) {
  vm.runInContext(s.body, ctx, { filename: `ASCENT_PANOPTIC_Platform.script.${s.index}.js` });
}

async function runVerification() {
  // Give boot() a tick to settle
  await new Promise(r => setTimeout(r, 80));

  // 1. Run built-in runSelfTests()
  const selfRes = await vm.runInContext('runSelfTests()', ctx);
  assert.ok(Array.isArray(selfRes) && selfRes.length >= 23, 'Expected runSelfTests results (>=23), got: ' + JSON.stringify(selfRes));
  for (const r of selfRes) {
    assert.ok(r.ok, `runSelfTests FAILED: ${r.name} (${r.detail})`);
  }
  console.log(`PASS: Core runSelfTests() — ${selfRes.length}/${selfRes.length} passed (includes Archive, Clean Slate & Closed-Loop Self-Upgrade).`);

  // 1b. Run SCAV10._core.selfChecks()
  const s10Res = await vm.runInContext('window.SCAV10._core.selfChecks()', ctx);
  assert.ok(Array.isArray(s10Res) && s10Res.length >= 16, 'Expected SCAV10._core.selfChecks results');
  for (const [name, ok, detail] of s10Res) {
    assert.ok(ok, `SCAV10 selfChecks FAILED: ${name} (${detail})`);
  }
  console.log(`PASS: SCAV10._core.selfChecks() — ${s10Res.length}/${s10Res.length} passed.`);

  // 2. Run AP_PLATFORM self-tests
  const apRes = await vm.runInContext('window.AP_PLATFORM.runAPSelfTests()', ctx);
  assert.ok(Array.isArray(apRes) && apRes.length > 0, 'Expected AP self-tests');
  for (const r of apRes) {
    assert.ok(r.ok, `runAPSelfTests FAILED: ${r.name} (${r.detail})`);
  }
  console.log(`PASS: AP_PLATFORM runAPSelfTests() — ${apRes.length}/${apRes.length} passed.`);

  // 3. End-to-end UI rendering, Backup interop & Closed-Loop Self-Upgrade checks
  const uiChecks = await vm.runInContext(`(async () => {
    D.cases = [];
    clearActiveWorkspaceFields();
    const c1 = scavCreateCleanCase('Procurement Trace 1', 'Who requested clause 7B?');
    c1.docs.push({ id: 'doc1', title: 'Hansard Vol 4', url: 'https://example.org/h4', text: 'Clause 7B discussion text', ret: 'full', provider: 'Parliament' });
    c1.events.push({ id: 'ev1', date: '2026-01-10', title: 'Submission filed' });
    c1.squeeze.push({ id: 'sq1', bill: 'Infrastructure Bill', actor: 'Beta Corp', interest: 'Exemption clause', outcome: 'amended' });
    c1.userNotes = 'Important chronology note';
    c1.tags = ['procurement', 'amendment'];
    c1.domainClassifications = ['Politics', 'Procurement'];
    D.cases.push(c1);
    loadCase(c1);
    saveActiveCase();

    // Test Clear Active Investigation -> Clean Slate -> persist -> reload via applyState
    const okClear = await scavClearActiveInvestigation('Archive before starting new probe');
    if (!okClear) throw new Error('Clear active investigation failed');
    if (D.activeCaseId !== null) throw new Error('Expected Clean Slate activeCaseId === null');

    const cleanHtml = scavCleanSlateHTML();
    if (!cleanHtml.includes('CLEAN SLATE') || !cleanHtml.includes('Procurement Trace 1')) {
      throw new Error('Clean slate HTML missing expected sections');
    }

    const archHtml = scavArchiveHTML();
    if (!archHtml.includes('PERMANENT INVESTIGATION ARCHIVE') || !archHtml.includes('Reopen &amp; Continue') && !archHtml.includes('Reopen & Continue')) {
      throw new Error('Archive HTML missing Reopen control');
    }

    // Export full backup while in Clean Slate, then re-import and verify Clean Slate stays clean
    const exportedJson = buildExport();
    const exportedObj = JSON.parse(exportedJson);
    if (exportedObj.activeCaseId !== null) throw new Error('Clean Slate activeCaseId not preserved in export');

    testMode = true;
    await importPayload(exportedObj);
    testMode = false;
    if (D.activeCaseId !== null) throw new Error('Import should preserve Clean Slate activeCaseId === null');

    // Verify independent backup snapshot exists in storage for c1
    const snaps = await scavListCaseBackups(c1.id);
    if (!snaps.length) throw new Error('Expected backup snapshot stored for archived case c1');

    // Verify single-case export format matches main app (scav8.single-investigation-archive)
    const singleExp = scavSingleArchiveExportObj(D.cases[0]);
    if (singleExp.schema !== 'scav8.single-investigation-archive' || !singleExp.caseData || singleExp.caseData.id !== c1.id) {
      throw new Error('Single archive export schema mismatch');
    }
    // Import single archive with updated note and confirm restore into D.cases
    singleExp.caseData.userNotes = 'Updated externally via main web app';
    testMode = true;
    await importPayload(singleExp);
    testMode = false;
    const updatedCase = D.cases.find(x => x.id === c1.id);
    if (!updatedCase || updatedCase.userNotes !== 'Updated externally via main web app') {
      throw new Error('Single-case import did not update archived case');
    }

    // Reopen and verify all fields preserved
    const reopened = await scavReopenCase(c1.id);
    if (!reopened || reopened.status !== 'REOPENED' || D.squeeze.length !== 1 || D.events.length !== 1 || D.docs.length !== 1) {
      throw new Error('Reopen did not restore full case payload');
    }

    // Closed-loop offline/headless execution test
    D.diagSpecs = [
      { id: 'sp_fw', area: 'Evidence Rules', priority: 'High', type: 'Feature', observed: 'Need checklist', expected: 'Add verification checklist rubric for primary sources' },
      { id: 'sp_ui', area: 'UI Shell', priority: 'Low', type: 'UX', observed: 'Need custom route', expected: 'Add new server endpoint and Android launcher icon' }
    ];
    const loopRes = await window.scavRunClosedLoopUpgrade();
    if (!loopRes || !loopRes.reportMarkdown || !loopRes.autoUpgradedItems.some(x => x.packId === 'spec-fw-spfw')) {
      throw new Error('Closed-loop failed to synthesize & ingest spec-fw-spfw');
    }
    if (!loopRes.codeRebuildItems.some(x => x.area === 'UI Shell')) {
      throw new Error('Closed-loop failed to flag code-only spec for rebuild');
    }
    const diagHtml = window.SCAVENGER_DIAG_HTML();
    const upgHtml = scavSelfImprovePanel();
    if (!diagHtml.includes('apDiagSelfUpgradeLoop') || !upgHtml.includes('scavClosedLoopRun')) {
      throw new Error('Closed-loop UI controls missing from rendered Diagnosis or Upgrade Centre');
    }

    return { cleanLen: cleanHtml.length, archLen: archHtml.length, snapCount: snaps.length, loopPacks: loopRes.autoUpgradedItems.length };
  })()`, ctx);

  console.log(`PASS: End-to-end Clean Slate, Archive UI, Backup Interop, Reopen & Closed-Loop Self-Upgrade verified (${JSON.stringify(uiChecks)}).`);
}

runVerification().catch((err) => {
  console.error('STANDALONE VERIFICATION FAILED:', err);
  process.exit(1);
});

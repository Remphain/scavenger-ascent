import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeKeyFingerprint,
  extractJsonObject,
  getActiveVerifiedProvider,
  getProviderVerificationState,
  sanitizeKeysForStorage,
} from '../src/lib/userAiClient.ts';
import {
  computeGrade,
  distinctPublications,
  validateExtractionCandidate,
} from '../src/lib/scav.ts';
import { calculateYoungerPossibleAge, isChildProtected } from '../src/lib/userProfile.ts';
import { compileAndSignApk } from '../server/apkCompiler.ts';

async function run() {
  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  };

  // 1. No personal details leaked in src/ or server/
  await check('No hardcoded creator personal details in src/ or server/', () => {
    const needles = ['lizosiyabonga@gmail.com', 'e.g., Lizo', 'e.g., Siyabonga'];
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(p));
        else if (/\.(ts|tsx|js|jsx|json)$/.test(entry.name)) out.push(p);
      }
      return out;
    };
    for (const file of [...walk('src'), ...walk('server')]) {
      const content = fs.readFileSync(file, 'utf8');
      for (const needle of needles) {
        assert.ok(!content.includes(needle), `Found personal leak "${needle}" in ${file}`);
      }
    }
  });

  // 2. No fake DEX stub or hardcoded signing secret in apkCompiler.ts or public/downloads
  await check('No fake APK DEX stub or hardcoded signing secret', () => {
    const apkSrc = fs.readFileSync('server/apkCompiler.ts', 'utf8');
    assert.ok(!apkSrc.includes('scavenger-secure-apk-signing-key-2026'), 'Hardcoded secret still present');
    assert.ok(!apkSrc.includes('classes.dex'), 'Fake classes.dex stub still present');
    assert.ok(!fs.existsSync('public/downloads/com_scavenger_intelligence-v103-signed.apk'), 'Fake .apk still exists');
  });

  // 3. No fake peers or hardcoded demo PIN in NearbyChatTab.tsx
  await check('No fake peers or hardcoded demo PIN in NearbyChatTab', () => {
    const src = fs.readFileSync('src/components/NearbyChatTab.tsx', 'utf8');
    assert.ok(!src.includes('Field Agent Alpha'), 'Fake contact still present');
    assert.ok(!src.includes('Emergency Echo Node'), 'Fake contact still present');
    assert.ok(!src.includes("parentPinInput.trim() === '2026'"), 'Hardcoded demo PIN still present');
  });

  // 4. BYOK key verification gate: untested keys are NEVER treated as verified/active
  await check('BYOK untested key is never marked verified', () => {
    const unverified = sanitizeKeysForStorage({ geminiKey: 'test-key-1234', openrouterKey: '' });
    assert.equal(getProviderVerificationState(unverified, 'gemini').state, 'unverified');
    assert.equal(getActiveVerifiedProvider(unverified), null);
  });

  // 5. BYOK key edit clears verification immediately
  await check('BYOK editing a verified key clears verification status', () => {
    const fp = computeKeyFingerprint('original-key');
    const verified = sanitizeKeysForStorage({
      geminiKey: 'original-key',
      openrouterKey: '',
      geminiVerifiedFingerprint: fp,
      geminiVerifiedAt: '2026-12-30T00:00:00Z',
      geminiVerifiedModel: 'gemini-2.5-flash',
    });
    assert.equal(getProviderVerificationState(verified, 'gemini').state, 'verified');

    const edited = sanitizeKeysForStorage({ ...verified, geminiKey: 'changed-key' });
    assert.equal(getProviderVerificationState(edited, 'gemini').state, 'unverified');
    assert.equal(edited.geminiVerifiedFingerprint, undefined);
    assert.equal(getActiveVerifiedProvider(edited), null);
  });

  // 6. JSON extraction strips markdown fences
  await check('BYOK JSON extractor handles fenced responses', () => {
    const parsed = extractJsonObject('```json\n{"executiveSummary":"Verified facts only."}\n```');
    assert.equal(parsed.executiveSummary, 'Verified facts only.');
  });

  // 7. SCAV verbatim quote check rejects hallucinated/missing quotes
  await check('SCAV quote validator enforces verbatim endpoints', () => {
    const text = 'Acme Corp donated $50,000 to Civic Foundation on 12 May 2025 according to public filings.';
    const ok = validateExtractionCandidate(
      {
        from: 'Acme Corp',
        to: 'Civic Foundation',
        relation: 'donated_to',
        quote: 'Acme Corp donated $50,000 to Civic Foundation on 12 May 2025 according to public filings.',
      },
      text
    );
    assert.equal(ok.valid, true);

    const fabricated = validateExtractionCandidate(
      {
        from: 'Acme Corp',
        to: 'Civic Foundation',
        relation: 'donated_to',
        quote: 'Acme Corp secretly bankrolled Civic Foundation for years according to rumours.',
      },
      text
    );
    assert.equal(fabricated.valid, false);

    const hypoText = 'Acme Corp may donate $50,000 to Civic Foundation next quarter if approved by board.';
    const hypo = validateExtractionCandidate(
      {
        from: 'Acme Corp',
        to: 'Civic Foundation',
        relation: 'donated_to',
        quote: hypoText,
      },
      hypoText
    );
    assert.equal(hypo.valid, false);
  });

  // 8. Duplicate publication de-duplication & mechanical grade bounds
  await check('SCAV deduplicates identical publications and clamps grade 1-7', () => {
    const pubs = distinctPublications([
      { id: '1', title: 'Report', url: 'https://example.org/a', publisher: 'Ex', pubKey: 'doi:10.1000/xyz', ret: 'full', quote: 'A long verbatim quote confirming the relationship between entities.', text: 't' },
      { id: '2', title: 'Mirror', url: 'https://mirror.org/a', publisher: 'M', pubKey: 'doi:10.1000/xyz', ret: 'full', quote: 'A long verbatim quote confirming the relationship between entities.', text: 't' },
    ]);
    assert.equal(pubs.size, 1);

    const g = computeGrade({
      src: [{ id: '1', title: 'A', url: 'https://a.org/1', publisher: 'A', pubKey: 'a', ret: 'headline', quote: '', text: '' }],
      contra: [{ id: 'c1', title: 'C', url: '', publisher: 'C', quote: 'x', text: 'x', kind: 'direct_denial', status: 'contradicts', reviewNote: 'checked' }],
      primaryReviewed: false,
    });
    assert.ok(g >= 1 && g <= 7);
  });

  // 9. Age calculation uses conservative younger possible age for child protection
  await check('Conservative birth-year age calculation protects minors', () => {
    const yr = new Date().getFullYear();
    assert.equal(calculateYoungerPossibleAge(yr - 18), 17);
    assert.equal(isChildProtected({ firstName: 'A', lastName: 'B', birthYear: yr - 18 }), true);
    assert.equal(calculateYoungerPossibleAge(yr - 19), 18);
    assert.equal(isChildProtected({ firstName: 'A', lastName: 'B', birthYear: yr - 19 }), false);
  });

  // 10. Real Capacitor Android Build Kit zip generation
  await check('Android Build Kit packages real zip with capacitor config', async () => {
    const res = await compileAndSignApk({
      appName: 'SCAVENGER',
      packageName: 'com.scavenger.intelligence',
      versionCode: 103,
      versionName: '11.5.0',
    });
    assert.equal(res.kind, 'capacitor-android-build-kit');
    assert.ok(res.fileName.endsWith('.zip'));
    assert.ok(res.fileSize > 1000);
  });

  // 11. All Gemini API calls run exclusively server-side
  await check('Zero client-side Gemini API calls or @google/genai imports in src/ or vite configs', () => {
    const forbidden = [
      '@google/genai',
      'generativelanguage.googleapis.com',
      'hasSelectedApiKey',
      'openSelectKey',
      'window.aistudio',
    ];
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(p));
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(p);
      }
      return out;
    };
    const targets = [...walk('src'), 'vite.config.ts', 'vite.standalone.config.ts'];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbidden) {
        assert.ok(!content.includes(token), `Found client-side Gemini reference "${token}" in ${file}`);
      }
    }
    const meta = JSON.parse(fs.readFileSync('metadata.json', 'utf8'));
    assert.ok(
      Array.isArray(meta.majorCapabilities) &&
        meta.majorCapabilities.includes('MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'),
      'metadata.json missing MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'
    );
  });

  console.log(`\nALL ${passed} CORE INTEGRITY CHECKS PASSED.`);
}

run().catch((err) => {
  console.error('CHECK FAILED:', err);
  process.exit(1);
});

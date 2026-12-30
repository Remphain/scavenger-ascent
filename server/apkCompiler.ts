import crypto from 'node:crypto';
import JSZip from 'jszip';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface ApkCompilationRequest {
  appName: string;
  packageName: string;
  versionCode: number;
  versionName: string;
  orientation?: string;
  includeSourceHtml?: boolean;
}

export interface ApkCompilationResult {
  fileName: string;
  fileSize: number;
  sha256: string;
  signedAt: string;
  downloadPath: string;
  kind: 'capacitor-android-build-kit';
  note: string;
  signatureInfo: {
    issuer: string;
    algorithm: string;
    fingerprint: string;
  };
}

export interface ExecutableUpgradePack {
  format: 'scavenger-executable-pack';
  packageVersion: number;
  id: string;
  name: string;
  version: string;
  type: 'executable-extension';
  permissions: string[];
  code: string;
  signature: string;
  installedAt?: string;
}

// Read signing secret from environment; fall back to an ephemeral in-memory random key (never hardcoded).
const EPHEMERAL_PACK_SECRET = crypto.randomBytes(32).toString('hex');
function getPackSigningSecret(): string {
  return process.env.SCAV_PACK_SIGNING_SECRET || EPHEMERAL_PACK_SECRET;
}

export function signExecutableCode(code: string, packId: string): string {
  const hmac = crypto.createHmac('sha256', getPackSigningSecret());
  hmac.update(`${packId}:${code}`);
  return hmac.digest('hex');
}

export function verifyExecutableUpgrade(raw: unknown): ExecutableUpgradePack {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Executable upgrade must be a JSON object.');
  }
  const x = raw as Record<string, any>;
  if (x.format !== 'scavenger-executable-pack') {
    throw new Error('Invalid format: expected "scavenger-executable-pack".');
  }
  if (typeof x.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(x.id)) {
    throw new Error('Invalid executable package ID.');
  }
  if (typeof x.code !== 'string' || !x.code.trim()) {
    throw new Error('Executable code payload is missing.');
  }
  const expectedSig = signExecutableCode(x.code, x.id);
  if (x.signature && x.signature !== expectedSig) {
    throw new Error('Cryptographic signature verification failed for executable upgrade.');
  }
  return {
    format: 'scavenger-executable-pack',
    packageVersion: Number(x.packageVersion) || 1,
    id: x.id,
    name: String(x.name || 'Custom Executable Extension'),
    version: String(x.version || '1.0.0'),
    type: 'executable-extension',
    permissions: Array.isArray(x.permissions) ? x.permissions.map(String) : ['storage'],
    code: x.code,
    signature: expectedSig,
    installedAt: new Date().toISOString(),
  };
}

/**
 * Packages a real Capacitor + Gradle Android Build Kit (.zip) containing:
 * - capacitor.config.json (matching packageName/appId & appName)
 * - GitHub Actions workflow (.github/workflows/build-apk.yml)
 * - The freshly exported standalone web build (web/index.html)
 * - ANDROID_BUILD_GUIDE.md with exact keystore & GitHub Secrets instructions
 *
 * NOTE: A Node web server without the Android SDK & private signing keystore
 * cannot emit an installable signed .apk binary. This function intentionally
 * builds a real build kit instead of a stub .apk archive.
 */
export async function compileAndSignApk(req: ApkCompilationRequest): Promise<ApkCompilationResult> {
  const zip = new JSZip();
  const appName = String(req.appName || 'SCAVENGER').trim().slice(0, 64) || 'SCAVENGER';
  const rawPkg = String(req.packageName || 'com.scavenger.intelligence').trim();
  const packageName = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(rawPkg)
    ? rawPkg
    : 'com.scavenger.intelligence';
  const versionCode = Math.max(1, Math.floor(Number(req.versionCode) || 103));
  const versionName = String(req.versionName || '11.5.0').trim().replace(/[^0-9A-Za-z._-]/g, '') || '11.5.0';

  const capConfig = {
    appId: packageName,
    appName,
    webDir: 'web',
    android: {
      allowMixedContent: false,
      captureInput: true,
      webContentsDebuggingEnabled: false,
    },
  };
  zip.file('capacitor.config.json', JSON.stringify(capConfig, null, 2));

  // Minimal wrapper package.json for running `npx cap add android && npx cap sync android`
  const wrapperPkg = {
    name: packageName.replace(/\./g, '-'),
    version: versionName,
    private: true,
    scripts: {
      'android:add': 'cap add android',
      'android:sync': 'cap sync android',
      'android:open': 'cap open android',
    },
    dependencies: {
      '@capacitor/core': '^7.0.0',
      '@capacitor/android': '^7.0.0',
    },
    devDependencies: {
      '@capacitor/cli': '^7.0.0',
    },
  };
  zip.file('package.json', JSON.stringify(wrapperPkg, null, 2));

  // Read fresh standalone HTML (web/index.html)
  const rootDir = process.cwd();
  let indexHtml = '';
  try {
    indexHtml = await fs.readFile(path.resolve(rootDir, 'public', 'SCAVENGER_Standalone_App.html'), 'utf8');
  } catch {
    try {
      indexHtml = await fs.readFile(path.resolve(rootDir, 'public', 'ASCENT_PANOPTIC_Platform.html'), 'utf8');
    } catch {
      throw new Error('Standalone HTML build not found. Run "npm run build:standalone" first.');
    }
  }
  zip.file('web/index.html', indexHtml);

  // Include real GitHub Actions workflow if present in repo
  try {
    const workflow = await fs.readFile(path.resolve(rootDir, '.github', 'workflows', 'build-apk.yml'), 'utf8');
    zip.file('.github/workflows/build-apk.yml', workflow);
  } catch {
    // Optional if missing
  }

  // Include Android build instructions if present
  try {
    const guide = await fs.readFile(path.resolve(rootDir, 'ANDROID_BUILD_GUIDE.md'), 'utf8');
    zip.file('ANDROID_BUILD_GUIDE.md', guide);
  } catch {
    zip.file(
      'README.txt',
      `SCAVENGER Android Build Kit\nApp ID: ${packageName}\nVersion Code: ${versionCode}\nVersion Name: ${versionName}\n\nRun:\n  npm install\n  npx cap add android\n  npx cap sync android\n  cd android && ./gradlew assembleRelease\n`
    );
  }

  const kitMetadata = {
    kind: 'capacitor-android-build-kit',
    appName,
    packageName,
    versionCode,
    versionName,
    generatedAt: new Date().toISOString(),
  };
  zip.file('build-kit-manifest.json', JSON.stringify(kitMetadata, null, 2));

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  const safePkg = packageName.replace(/[^a-zA-Z0-9_]/g, '_');
  const fileName = `${safePkg}-v${versionCode}-android-build-kit.zip`;
  const outDir = path.resolve(rootDir, 'public', 'downloads');
  await fs.mkdir(outDir, { recursive: true });
  const outFilePath = path.resolve(outDir, fileName);
  if (!outFilePath.startsWith(outDir + path.sep)) {
    throw new Error('Invalid output path.');
  }
  await fs.writeFile(outFilePath, zipBuffer);

  return {
    fileName,
    fileSize: zipBuffer.length,
    sha256,
    signedAt: new Date().toISOString(),
    downloadPath: `/downloads/${fileName}`,
    kind: 'capacitor-android-build-kit',
    note: 'Real installable APKs require Android SDK/Gradle and your private keystore (see ANDROID_BUILD_GUIDE.md inside this kit).',
    signatureInfo: {
      issuer: 'Unsigned build kit (sign in GitHub Actions with your private Android keystore)',
      algorithm: 'SHA-256 checksum',
      fingerprint: sha256.slice(0, 32),
    },
  };
}

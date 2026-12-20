import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * SCAVENGER Buu Updater — Privileged Bootstrap Swap Worker
 *
 * Runs strictly inside a SEPARATE child process spawned by the main Express server.
 * The running server ("the stomach") never mutates its own live capability manifest directly.
 *
 * Responsibilities:
 *  1. Refuse any unsigned or tampered migration artifact ("the sweet").
 *  2. Verify the immutable core manifest hash has not been altered.
 *  3. Apply the migration inside an isolated sandbox directory and run safety checks.
 *  4. Back up the previous mutable capabilities.json checkpoint for rollback.
 *  5. Atomically swap (write temp + rename) the new capabilities.json.
 *
 * Never touches user investigation cases, documents, or evidence records.
 */

interface WorkerCommand {
  action: 'consume';
  stateDir: string;
  artifactPath: string;
}

interface SweetPayload {
  artifactId: string;
  schema: 'scav.buu.sweet';
  schemaVersion: '1.0.0';
  createdAt: string;
  fromVersion: string;
  toVersion: string;
  coreHash: string;
  digestHash: string;
  provenance: {
    builder: string;
    sourceChecksPassed: boolean;
    dependencyScanPassed: boolean;
    staticAnalysisPassed: boolean;
  };
  gainedCapabilities: Array<{
    id: string;
    name: string;
    description: string;
    riskLevel: 'low' | 'medium';
    addedAt: string;
  }>;
  configSnapshot: Record<string, string | number | boolean>;
}

interface SignedSweet {
  payload: SweetPayload;
  signature: string;
  algorithm: 'HMAC-SHA256';
  signedAt: string;
}

function canonicalPayloadJson(payload: SweetPayload): string {
  return JSON.stringify(payload);
}

function respond(obj: Record<string, unknown>, exitCode = 0): never {
  process.stdout.write(JSON.stringify(obj) + '\n');
  process.exit(exitCode);
}

function main(): void {
  const cmdFile = process.argv[2];
  if (!cmdFile || !fs.existsSync(cmdFile)) {
    respond({ ok: false, error: 'Missing worker command file.' }, 2);
  }

  let cmd: WorkerCommand;
  try {
    cmd = JSON.parse(fs.readFileSync(cmdFile, 'utf8')) as WorkerCommand;
  } catch (err: any) {
    respond({ ok: false, error: `Invalid worker command JSON: ${err?.message || err}` }, 2);
  }

  if (cmd.action !== 'consume') {
    respond({ ok: false, error: `Unsupported worker action: ${String(cmd.action)}` }, 2);
  }

  const stateDir = path.resolve(cmd.stateDir);
  const artifactPath = path.resolve(cmd.artifactPath);

  // Containment check: artifact must reside inside stateDir
  if (!artifactPath.startsWith(stateDir + path.sep)) {
    respond({ ok: false, error: 'Artifact path escapes updater state directory.' }, 3);
  }

  const keyPath = path.join(stateDir, '.signing_key');
  const corePath = path.join(stateDir, 'core_manifest.json');
  const capPath = path.join(stateDir, 'capabilities.json');
  const sandboxDir = path.join(stateDir, 'sandbox');
  const backupDir = path.join(stateDir, 'backups');

  if (!fs.existsSync(keyPath)) {
    respond({ ok: false, error: 'Signing key unavailable. Unsigned consumption refused.' }, 4);
  }
  if (!fs.existsSync(artifactPath)) {
    respond({ ok: false, error: 'Signed artifact ("the sweet") not found.' }, 4);
  }
  if (!fs.existsSync(corePath)) {
    respond({ ok: false, error: 'Immutable core manifest missing.' }, 4);
  }

  const signingKey = fs.readFileSync(keyPath, 'utf8').trim();
  const coreManifest = JSON.parse(fs.readFileSync(corePath, 'utf8'));

  let artifact: SignedSweet;
  try {
    artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8')) as SignedSweet;
  } catch (err: any) {
    respond({ ok: false, error: `Artifact parse failed: ${err?.message || err}` }, 5);
  }

  // 1. Refuse unsigned artifacts
  if (!artifact?.payload || !artifact?.signature || artifact.algorithm !== 'HMAC-SHA256') {
    respond(
      {
        ok: false,
        stage: 'verify_signature',
        error: 'Rejected: artifact is missing a valid HMAC-SHA256 signature.',
      },
      10
    );
  }

  // 2. Constant-time signature verification
  const expectedSig = crypto
    .createHmac('sha256', signingKey)
    .update(canonicalPayloadJson(artifact.payload))
    .digest('hex');

  const actualBuf = Buffer.from(String(artifact.signature), 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const signatureValid =
    actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

  if (!signatureValid) {
    respond(
      {
        ok: false,
        stage: 'verify_signature',
        error: 'Rejected: HMAC-SHA256 signature mismatch (tampered or forged artifact).',
      },
      11
    );
  }

  // 3. Verify immutable core integrity
  if (artifact.payload.coreHash !== coreManifest.coreHash) {
    respond(
      {
        ok: false,
        stage: 'verify_core',
        error: 'Rejected: artifact coreHash does not match immutable core manifest.',
      },
      12
    );
  }

  // 4. Verify safety gates in provenance
  const prov = artifact.payload.provenance;
  if (!prov?.staticAnalysisPassed || !prov?.dependencyScanPassed || !prov?.sourceChecksPassed) {
    respond(
      {
        ok: false,
        stage: 'verify_provenance',
        error: 'Rejected: artifact did not pass static analysis, dependency scan, and verification tests.',
      },
      13
    );
  }

  // 5. Apply in isolated sandbox and verify merged mutable capability layer
  fs.mkdirSync(sandboxDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

  const existingCaps = fs.existsSync(capPath)
    ? JSON.parse(fs.readFileSync(capPath, 'utf8'))
    : { version: coreManifest.coreVersion, capabilities: [], updatedAt: new Date().toISOString() };

  const existingList: any[] = Array.isArray(existingCaps.capabilities)
    ? existingCaps.capabilities
    : [];
  const mergedMap = new Map<string, any>();
  for (const item of existingList) {
    if (item && typeof item.id === 'string') mergedMap.set(item.id, item);
  }
  const gainedNow: string[] = [];
  for (const cap of artifact.payload.gainedCapabilities || []) {
    if (!cap || typeof cap.id !== 'string' || typeof cap.name !== 'string') {
      respond(
        {
          ok: false,
          stage: 'sandbox_validate',
          error: 'Rejected: invalid capability descriptor in artifact.',
        },
        14
      );
    }
    if (!mergedMap.has(cap.id)) {
      gainedNow.push(cap.id);
    }
    mergedMap.set(cap.id, {
      ...cap,
      sourceArtifactId: artifact.payload.artifactId,
      active: true,
    });
  }

  const candidateManifest = {
    version: artifact.payload.toVersion,
    coreVersion: coreManifest.coreVersion,
    coreHash: coreManifest.coreHash,
    lastArtifactId: artifact.payload.artifactId,
    updatedAt: new Date().toISOString(),
    capabilities: Array.from(mergedMap.values()),
  };

  const sandboxFile = path.join(sandboxDir, `candidate_${artifact.payload.artifactId}.json`);
  fs.writeFileSync(sandboxFile, JSON.stringify(candidateManifest, null, 2), 'utf8');

  // Re-read sandbox output as a verification step
  const verifiedSandbox = JSON.parse(fs.readFileSync(sandboxFile, 'utf8'));
  if (!Array.isArray(verifiedSandbox.capabilities) || verifiedSandbox.coreHash !== coreManifest.coreHash) {
    respond(
      {
        ok: false,
        stage: 'sandbox_verify',
        error: 'Sandbox verification failed. Atomic swap aborted.',
      },
      15
    );
  }

  // 6. Save rollback checkpoint of previous mutable capabilities.json
  const checkpointId = `ckpt_${Date.now()}`;
  const checkpointPath = path.join(backupDir, `${checkpointId}.json`);
  fs.writeFileSync(checkpointPath, JSON.stringify(existingCaps, null, 2), 'utf8');

  // 7. Atomic swap: write temporary file in same directory + rename
  const tempPath = `${capPath}.tmp.${process.pid}`;
  fs.writeFileSync(tempPath, JSON.stringify(verifiedSandbox, null, 2), 'utf8');
  fs.renameSync(tempPath, capPath);

  respond({
    ok: true,
    pid: process.pid,
    artifactId: artifact.payload.artifactId,
    fromVersion: artifact.payload.fromVersion,
    toVersion: artifact.payload.toVersion,
    checkpointId,
    gainedCapabilities: gainedNow,
    totalCapabilities: verifiedSandbox.capabilities.length,
    swappedAt: verifiedSandbox.updatedAt,
  });
}

main();

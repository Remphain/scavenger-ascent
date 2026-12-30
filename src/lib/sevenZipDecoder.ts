/**
 * Client-side 7-Zip WebAssembly extraction helper for SCAVENGER.
 * Supports password-protected / AES-encrypted .7z archives.
 * Passwords are purely ephemeral: never stored, logged, or transmitted.
 */

export interface ExtractedArchiveFile {
  name: string;
  relativePath: string;
  size: number;
  buffer: ArrayBuffer;
}

export interface ExtractArchiveResult {
  success: boolean;
  files: ExtractedArchiveFile[];
  needsPassword?: boolean;
  error?: string;
  log?: string;
}

let decoderAvailabilityCache: boolean | null = null;

export function getDecoderBasePath(): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return './decoders/7z-wasm';
  }
  return '/decoders/7z-wasm';
}

export async function is7zDecoderAvailable(): Promise<boolean> {
  if (decoderAvailabilityCache !== null) {
    return decoderAvailabilityCache;
  }
  try {
    const base = getDecoderBasePath();
    const res = await fetch(`${base}/7zz.wasm`, { method: 'HEAD', cache: 'no-store' });
    const ctype = res.headers.get('content-type') || '';
    // Must be HTTP ok and NOT the SPA index.html fallback
    const ok = res.ok && !ctype.includes('text/html');
    decoderAvailabilityCache = ok;
    return ok;
  } catch {
    decoderAvailabilityCache = false;
    return false;
  }
}

/**
 * Extract .7z archive using background Web Worker (or main-thread fallback if workers blocked).
 */
export async function extract7zArchive(
  archiveBuffer: ArrayBuffer,
  fileName: string,
  password?: string
): Promise<ExtractArchiveResult> {
  // 1. Try Web Worker extraction
  if (typeof Worker !== 'undefined') {
    try {
      const result = await extractViaWorker(archiveBuffer, fileName, password);
      return result;
    } catch (workerErr: any) {
      console.warn('Worker extraction failed or blocked, attempting fallback:', workerErr);
    }
  }

  // 2. Direct Main-Thread Fallback
  return await extractViaDirectWasm(archiveBuffer, fileName, password);
}

function extractViaWorker(
  archiveBuffer: ArrayBuffer,
  fileName: string,
  password?: string
): Promise<ExtractArchiveResult> {
  return new Promise((resolve) => {
    let worker: Worker | null = null;
    let timeout: any = null;

    const cleanup = () => {
      if (timeout) clearTimeout(timeout);
      if (worker) {
        worker.terminate();
        worker = null;
      }
    };

    try {
      const base = getDecoderBasePath();
      worker = new Worker(`${base}/7z-worker.js`);
    } catch (err: any) {
      cleanup();
      throw err;
    }

    // Set a generous timeout (6 minutes for huge 300MB+ archives)
    timeout = setTimeout(() => {
      cleanup();
      resolve({
        success: false,
        files: [],
        error: `Extraction timed out after 6 minutes for "${fileName}".`,
      });
    }, 360_000);

    const callId = Math.random().toString(36).slice(2);

    worker.onmessage = (e: MessageEvent) => {
      const data = e.data || {};
      if (data.id !== callId) return;
      cleanup();
      resolve({
        success: Boolean(data.success),
        files: (data.files as ExtractedArchiveFile[]) || [],
        needsPassword: Boolean(data.needsPassword),
        error: data.error,
        log: data.log,
      });
    };

    worker.onerror = (err) => {
      cleanup();
      resolve({
        success: false,
        files: [],
        error: `Worker execution error while decoding "${fileName}": ${err.message || 'unknown error'}`,
      });
    };

    // Make copy or transfer
    const clone = archiveBuffer.slice(0);
    worker.postMessage(
      {
        id: callId,
        action: 'extract',
        buffer: clone,
        fileName,
        password: password || undefined,
      },
      [clone]
    );
  });
}

/**
 * Direct main-thread fallback if Web Worker is disallowed by browser policy
 */
async function extractViaDirectWasm(
  archiveBuffer: ArrayBuffer,
  fileName: string,
  password?: string
): Promise<ExtractArchiveResult> {
  try {
    const base = getDecoderBasePath();
    const wasmRes = await fetch(`${base}/7zz.wasm`);
    if (!wasmRes.ok) {
      return {
        success: false,
        files: [],
        error: `7z WASM decoder asset not reachable (HTTP ${wasmRes.status}).`,
      };
    }
    const wasmBinary = await wasmRes.arrayBuffer();

    let SevenZipFactory: any = null;
    try {
      const mod = await import(/* @vite-ignore */ `${base}/7zz.es6.js`);
      SevenZipFactory = mod.default || mod.SevenZip;
    } catch {
      // Dynamic import
      if (typeof (window as any).SevenZip === 'function') {
        SevenZipFactory = (window as any).SevenZip;
      }
    }

    if (!SevenZipFactory) {
      return {
        success: false,
        files: [],
        error: '7-Zip WASM factory could not be instantiated in this environment.',
      };
    }

    let stdout = '';
    let stderr = '';
    let exitStatus = 0;

    const sz = await SevenZipFactory({
      wasmBinary,
      print: (text: string) => {
        stdout += text + '\n';
      },
      printErr: (text: string) => {
        stderr += text + '\n';
      },
      quit: (code: number) => {
        exitStatus = code;
      },
    });

    const callId = Math.random().toString(36).slice(2, 8);
    const archiveName = `in_${callId}.7z`;
    sz.FS.writeFile(archiveName, new Uint8Array(archiveBuffer));

    const outDir = `/out_${callId}`;
    try {
      sz.FS.mkdir(outDir);
    } catch {}

    const args = ['x', '-y', `-o${outDir}`];
    if (password && password.trim()) {
      args.push(`-p${password.trim()}`);
    } else {
      args.push('-p');
    }
    args.push(archiveName);

    let caughtError: any = null;
    try {
      sz.callMain(args);
    } catch (err: any) {
      caughtError = err;
    }

    const files: ExtractedArchiveFile[] = [];
    function walk(dirPath: string, relPrefix: string) {
      let entries: string[] = [];
      try {
        entries = sz.FS.readdir(dirPath);
      } catch {
        return;
      }
      for (const name of entries) {
        if (name === '.' || name === '..') continue;
        const full = dirPath + '/' + name;
        const rel = relPrefix ? `${relPrefix}/${name}` : name;
        try {
          const stat = sz.FS.stat(full);
          if (sz.FS.isDir(stat.mode)) {
            walk(full, rel);
          } else {
            const data = sz.FS.readFile(full);
            files.push({
              name,
              relativePath: rel,
              size: data.length,
              buffer: data.buffer,
            });
            try {
              sz.FS.unlink(full);
            } catch {}
          }
        } catch {}
      }
    }

    walk(outDir, '');
    try {
      sz.FS.unlink(archiveName);
    } catch {}

    if (files.length === 0) {
      const combined = (stdout + ' ' + stderr + ' ' + String(caughtError || '')).toLowerCase();
      if (
        combined.includes('wrong password') ||
        combined.includes('password') ||
        combined.includes('data error') ||
        combined.includes('cannot open encrypted') ||
        exitStatus !== 0 ||
        caughtError
      ) {
        return {
          success: false,
          files: [],
          needsPassword: true,
          error: `Incorrect or missing password for "${fileName}". Please enter the password to decrypt.`,
          log: stdout,
        };
      }
      return {
        success: false,
        files: [],
        error: `Archive "${fileName}" is empty or could not be decoded.`,
        log: stdout,
      };
    }

    return {
      success: true,
      files,
      log: stdout,
    };
  } catch (err: any) {
    return {
      success: false,
      files: [],
      error: `Main-thread decoding failed for "${fileName}": ${err?.message || String(err)}`,
    };
  }
}

/* SCAVENGER 7-Zip WebAssembly Worker
 * Decodes .7z (including AES-encrypted / password-protected archives) in background memory.
 * No password is ever saved, logged, or transmitted over network.
 */

let SevenZipModuleFactory = null;
let cachedWasmBinary = null;

async function loadFactory() {
  if (SevenZipModuleFactory) return SevenZipModuleFactory;
  if (typeof importScripts === 'function') {
    try {
      importScripts('./7zz.umd.js');
      if (typeof self.SevenZip === 'function') {
        SevenZipModuleFactory = self.SevenZip;
        return SevenZipModuleFactory;
      }
    } catch {
      // Fallback to module import below
    }
  }
  try {
    const mod = await import('./7zz.es6.js');
    SevenZipModuleFactory = mod.default || mod.SevenZip;
    return SevenZipModuleFactory;
  } catch (err) {
    throw new Error('Failed to load 7-Zip WASM module: ' + (err.message || String(err)));
  }
}

self.onmessage = async (e) => {
  const { id, action, buffer, password, fileName } = e.data || {};
  if (action === 'ping') {
    self.postMessage({ id, success: true, pong: true });
    return;
  }

  if (action !== 'extract') {
    self.postMessage({ id, success: false, error: 'Unknown action: ' + action });
    return;
  }

  try {
    const factory = await loadFactory();
    if (!cachedWasmBinary) {
      const wasmRes = await fetch('./7zz.wasm');
      if (!wasmRes.ok) {
        throw new Error('Could not load 7zz.wasm (HTTP ' + wasmRes.status + ')');
      }
      cachedWasmBinary = await wasmRes.arrayBuffer();
    }

    let stdout = '';
    let stderr = '';
    let exitStatus = 0;

    const sz = await factory({
      wasmBinary: cachedWasmBinary,
      print: (text) => {
        stdout += text + '\n';
      },
      printErr: (text) => {
        stderr += text + '\n';
      },
      quit: (code) => {
        exitStatus = code;
      },
    });

    const archiveName = 'input_' + id + '.7z';
    sz.FS.writeFile(archiveName, new Uint8Array(buffer));

    const outDir = '/out_' + id;
    try {
      sz.FS.mkdir(outDir);
    } catch {}

    const args = ['x', '-y', `-o${outDir}`];
    if (password && typeof password === 'string' && password.length > 0) {
      args.push(`-p${password}`);
    } else {
      args.push('-p'); // Try without password or empty
    }
    args.push(archiveName);

    let caughtError = null;
    try {
      sz.callMain(args);
    } catch (err) {
      caughtError = err;
    }

    const files = [];
    function walk(dirPath, relPrefix) {
      let entries = [];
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
            // Free memory from virtual FS immediately
            try {
              sz.FS.unlink(full);
            } catch {}
          }
        } catch (err) {
          console.warn('Error reading extracted entry', full, err);
        }
      }
    }

    walk(outDir, '');

    // Cleanup input archive and outDir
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
        self.postMessage({
          id,
          success: false,
          needsPassword: true,
          error: `Incorrect or missing password for "${fileName || 'archive.7z'}". Please enter the password to decrypt.`,
          log: stdout,
        });
        return;
      }
      self.postMessage({
        id,
        success: false,
        error: `Archive "${fileName || 'archive.7z'}" is empty or could not be decoded.`,
        log: stdout,
      });
      return;
    }

    // Transfer buffers back to main thread
    const transferables = files.map((f) => f.buffer);
    self.postMessage(
      {
        id,
        success: true,
        files,
        log: stdout,
      },
      transferables
    );
  } catch (err) {
    self.postMessage({
      id,
      success: false,
      error: err.message || String(err),
    });
  }
};

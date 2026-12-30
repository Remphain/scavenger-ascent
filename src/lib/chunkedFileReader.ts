/**
 * Chunked file reader tuned for low-RAM Android devices (e.g. Tecno Spark Go 2024, 3 GB RAM).
 * Reads files in small slices and yields between chunks so the screen stays responsive
 * and reports accurate percentage progress.
 */

export const DEFAULT_CHUNK_BYTES = 256 * 1024; // 256 KB per slice

export interface ChunkProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  chunkIndex: number;
  totalChunks: number;
}

export interface ChunkReadOptions {
  chunkSizeBytes?: number;
  onProgress?: (progress: ChunkProgress) => void;
  shouldCancel?: () => boolean;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function yieldToUiThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function readFileInChunksAsArrayBuffer(
  file: Blob,
  opts: ChunkReadOptions = {}
): Promise<ArrayBuffer> {
  const totalBytes = file.size;
  const chunkSize = Math.max(32 * 1024, opts.chunkSizeBytes ?? DEFAULT_CHUNK_BYTES);
  const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSize));

  if (totalBytes === 0) {
    opts.onProgress?.({
      loadedBytes: 0,
      totalBytes: 0,
      percent: 100,
      chunkIndex: 1,
      totalChunks: 1,
    });
    return new ArrayBuffer(0);
  }

  // Fast path for tiny files (< 1 chunk)
  if (totalBytes <= chunkSize) {
    const buf = await file.arrayBuffer();
    opts.onProgress?.({
      loadedBytes: totalBytes,
      totalBytes,
      percent: 100,
      chunkIndex: 1,
      totalChunks: 1,
    });
    return buf;
  }

  const out = new Uint8Array(totalBytes);
  let offset = 0;
  let chunkIndex = 0;

  while (offset < totalBytes) {
    if (opts.shouldCancel?.()) {
      throw new Error('File reading cancelled.');
    }
    const end = Math.min(offset + chunkSize, totalBytes);
    const sliceBuf = await file.slice(offset, end).arrayBuffer();
    out.set(new Uint8Array(sliceBuf), offset);
    offset = end;
    chunkIndex += 1;

    const percent = Math.min(100, Math.round((offset / totalBytes) * 100));
    opts.onProgress?.({
      loadedBytes: offset,
      totalBytes,
      percent,
      chunkIndex,
      totalChunks,
    });

    if (offset < totalBytes) {
      await yieldToUiThread();
    }
  }

  return out.buffer;
}

export async function readFileInChunksAsText(
  file: Blob,
  opts: ChunkReadOptions = {}
): Promise<string> {
  const totalBytes = file.size;
  const chunkSize = Math.max(32 * 1024, opts.chunkSizeBytes ?? DEFAULT_CHUNK_BYTES);
  const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSize));

  if (totalBytes === 0) {
    opts.onProgress?.({
      loadedBytes: 0,
      totalBytes: 0,
      percent: 100,
      chunkIndex: 1,
      totalChunks: 1,
    });
    return '';
  }

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const parts: string[] = [];
  let offset = 0;
  let chunkIndex = 0;

  while (offset < totalBytes) {
    if (opts.shouldCancel?.()) {
      throw new Error('File reading cancelled.');
    }
    const end = Math.min(offset + chunkSize, totalBytes);
    const sliceBuf = await file.slice(offset, end).arrayBuffer();
    const isLast = end >= totalBytes;
    parts.push(decoder.decode(sliceBuf, { stream: !isLast }));
    offset = end;
    chunkIndex += 1;

    const percent = Math.min(100, Math.round((offset / totalBytes) * 100));
    opts.onProgress?.({
      loadedBytes: offset,
      totalBytes,
      percent,
      chunkIndex,
      totalChunks,
    });

    if (!isLast) {
      await yieldToUiThread();
    }
  }

  parts.push(decoder.decode());
  return parts.join('');
}

// Pure TypeScript ISO/IEC 18004 QR Code Generator (Byte Mode, Versions 1–14, ECC L/M/Q/H)
// Zero external dependencies or network requests — safe for strict CSP and offline APK builds.

export type QrEcLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrMatrixResult {
  version: number;
  size: number;
  ecLevel: QrEcLevel;
  modules: boolean[][];
}

// Version capacity & Reed-Solomon block definitions [totalCodewords, ecPerBlock, g1Blocks, g1DataCw, g2Blocks, g2DataCw]
// Source: ISO/IEC 18004 Table 7 & Table 9
type EcSpec = [number, number, number, number, number, number];

const EC_SPECS: Record<QrEcLevel, EcSpec[]> = {
  // Index 0 unused; 1..14 = QR Version
  L: [
    [0, 0, 0, 0, 0, 0],
    [26, 7, 1, 19, 0, 0],
    [44, 10, 1, 34, 0, 0],
    [70, 15, 1, 55, 0, 0],
    [100, 20, 1, 80, 0, 0],
    [134, 26, 1, 108, 0, 0],
    [172, 18, 2, 68, 0, 0],
    [196, 20, 2, 78, 0, 0],
    [242, 24, 2, 97, 0, 0],
    [292, 30, 2, 116, 0, 0],
    [346, 18, 2, 68, 2, 69],
    [404, 20, 4, 81, 0, 0],
    [466, 24, 2, 92, 2, 93],
    [532, 26, 4, 107, 0, 0],
    [581, 30, 3, 115, 1, 116],
  ],
  M: [
    [0, 0, 0, 0, 0, 0],
    [26, 10, 1, 16, 0, 0],
    [44, 16, 1, 28, 0, 0],
    [70, 26, 1, 44, 0, 0],
    [100, 18, 2, 32, 0, 0],
    [134, 24, 2, 43, 0, 0],
    [172, 16, 4, 27, 0, 0],
    [196, 18, 4, 31, 0, 0],
    [242, 22, 2, 38, 2, 39],
    [292, 22, 3, 36, 2, 37],
    [346, 26, 4, 43, 1, 44],
    [404, 30, 1, 50, 4, 51],
    [466, 22, 6, 36, 2, 37],
    [532, 22, 8, 37, 1, 38],
    [581, 24, 4, 40, 5, 41],
  ],
  Q: [
    [0, 0, 0, 0, 0, 0],
    [26, 13, 1, 13, 0, 0],
    [44, 22, 1, 22, 0, 0],
    [70, 18, 2, 17, 0, 0],
    [100, 26, 2, 24, 0, 0],
    [134, 18, 2, 15, 2, 16],
    [172, 24, 4, 19, 0, 0],
    [196, 18, 2, 14, 4, 15],
    [242, 22, 4, 18, 2, 19],
    [292, 20, 4, 16, 4, 17],
    [346, 24, 6, 19, 2, 20],
    [404, 28, 4, 22, 4, 23],
    [466, 26, 4, 20, 6, 21],
    [532, 24, 8, 20, 4, 21],
    [581, 20, 11, 16, 5, 17],
  ],
  H: [
    [0, 0, 0, 0, 0, 0],
    [26, 17, 1, 9, 0, 0],
    [44, 28, 1, 16, 0, 0],
    [70, 22, 2, 13, 0, 0],
    [100, 16, 4, 9, 0, 0],
    [134, 22, 2, 11, 2, 12],
    [172, 28, 4, 15, 0, 0],
    [196, 26, 4, 13, 1, 14],
    [242, 26, 4, 14, 2, 15],
    [292, 24, 4, 12, 4, 13],
    [346, 28, 6, 15, 2, 16],
    [404, 24, 3, 12, 8, 13],
    [466, 28, 7, 14, 4, 15],
    [532, 22, 12, 11, 4, 12],
    [581, 24, 11, 12, 5, 13],
  ],
};

// Alignment pattern positions per version (1..14)
const ALIGNMENT_POSITIONS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
];

// GF(256) lookup tables using primitive polynomial 0x11D (285)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(data.length + ecLen);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function encodeFormatInfo(ecLevel: QrEcLevel, maskPattern: number): number {
  const ecBits: Record<QrEcLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };
  const data = (ecBits[ecLevel] << 3) | (maskPattern & 7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeVersionInfo(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

function pushBits(buf: number[], val: number, bitLen: number): void {
  for (let i = bitLen - 1; i >= 0; i--) {
    buf.push((val >> i) & 1);
  }
}

function buildCodewords(bytes: Uint8Array, version: number, ecLevel: QrEcLevel): Uint8Array {
  const [, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = EC_SPECS[ecLevel][version];
  const totalDataCw = g1Blocks * g1Data + g2Blocks * g2Data;

  const bits: number[] = [];
  // Mode 0100 (Byte)
  pushBits(bits, 0b0100, 4);
  // Character count indicator: 8 bits for V1..V9, 16 bits for V10..V26
  const ccBits = version >= 10 ? 16 : 8;
  pushBits(bits, bytes.length, ccBits);

  for (let i = 0; i < bytes.length; i++) {
    pushBits(bits, bytes[i], 8);
  }

  // Terminator up to 4 zero bits
  const maxDataBits = totalDataCw * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCw.push(b);
  }

  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (dataCw.length < totalDataCw) {
    dataCw.push(pads[padIdx % 2]);
    padIdx++;
  }

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let b = 0; b < g1Blocks; b++) {
    const blk = Uint8Array.from(dataCw.slice(offset, offset + g1Data));
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, ecPerBlock));
  }
  for (let b = 0; b < g2Blocks; b++) {
    const blk = Uint8Array.from(dataCw.slice(offset, offset + g2Data));
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEcc(blk, ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const out: number[] = [];
  const maxDataBlockLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataBlockLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }

  return Uint8Array.from(out);
}

function drawFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  row: number,
  col: number
): void {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const isSeparator = dr === -1 || dr === 7 || dc === -1 || dc === 7;
      const inOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      modules[r][c] = !isSeparator && (inOuter || inInner);
      isFunction[r][c] = true;
    }
  }
}

function drawAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerR: number,
  centerC: number
): void {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = centerR + dr;
      const c = centerC + dc;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[r][c] = dist === 0 || dist === 2;
      isFunction[r][c] = true;
    }
  }
}

function setupFunctionModules(version: number): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  // Finder patterns (3 corners) + separators
  drawFinderPattern(modules, isFunction, 0, 0);
  drawFinderPattern(modules, isFunction, 0, size - 7);
  drawFinderPattern(modules, isFunction, size - 7, 0);

  // Alignment patterns
  const pos = ALIGNMENT_POSITIONS[version] || [];
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === pos.length - 1) ||
        (i === pos.length - 1 && j === 0)
      ) {
        continue;
      }
      drawAlignmentPattern(modules, isFunction, pos[i], pos[j]);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0;
    if (!isFunction[6][i]) {
      modules[6][i] = bit;
      isFunction[6][i] = true;
    }
    if (!isFunction[i][6]) {
      modules[i][6] = bit;
      isFunction[i][6] = true;
    }
  }

  // Dark module at (4*version + 9, 8)
  modules[size - 8][8] = true;
  isFunction[size - 8][8] = true;

  // Reserve format info cells
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = true;
    if (i < 7) isFunction[size - 1 - i][8] = true;
  }

  // Reserve & write version info if version >= 7
  if (version >= 7) {
    const vInfo = encodeVersionInfo(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vInfo >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      modules[a][b] = bit;
      isFunction[a][b] = true;
      modules[b][a] = bit;
      isFunction[b][a] = true;
    }
  }

  return { modules, isFunction };
}

function drawCodewords(
  modules: boolean[][],
  isFunction: boolean[][],
  codewords: Uint8Array
): void {
  const size = modules.length;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (!isFunction[row][col]) {
          let bit = false;
          if (bitIdx < totalBits) {
            bit = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          modules[row][col] = bit;
        }
      }
    }
  }
}

function maskCondition(pattern: number, r: number, c: number): boolean {
  switch (pattern) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function writeFormatInfo(
  modules: boolean[][],
  ecLevel: QrEcLevel,
  maskPattern: number
): void {
  const size = modules.length;
  const bits = encodeFormatInfo(ecLevel, maskPattern);

  for (let i = 0; i <= 5; i++) modules[8][i] = ((bits >> i) & 1) === 1;
  modules[8][7] = ((bits >> 6) & 1) === 1;
  modules[8][8] = ((bits >> 7) & 1) === 1;
  modules[7][8] = ((bits >> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((bits >> i) & 1) === 1;

  for (let i = 0; i < 8; i++) modules[size - 1 - i][8] = ((bits >> i) & 1) === 1;
  for (let i = 8; i < 15; i++) modules[8][size - 15 + i] = ((bits >> i) & 1) === 1;
  modules[size - 8][8] = true;
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // N1: 5+ consecutive same-color modules in row or column
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // N3: 1:1:3:1:1 finder-like patterns
  const matchN3 = (seq: boolean[]): number => {
    let hits = 0;
    for (let i = 0; i <= seq.length - 11; i++) {
      const p1 =
        seq[i] &&
        !seq[i + 1] &&
        seq[i + 2] &&
        seq[i + 3] &&
        seq[i + 4] &&
        !seq[i + 5] &&
        seq[i + 6] &&
        !seq[i + 7] &&
        !seq[i + 8] &&
        !seq[i + 9] &&
        !seq[i + 10];
      const p2 =
        !seq[i] &&
        !seq[i + 1] &&
        !seq[i + 2] &&
        !seq[i + 3] &&
        seq[i + 4] &&
        !seq[i + 5] &&
        seq[i + 6] &&
        seq[i + 7] &&
        seq[i + 8] &&
        !seq[i + 9] &&
        seq[i + 10];
      if (p1 || p2) hits += 40;
    }
    return hits;
  };
  for (let r = 0; r < size; r++) penalty += matchN3(modules[r]);
  for (let c = 0; c < size; c++) {
    const col = modules.map((row) => row[c]);
    penalty += matchN3(col);
  }

  // N4: dark module ratio deviation from 50%
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) dark++;
    }
  }
  const total = size * size;
  const pct = (dark * 100) / total;
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export function generateQrMatrix(
  text: string,
  ecLevel: QrEcLevel = 'M'
): QrMatrixResult {
  const utf8 = new TextEncoder().encode(text);

  // Pick smallest version 1..14 that fits byte payload
  let chosenVersion = -1;
  for (let v = 1; v <= 14; v++) {
    const [, , g1B, g1D, g2B, g2D] = EC_SPECS[ecLevel][v];
    const capacityBytes = g1B * g1D + g2B * g2D;
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    const maxBytes = Math.floor((capacityBytes * 8 - headerBits) / 8);
    if (utf8.length <= maxBytes) {
      chosenVersion = v;
      break;
    }
  }
  if (chosenVersion === -1) {
    throw new Error('QR payload exceeds supported URL length (max ~500 bytes).');
  }

  const codewords = buildCodewords(utf8, chosenVersion, ecLevel);
  const { modules: base, isFunction } = setupFunctionModules(chosenVersion);
  drawCodewords(base, isFunction, codewords);

  const size = base.length;
  let bestPattern = 0;
  let bestPenalty = Infinity;
  let bestModules = base;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (isFunction[r][c] ? val : maskCondition(mask, r, c) ? !val : val))
    );
    writeFormatInfo(candidate, ecLevel, mask);
    const pen = evaluatePenalty(candidate);
    if (pen < bestPenalty) {
      bestPenalty = pen;
      bestPattern = mask;
      bestModules = candidate;
    }
  }
  void bestPattern;

  return {
    version: chosenVersion,
    size,
    ecLevel,
    modules: bestModules,
  };
}

export function renderQrSvg(
  text: string,
  options?: {
    sizePx?: number;
    ecLevel?: QrEcLevel;
    darkColor?: string;
    lightColor?: string;
    quietZone?: number;
  }
): string {
  const { size, modules } = generateQrMatrix(text, options?.ecLevel || 'M');
  const qz = options?.quietZone ?? 4;
  const total = size + qz * 2;
  const px = options?.sizePx ?? 280;
  const dark = options?.darkColor ?? '#111827';
  const light = options?.lightColor ?? '#FFFFFF';

  const paths: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        paths.push(`M${c + qz},${r + qz}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="SCAVENGER Regenerative QR Code"><rect width="${total}" height="${total}" fill="${light}"/><path d="${paths.join('')}" fill="${dark}"/></svg>`;
}

export function downloadQrSvg(text: string, filename = 'scavenger-qr.svg', ecLevel: QrEcLevel = 'M'): void {
  const svg = renderQrSvg(text, { sizePx: 512, ecLevel });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadQrPng(
  text: string,
  filename = 'scavenger-qr.png',
  ecLevel: QrEcLevel = 'M'
): void {
  const { size, modules } = generateQrMatrix(text, ecLevel);
  const qz = 4;
  const total = size + qz * 2;
  const scale = Math.max(8, Math.floor(640 / total));
  const px = total * scale;

  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#111827';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        ctx.fillRect((c + qz) * scale, (r + qz) * scale, scale, scale);
      }
    }
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

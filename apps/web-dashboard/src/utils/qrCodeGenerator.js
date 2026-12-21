/**
 * Pure ISO/IEC 18004 QR Code Generator (Byte Mode, Error Correction Level M, Versions 1–10).
 * Zero external dependencies and zero external network calls.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = value;
    GF_LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const result = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ result[0];
    for (let j = 0; j < ecCount - 1; j += 1) {
      result[j] = result[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    result[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return result;
}

const VERSION_M_SPECS = [
  null,
  [1, 16, 10, [[1, 16]], []],
  [2, 28, 16, [[1, 28]], [6, 18]],
  [3, 44, 26, [[1, 44]], [6, 22]],
  [4, 64, 18, [[2, 32]], [6, 26]],
  [5, 86, 24, [[2, 43]], [6, 30]],
  [6, 108, 16, [[4, 27]], [6, 34]],
  [7, 124, 18, [[4, 31]], [6, 22, 38]],
  [8, 154, 22, [[2, 38], [2, 39]], [6, 24, 42]],
  [9, 182, 22, [[3, 36], [2, 37]], [6, 26, 46]],
  [10, 216, 26, [[4, 43], [1, 44]], [6, 28, 50]],
];

const VERSION_INFO_BITS = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

const FORMAT_BITS_M = [
  0x5412,
  0x5125,
  0x5e7c,
  0x5b4b,
  0x45f9,
  0x40ce,
  0x4f97,
  0x4aa0,
];

function selectVersion(byteLength) {
  for (let v = 1; v < VERSION_M_SPECS.length; v += 1) {
    const [, totalData] = VERSION_M_SPECS[v];
    const countBits = v < 10 ? 8 : 16;
    const capacityBytes = Math.floor((totalData * 8 - 4 - countBits) / 8);
    if (byteLength <= capacityBytes) return v;
  }
  throw new Error('QR payload exceeds supported length (max 213 bytes).');
}

function buildCodewords(bytes, version) {
  const [, totalData, ecPerBlock, groups] = VERSION_M_SPECS[version];
  const bits = [];
  const pushBits = (val, length) => {
    for (let i = length - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i], 8);
  }

  const maxBits = totalData * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i + j];
    dataBytes.push(b);
  }

  let padToggle = true;
  while (dataBytes.length < totalData) {
    dataBytes.push(padToggle ? 0xec : 0x11);
    padToggle = !padToggle;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, blockLen] of groups) {
    for (let i = 0; i < count; i += 1) {
      const slice = dataBytes.slice(offset, offset + blockLen);
      offset += blockLen;
      dataBlocks.push(slice);
      ecBlocks.push(Array.from(rsRemainder(slice, ecPerBlock)));
    }
  }

  const interleaved = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) interleaved.push(block[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const block of ecBlocks) {
      interleaved.push(block[i]);
    }
  }

  return interleaved;
}

function placeFinder(matrix, reserved, row, col) {
  const size = matrix.length;
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      const isBorder = r === -1 || r === 7 || c === -1 || c === 7;
      const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
      const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      matrix[rr][cc] = !isBorder && (isOuter || isInner) ? 1 : 0;
      reserved[rr][cc] = true;
    }
  }
}

function placeAlignment(matrix, reserved, centerRow, centerCol) {
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      const rr = centerRow + r;
      const cc = centerCol + c;
      const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
      matrix[rr][cc] = dark ? 1 : 0;
      reserved[rr][cc] = true;
    }
  }
}

function placeFormatBits(matrix, maskIndex) {
  const size = matrix.length;
  const bits = FORMAT_BITS_M[maskIndex];
  const getBit = (i) => (bits >>> i) & 1;

  for (let i = 0; i <= 5; i += 1) matrix[8][i] = getBit(14 - i);
  matrix[8][7] = getBit(8);
  matrix[8][8] = getBit(7);
  matrix[7][8] = getBit(6);
  for (let i = 9; i < 15; i += 1) matrix[14 - i][8] = getBit(14 - i);

  for (let i = 0; i < 7; i += 1) matrix[size - 1 - i][8] = getBit(14 - i);
  for (let i = 0; i < 8; i += 1) matrix[8][size - 8 + i] = getBit(7 - i);
}

function placeVersionBits(matrix, version) {
  const bits = VERSION_INFO_BITS[version];
  if (bits == null) return;
  const size = matrix.length;
  for (let i = 0; i < 18; i += 1) {
    const bit = (bits >>> i) & 1;
    const a = Math.floor(i / 3);
    const b = size - 11 + (i % 3);
    matrix[a][b] = bit;
    matrix[b][a] = bit;
  }
}

function maskCondition(maskIndex, r, c) {
  switch (maskIndex) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function penaltyScore(matrix) {
  const size = matrix.length;
  let score = 0;


  for (let r = 0; r < size; r += 1) {
    let runColor = matrix[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (matrix[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = matrix[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = matrix[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (matrix[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = matrix[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }


  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = matrix[r][c];
      if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r][c]) darkCount += 1;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return score;
}

export function generateQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  const version = selectVersion(bytes.length);
  const size = 17 + version * 4;
  const codewords = buildCodewords(bytes, version);

  const base = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  placeFinder(base, reserved, 0, 0);
  placeFinder(base, reserved, 0, size - 7);
  placeFinder(base, reserved, size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    base[6][i] = i % 2 === 0 ? 1 : 0;
    reserved[6][i] = true;
    base[i][6] = i % 2 === 0 ? 1 : 0;
    reserved[i][6] = true;
  }

  const positions = VERSION_M_SPECS[version][4];
  for (const r of positions) {
    for (const c of positions) {
      if (reserved[r][c]) continue;
      placeAlignment(base, reserved, r, c);
    }
  }

  base[4 * version + 9][8] = 1;
  reserved[4 * version + 9][8] = true;

  for (let i = 0; i < 9; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  if (version >= 7) {
    for (let a = 0; a < 6; a += 1) {
      for (let b = size - 11; b < size - 8; b += 1) {
        reserved[a][b] = true;
        reserved[b][a] = true;
      }
    }
  }

  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let colOffset = 0; colOffset < 2; colOffset += 1) {
        const c = right - colOffset;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIndex < totalBits) {
          bit = (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          bitIndex += 1;
        }
        base[r][c] = bit;
      }
    }
    upward = !upward;
  }

  let bestMatrix = null;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (reserved[r][c] ? val : val ^ (maskCondition(mask, r, c) ? 1 : 0)))
    );
    placeFormatBits(candidate, mask);
    if (version >= 7) placeVersionBits(candidate, version);
    const score = penaltyScore(candidate);
    if (score < bestPenalty) {
      bestPenalty = score;
      bestMatrix = candidate;
    }
  }

  return bestMatrix;
}

export function generateQrSvg(
  text,
  { margin = 4, darkColor = '#12464b', lightColor = '#ffffff' } = {}
) {
  const matrix = generateQrMatrix(text);
  const size = matrix.length;
  const viewSize = size + margin * 2;
  const parts = [];

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r][c]) {
        parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"><rect width="${viewSize}" height="${viewSize}" fill="${lightColor}"/><path d="${parts.join('')}" fill="${darkColor}"/></svg>`;
}

export function generateQrPngDataUrl(
  text,
  { sizePx = 1024, margin = 4, darkColor = '#12464b', lightColor = '#ffffff' } = {}
) {
  if (typeof document === 'undefined') return '';
  const matrix = generateQrMatrix(text);
  const modules = matrix.length;
  const totalModules = modules + margin * 2;
  const scale = Math.max(1, Math.floor(sizePx / totalModules));
  const canvasSize = totalModules * scale;

  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, canvasSize, canvasSize);
  ctx.fillStyle = darkColor;

  for (let r = 0; r < modules; r += 1) {
    for (let c = 0; c < modules; c += 1) {
      if (matrix[r][c]) {
        ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
      }
    }
  }

  return canvas.toDataURL('image/png');
}

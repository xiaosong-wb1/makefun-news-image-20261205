// tools/verify.mjs — a from-scratch structural audit of entry.png.
//
// The gate wants a whole PNG: every chunk checksummed, and image data whose
// inflated size is exactly what IHDR promises. This script re-derives both
// from the raw bytes, with no third-party code, and exits non-zero on the
// first thing it cannot prove.
//
// Usage: node tools/verify.mjs [path-to-png]   (defaults to ../entry.png)

import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576;
const MAX_EDGE = 1024;

// --- CRC-32, table built once -------------------------------------------
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function die(message) {
  console.error(`invalid: ${message}`);
  process.exit(1);
}

const arg = process.argv[2];
const file = arg
  ? resolve(arg)
  : join(dirname(fileURLToPath(import.meta.url)), "..", "entry.png");

const png = readFileSync(file);
if (png.length > MAX_BYTES) die(`file is ${png.length} bytes > ${MAX_BYTES}`);

// --- signature -----------------------------------------------------------
const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
for (let i = 0; i < 8; i++) if (png[i] !== sig[i]) die(`byte ${i} of the signature is wrong`);

// --- walk chunks ----------------------------------------------------------
let off = 8;
let sawIHDR = false;
let sawIEND = false;
const chunks = [];
const idat = [];

while (off < png.length) {
  if (off + 8 > png.length) die(`truncated chunk header at offset ${off}`);
  const len = png.readUInt32BE(off);
  const type = png.toString("ascii", off + 4, off + 8);
  const dataStart = off + 8;
  const dataEnd = dataStart + len;
  if (dataEnd + 4 > png.length) die(`chunk ${type} runs past end of file`);
  const stored = png.readUInt32BE(dataEnd);
  const computed = crc32(png.subarray(off + 4, dataEnd));
  if (stored !== computed) {
    die(`chunk ${type} CRC mismatch: stored ${stored.toString(16)} vs computed ${computed.toString(16)}`);
  }
  chunks.push(type);

  if (!sawIHDR && type !== "IHDR") die(`first chunk is ${type}, must be IHDR`);
  if (type === "IHDR") {
    if (sawIHDR) die("duplicate IHDR");
    if (len !== 13) die(`IHDR data is ${len} bytes, expected 13`);
    sawIHDR = true;
  }
  if (type === "IDAT") idat.push(png.subarray(dataStart, dataEnd));
  if (type === "IEND") {
    if (len !== 0) die("IEND carries data");
    sawIEND = true;
    off = dataEnd + 4;
    break;
  }
  off = dataEnd + 4;
}

if (!sawIHDR) die("no IHDR");
if (!sawIEND) die("no IEND");
if (off !== png.length) die(`${png.length - off} trailing bytes after IEND`);

// --- decode IHDR ----------------------------------------------------------
const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
const bitDepth = png[24];
const colorType = png[25];
if (width === 0 || height === 0) die("zero dimension");
if (width > MAX_EDGE || height > MAX_EDGE) die(`${width}x${height} exceeds ${MAX_EDGE}x${MAX_EDGE}`);

const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
if (channels === undefined) die(`unknown color type ${colorType}`);

// --- inflate IDAT and compare against the IHDR arithmetic ------------------
if (idat.length === 0) die("no IDAT chunks");
const raw = inflateSync(Buffer.concat(idat));
const bitsPerPixel = channels * bitDepth;
const stride = Math.ceil((width * bitsPerPixel) / 8);
const expectedRaw = height * (1 + stride);
if (raw.length !== expectedRaw) {
  die(`inflated pixel stream is ${raw.length} bytes, IHDR arithmetic says ${expectedRaw}`);
}

console.log(
  `valid: 1  ${width}x${height} depth=${bitDepth} color=${colorType} chunks=${chunks.length} ` +
  `raw=${raw.length}/${expectedRaw} bytes=${png.length}`
);

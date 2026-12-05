// main.ts — entry program for news-image-20261205.
//
// The graded sandbox gives this program a read-only copy of the repository
// and a writable /output. All it has to do is hand the finished newspaper
// page over unchanged, but it double-checks every hard limit the gate will
// enforce first, so a bad image fails loudly here instead of there.
//
// Standard library only, no clock, no randomness, no network: two runs of
// this file must produce byte-identical output, and because the output is a
// plain copy of a file in the repository, that holds by construction.

import { copyFileSync, readFileSync, statSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The repo root is wherever main.ts itself lives; resolving from
// import.meta.url keeps this correct regardless of the process cwd.
const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");

// Limits the gate enforces, restated locally.
const MAX_BYTES = 1_048_576; // 1 MiB
const MAX_EDGE = 1024; // px per side

// PNG layout constants: signature is 8 bytes, then chunks of
// [4-byte length][4-byte type][data][4-byte CRC]. IHDR must be first.
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IHDR_DATA_BYTES = 13;

function checkPng(bytes) {
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error("not a PNG: signature bytes do not match");
  }
  if (bytes.readUInt32BE(8) !== IHDR_DATA_BYTES || bytes.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error("malformed PNG: first chunk is not a 13-byte IHDR");
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width === 0 || height === 0) {
    throw new Error(`degenerate dimensions ${width}x${height}`);
  }
  if (width > MAX_EDGE || height > MAX_EDGE) {
    throw new Error(`${width}x${height} exceeds the ${MAX_EDGE}x${MAX_EDGE} limit`);
  }
  return { width, height };
}

const stat = statSync(source);
if (stat.size > MAX_BYTES) {
  throw new Error(`entry.png is ${stat.size} bytes, over the ${MAX_BYTES}-byte cap`);
}
const image = readFileSync(source);
if (image.length !== stat.size) {
  throw new Error("file changed between stat and read");
}
const { width, height } = checkPng(image);

// Destination: the harness sets MAKEFUN_OUTPUT_DIR; out/ is the local default.
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "entry.png");
copyFileSync(source, target);

console.log(`entry.png ${width}x${height}, ${stat.size} bytes -> ${target}`);

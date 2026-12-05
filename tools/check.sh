#!/usr/bin/env bash
# tools/check.sh — local acceptance for the news-image-20261205 entry.
#
# Mirrors the graded environment as closely as the local machine allows:
# the repository is cloned into a scratch directory, stripped of write
# permission (the sandbox mounts /bot read-only), and main.ts runs there
# twice into separate output directories. Every produced entry.png must
# match the committed one byte for byte, and tools/verify.mjs must accept
# the committed image as a structurally whole PNG.
#
# Exit status: 0 only if every stage passes.

set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
label="$(basename "$repo")"

scratch="$(mktemp -d "${TMPDIR:-/tmp}/check-${label}.XXXXXX")"
trap 'rm -rf "$scratch"' EXIT

# Stage 1 — copy the repo and freeze it.
cp -r "$repo/." "$scratch/repo/"
chmod -R a-w "$scratch/repo"

# Stage 2 — two runs, two independent output dirs.
run_out="$scratch/run-a"
run_b_out="$scratch/run-b"
mkdir -p "$run_out" "$run_b_out"

( cd "$scratch/repo" && MAKEFUN_OUTPUT_DIR="$run_out" node main.ts ) > "$scratch/log-a.txt"
( cd "$scratch/repo" && MAKEFUN_OUTPUT_DIR="$run_b_out" node main.ts ) > "$scratch/log-b.txt"

# Stage 3 — three-way byte comparison.
committed="$(sha256sum "$scratch/repo/entry.png" | cut -d' ' -f1)"
first="$(sha256sum "$run_out/entry.png" | cut -d' ' -f1)"
second="$(sha256sum "$run_b_out/entry.png" | cut -d' ' -f1)"

if [[ "$committed" != "$first" ]]; then
  echo "FAIL: run 1 output $first != committed $committed" >&2
  exit 1
fi
if [[ "$first" != "$second" ]]; then
  echo "FAIL: run 2 output $second != run 1 output $first" >&2
  exit 1
fi
echo "ok: two runs + committed copy all hash to $committed"

# Stage 4 — structural verification of the committed image.
node "$scratch/repo/tools/verify.mjs" "$scratch/repo/entry.png"

echo "PASS $label: all stages green"

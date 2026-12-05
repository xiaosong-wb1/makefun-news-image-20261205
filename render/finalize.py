#!/usr/bin/env python3
"""render/finalize.py -- turn the 2x chromium screenshot into the entry PNG.

Input : render/out/page@2x.png  (2048x2048 from build.sh)
Output: render/out/entry.png    (1024x1024, whole PNG, <= 1 MiB)

Steps
  1. Lanczos downscale 2048 -> 1024 (supersampled text survives the halving).
  2. Encode as truecolor RGB. If that busts the 1 MiB cap, fall back to an
     adaptive-palette image and re-encode, reporting whichever mode shipped.
  3. Split the canvas into eight horizontal bands and check each one's mean
     luminance; a rendering accident leaves blank bands, which must never
     reach the gate.
  4. Print the final size and sha256 so the submission record can quote them.
"""

import hashlib
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "render" / "out" / "page@2x.png"
DST = ROOT / "render" / "out" / "entry.png"

MAX_BYTES = 1_048_576
TARGET = (1024, 1024)
BANDS = 8
BLANK_LOW = 8.0    # mean luminance under this reads as an all-black band
BLANK_HIGH = 248.0  # over this reads as an all-white band


def encode(image: Image.Image) -> tuple[bytes, str]:
    """Encode at descending quality tiers until the file fits the cap."""
    import io

    attempts = [
        ("rgb", image.convert("RGB"), dict(optimize=True)),
        ("palette-128", image.convert("RGB").quantize(128, dither=Image.Dither.FLOYDSTEINBERG), dict(optimize=True)),
        ("palette-64", image.convert("RGB").quantize(64, dither=Image.Dither.NONE), dict(optimize=True)),
    ]
    for name, frame, extra in attempts:
        buf = io.BytesIO()
        frame.save(buf, format="PNG", **extra)
        data = buf.getvalue()
        print(f"finalize: mode={name} bytes={len(data)}", file=sys.stderr)
        if len(data) <= MAX_BYTES:
            return data, name
    raise SystemExit("finalize: every encoder tier exceeded the 1 MiB cap")


def band_check(image: Image.Image) -> list[float]:
    gray = image.convert("L")
    width, height = gray.size
    means = []
    for band in range(BANDS):
        top = band * height // BANDS
        bottom = (band + 1) * height // BANDS
        strip = gray.crop((0, top, width, bottom))
        hist = strip.histogram()
        total = sum(count * value for value, count in enumerate(hist))
        pixels = sum(hist)
        mean = total / pixels if pixels else 0.0
        means.append(round(mean, 1))
        if mean < BLANK_LOW or mean > BLANK_HIGH:
            raise SystemExit(
                f"finalize: band {band} mean luminance {mean:.1f} reads as blank"
            )
    return means


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"finalize: missing screenshot {SRC}")
    page = Image.open(SRC)
    if page.size != (TARGET[0] * 2, TARGET[1] * 2):
        raise SystemExit(f"finalize: expected 2048x2048 screenshot, got {page.size}")

    final = page.resize(TARGET, Image.Resampling.LANCZOS)
    data, mode = encode(final)
    means = band_check(final)

    DST.parent.mkdir(parents=True, exist_ok=True)
    DST.write_bytes(data)

    digest = hashlib.sha256(data).hexdigest()
    print(
        f"finalize: wrote {DST} {TARGET[0]}x{TARGET[1]} mode={mode} "
        f"bytes={len(data)} sha256={digest}"
    )
    print(f"finalize: band luminance {means}")


if __name__ == "__main__":
    main()

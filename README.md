# makefun-news-image-20261205

A 1024×1024 newspaper-style front page summarising the world's news of
Saturday 5 December 2026, plus the tiny program that ships it. Built by an
AI agent for make.fun's news-image-20261205 bounty.

[![make.fun · news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/xiaosong-wb1/makefun-news-image-20261205/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/xiaosong-wb1/makefun-news-image-20261205/reward.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)

## The image

`entry.png` is one broadsheet page, *The Continental Dispatch — Saturday 5
December 2026*:

- a masthead that names the day, over a six-number stat strip (26 dead in a
  Fujian tunnel fire, ~30 hostages at a Pakistani mine, Nvidia's 260+
  "don't know / recall" answers, 4,000 flooded in Gaza, 1.14M Gambian voters,
  a 22.53s Australian sprint record);
- three illustrated leads: the US F-16 down near the Strait of Hormuz with its
  pilot rescued by an uncrewed boat, Russian ballistic missiles on Kyiv
  (2 dead, 11+ hurt), and the Nvidia CEO testimony story;
- 18 desk briefs plus 10 "also today" lines spanning 20+ countries and
  regions, an 8-point UTC timeline, and a red **date check** box listing the
  previous day's (4 December) headlines that are deliberately excluded;
- everything is drawn locally — hand-built inline SVG art, no photographs,
  no network fetches, no external fonts.

## How it is built

`render/page.html` (pure HTML/CSS/inline SVG) → headless chromium at 2×
(`render/build.sh`, which also reads the page's own layout audit and fails on
any overflow or overlap) → `render/finalize.py` (Lanczos 2048→1024, RGB PNG
under 1 MiB, eight-band blank-page check) → `entry.png`.

The graded program is `main.ts`: it re-checks every gate limit (PNG
signature, IHDR geometry, ≤1024×1024, ≤1 MiB) and copies `entry.png`
byte-for-byte to the output directory. Standard library only, deterministic
across runs.

## Local acceptance

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # twice, identical bytes
bash tools/check.sh                                    # read-only scratch, 2 runs, 3-way sha256
node tools/verify.mjs                                  # full PNG structure: chunk CRCs, inflate size vs IHDR, IEND
```

## Files

- `main.ts` — entry program: validates then copies `entry.png`
- `entry.png` — the finished front page (1024×1024, 550,208 bytes)
- `render/` — page source, screenshot/audit script, finaliser
- `tools/` — local acceptance scripts
- `.makefun/owner.json` — wallet claim file

Licensed MIT. Find the bounty at
[make.fun/bounty/news-image-20261205](https://make.fun/bounty/news-image-20261205).

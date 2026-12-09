# MUI X Data Grid vs AG Grid vs TanStack Table vs Infinite Table — benchmark report

- Run: `ci` · 2026-12-08T02:19:35.423Z
- MUI X Data Grid 9.19.0 · AG Grid 36.3.0 · TanStack Table 9.3.1 · Infinite Table 12.0.0
- 1,000,000 rows (data checksum `1000000:19e5eebe`) × 20 columns, identical data for every grid
- Chrome 136.0.7103.25 · headless · CPU throttling 1× · viewport 1400×1000
- 5 measured runs per grid per scenario (+1 warmup, discarded), interleaved, fresh browser context per run
- Linux 7.0.0-1020-azure x64 · AMD EPYC 9V45 96-Core Processor × 4
- Served from http://localhost:5560/
- Grid body: 757-758 px high, with the same number of rows in view in every grid (to get there, the setup made the boxes taller: MUI X +14 px, Infinite +22 px)

The "Infinite vs ..." columns compare Infinite Table with one other grid: the ratio of the medians (Infinite / other, so < 1 means Infinite has the lower value), its 95% bootstrap confidence interval, and the grid that does better. A grid is only named when the interval excludes 1; "≈" means no significant difference. When the other grid has zeros among its values (e.g. 0% blank samples) a ratio means nothing, so the difference of the medians (Infinite − other) and its interval are shown instead, and a grid is only named when that interval excludes 0.

# 1,000,000 rows

Scroll range - browsers cap element sizes (Chrome ~16.7M-33.5M px, depending on the version), so a grid has to map the scrollbar onto the rows when the content is taller than that. One that doesn't can't reach its last rows: its scrolling results are for the rows it can reach, and the same wheel gesture goes over fewer rows in it.

| | MUI X | AG Grid | TanStack | Infinite |
|---|---:|---:|---:|---:|
| Last row reachable with the scrollbar | **no** - stops at row 838,860 | yes (1,000,000) | **no** - stops at row 838,860 | yes (1,000,000) |
| Native scroll range | 33,553,620 px | 31,999,242 px | 33,553,632 px | 31,999,242 px |
| Content px per scrollbar px | 1.000 | 1.250 | 1.000 | 1.250 |

## mount - 1,000,000 rows

Mount the grid with all the rows (data already in memory). "Visible" = from setState to the end of the first frame committed with the whole viewport (first/last visible row and column) showing the right content. "Settled" = until the first frame committed after the grid's last DOM mutation. Memory is the JS heap retained by the grid after GC (heap after mount - heap before mount).

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Time to first rows painted (lower is better) | 528 ms (±31.5) | 619 ms (±17.4) | 487 ms (±34.9) | 360 ms (±26.1) | 0.68 × (0.60–0.75) **Infinite** | 0.58 × (0.52–0.64) **Infinite** | 0.74 × (0.64–0.82) **Infinite** |
| Time until settled (lower is better) | 528 ms (±31.5) | 721 ms (±17.5) | 487 ms (±34.9) | 360 ms (±19.6) | 0.68 × (0.61–0.75) **Infinite** | 0.50 × (0.48–0.55) **Infinite** | 0.74 × (0.64–0.82) **Infinite** |
| Main thread: scripting (lower is better) | 517 ms (±31.1) | 598 ms (±17.7) | 480 ms (±34.5) | 338 ms (±21.3) | 0.65 × (0.59–0.73) **Infinite** | 0.57 × (0.53–0.63) **Infinite** | 0.71 × (0.61–0.78) **Infinite** |
| Main thread: layout (lower is better) | 3.97 ms (±0.17) | 5.62 ms (±0.37) | 3.50 ms (±0.15) | 4.09 ms (±0.17) | 1.03 × (0.96–1.12) ≈ | 0.73 × (0.63–0.79) **Infinite** | 1.17 × (1.07–1.26) **TanStack** |
| Main thread: style recalc (lower is better) | 4.15 ms (±0.11) | 9.23 ms (±1.01) | 1.40 ms (±0.11) | 8.12 ms (±0.24) | 1.96 × (1.87–2.08) **MUI X** | 0.88 × (0.71–0.93) **Infinite** | 5.80 × (4.99–6.24) **TanStack** |
| Main thread: all tasks (lower is better) | 531 ms (±32.2) | 625 ms (±17.9) | 505 ms (±36.0) | 363 ms (±17.5) | 0.68 × (0.61–0.76) **Infinite** | 0.58 × (0.55–0.64) **Infinite** | 0.72 × (0.62–0.80) **Infinite** |
| JS heap retained by grid (lower is better) | 145 MB (±0.00) | 213 MB (±0.00) | 287 MB (±0.00) | 90.7 MB (±0.43) | 0.62 × (0.62–0.62) **Infinite** | 0.42 × (0.42–0.42) **Infinite** | 0.32 × (0.31–0.32) **Infinite** |
| DOM elements in grid (lower is better) | 530 (±0.00) | 637 (±0.00) | 352 (±0.00) | 609 (±0.00) | 1.15 × (1.15–1.15) **MUI X** | 0.96 × (0.96–0.96) **Infinite** | 1.73 × (1.73–1.73) **TanStack** |

## sort-string - 1,000,000 rows

Click the "code" column header (string column, unique-ish values) - first click sorts ascending (cold), second click descending. Measured from pointerdown to the end of the first frame committed with all visible rows sorted (and each row consistent: its cells belong to the same data row).

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Ascending: click to sorted rows painted (lower is better) | 3031 ms (±175) | 2801 ms (±119) | 3481 ms (±298) | 1221 ms (±41.8) | 0.40 × (0.36–0.43) **Infinite** | 0.44 × (0.42–0.48) **Infinite** | 0.35 × (0.30–0.38) **Infinite** |
| Ascending: click to settled (lower is better) | 3031 ms (±175) | 2801 ms (±119) | 3481 ms (±298) | 1234 ms (±39.9) | 0.41 × (0.36–0.44) **Infinite** | 0.44 × (0.43–0.48) **Infinite** | 0.35 × (0.30–0.38) **Infinite** |
| Descending: click to sorted rows painted (lower is better) | 3104 ms (±199) | 2651 ms (±118) | 3662 ms (±271) | 1341 ms (±83.1) | 0.43 × (0.38–0.48) **Infinite** | 0.51 × (0.47–0.57) **Infinite** | 0.37 × (0.33–0.41) **Infinite** |
| Descending: click to settled (lower is better) | 3104 ms (±199) | 2651 ms (±118) | 3662 ms (±271) | 1341 ms (±83.1) | 0.43 × (0.38–0.48) **Infinite** | 0.51 × (0.47–0.57) **Infinite** | 0.37 × (0.33–0.41) **Infinite** |
| Ascending: main thread scripting (lower is better) | 3021 ms (±176) | 2787 ms (±120) | 3474 ms (±298) | 1210 ms (±41.7) | 0.40 × (0.36–0.43) **Infinite** | 0.43 × (0.42–0.48) **Infinite** | 0.35 × (0.29–0.37) **Infinite** |
| Descending: main thread scripting (lower is better) | 3097 ms (±199) | 2638 ms (±118) | 3655 ms (±271) | 1324 ms (±83.0) | 0.43 × (0.38–0.48) **Infinite** | 0.50 × (0.47–0.56) **Infinite** | 0.36 × (0.33–0.41) **Infinite** |

## sort-number - 1,000,000 rows

Click the "salary" column header (number column, unique-ish values) - first click sorts ascending (cold), second click descending. Measured from pointerdown to the end of the first frame committed with all visible rows sorted (and each row consistent: its cells belong to the same data row).

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Ascending: click to sorted rows painted (lower is better) | 1937 ms (±188) | 2639 ms (±216) | 3708 ms (±382) | 502 ms (±54.4) | 0.26 × (0.20–0.29) **Infinite** | 0.19 × (0.16–0.21) **Infinite** | 0.14 × (0.11–0.16) **Infinite** |
| Ascending: click to settled (lower is better) | 1937 ms (±188) | 2639 ms (±216) | 3708 ms (±382) | 515 ms (±57.4) | 0.27 × (0.21–0.30) **Infinite** | 0.20 × (0.16–0.22) **Infinite** | 0.14 × (0.11–0.17) **Infinite** |
| Descending: click to sorted rows painted (lower is better) | 2789 ms (±301) | 2649 ms (±211) | 3320 ms (±465) | 497 ms (±60.1) | 0.18 × (0.13–0.20) **Infinite** | 0.19 × (0.15–0.21) **Infinite** | 0.15 × (0.11–0.17) **Infinite** |
| Descending: click to settled (lower is better) | 2789 ms (±301) | 2649 ms (±211) | 3320 ms (±465) | 497 ms (±60.1) | 0.18 × (0.13–0.20) **Infinite** | 0.19 × (0.15–0.21) **Infinite** | 0.15 × (0.11–0.17) **Infinite** |
| Ascending: main thread scripting (lower is better) | 1928 ms (±188) | 2624 ms (±216) | 3701 ms (±382) | 490 ms (±51.9) | 0.25 × (0.20–0.28) **Infinite** | 0.19 × (0.15–0.21) **Infinite** | 0.13 × (0.11–0.16) **Infinite** |
| Descending: main thread scripting (lower is better) | 2782 ms (±301) | 2638 ms (±210) | 3313 ms (±465) | 480 ms (±60.0) | 0.17 × (0.13–0.20) **Infinite** | 0.18 × (0.14–0.20) **Infinite** | 0.14 × (0.11–0.17) **Infinite** |

## scroll-jump - 1,000,000 rows

Programmatic jumps to 10 far-away scroll positions (like dragging the scrollbar thumb). Measured from setting scrollTop to the end of the first frame committed with the first and last visible rows showing the right content, at the right position.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Jump to rows painted (median of jumps) (lower is better) | 17.4 ms (±1.31) | 26.5 ms (±0.64) | 10.00 ms (±0.25) | 27.3 ms (±1.46) | 1.57 × (1.37–1.74) **MUI X** | 1.03 × (0.99–1.13) ≈ | 2.73 × (2.63–2.99) **TanStack** |
| Jump to rows painted (worst jump) (lower is better) | 30.2 ms (±3.35) | 50.8 ms (±1.37) | 28.3 ms (±1.59) | 38.1 ms (±4.99) | 1.26 × (1.03–1.62) **MUI X** | 0.75 × (0.71–0.96) **Infinite** | 1.35 × (1.27–1.73) **TanStack** |
| Jump to settled (median of jumps) (lower is better) | 17.4 ms (±1.31) | 26.5 ms (±0.64) | 10.00 ms (±0.25) | 27.3 ms (±1.46) | 1.57 × (1.37–1.74) **MUI X** | 1.03 × (0.99–1.13) ≈ | 2.73 × (2.63–2.99) **TanStack** |
| Main thread scripting (all jumps) (lower is better) | 121 ms (±7.66) | 175 ms (±4.51) | 66.9 ms (±1.31) | 160 ms (±10.1) | 1.32 × (1.19–1.48) **MUI X** | 0.92 × (0.87–1.02) ≈ | 2.39 × (2.28–2.66) **TanStack** |

## scroll-vertical - 1,000,000 rows

Wheel-scroll down 24000px at 8000px/s (Input.synthesizeScrollGesture - real input pipeline, same gesture for every grid). Frame outcomes come from Chrome's compositor (PipelineReporter): "partial" = frame shown without the main thread's update, "dropped" = no new frame. rAF frame intervals and Long Animation Frames come from the page.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Frames fully presented (higher is better) | 50.3 % (±0.06) | 50.3 % (±0.00) | 100 % (±12.6) | 61.5 % (±4.65) | 1.22 × (1.13–1.38) **Infinite** | 1.22 × (1.13–1.38) **Infinite** | 0.62 × (0.57–0.86) **TanStack** |
| Frames presented without main-thread update (lower is better) | 49.5 % (±0.06) | 49.4 % (±0.00) | 0.00 % (±12.5) | 38.5 % (±4.65) | 0.78 × (0.62–0.88) **Infinite** | 0.78 × (0.62–0.88) **Infinite** | +38.5 (+10.6 to +43.3) **TanStack** |
| Frames dropped (lower is better) | 0.27 % (±0.00) | 0.28 % (±0.00) | 0.00 % (±0.18) | 0.00 % (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (-0.39 to 0.00) ≈ |
| Main thread frame rate (rAF) (higher is better) | 60.0 fps (±0.15) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 57.4 fps (±1.39) | 0.96 × (0.95–1.00) **MUI X** | 0.96 × (0.95–1.00) ≈ | 0.96 × (0.95–1.00) **TanStack** |
| p95 rAF frame interval (lower is better) | 16.7 ms (±0.04) | 16.8 ms (±0.04) | 16.8 ms (±0.04) | 16.8 ms (±0.05) | 1.01 × (1.00–1.01) ≈ | 1.00 × (0.99–1.01) ≈ | 1.00 × (0.99–1.01) ≈ |
| Worst rAF frame interval (lower is better) | 16.8 ms (±7.38) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 66.7 ms (±38.0) | 3.97 × (1.00–5.96) ≈ | 3.97 × (1.00–5.96) ≈ | 3.97 × (1.00–5.96) ≈ |
| rAF intervals > 25ms (lower is better) | 0.00 % (±0.24) | 0.00 % (±0.00) | 0.00 % (±0.00) | 1.69 % (±1.43) | +1.69 (0.00 to +3.98) ≈ | +1.69 (0.00 to +3.98) ≈ | +1.69 (0.00 to +3.98) ≈ |
| Long animation frames: total blocking (lower is better) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Main thread: scripting (lower is better) | 545 ms (±82.2) | 646 ms (±47.9) | 320 ms (±41.8) | 668 ms (±52.9) | 1.23 × (0.93–1.43) ≈ | 1.03 × (0.83–1.10) ≈ | 2.09 × (1.81–2.68) **TanStack** |
| Main thread: layout (lower is better) | 58.8 ms (±4.99) | 94.6 ms (±6.33) | 79.0 ms (±7.90) | 90.2 ms (±8.50) | 1.53 × (1.19–1.69) **MUI X** | 0.95 × (0.76–1.04) ≈ | 1.14 × (0.97–1.42) ≈ |
| Main thread: style recalc (lower is better) | 82.4 ms (±8.85) | 348 ms (±15.6) | 41.9 ms (±6.76) | 236 ms (±27.6) | 2.86 × (2.20–3.20) **MUI X** | 0.68 × (0.55–0.76) **Infinite** | 5.63 × (4.45–6.93) **TanStack** |
| Main thread: all tasks (lower is better) | 1270 ms (±151) | 1617 ms (±117) | 862 ms (±83.3) | 1549 ms (±165) | 1.22 × (0.88–1.35) ≈ | 0.96 × (0.72–1.01) ≈ | 1.80 × (1.46–2.22) **TanStack** |

## scroll-horizontal - 1,000,000 rows

Wheel-scroll right/left over all columns, 4 sweeps at 4000px/s (Input.synthesizeScrollGesture - real input pipeline, same gesture for every grid). Frame outcomes come from Chrome's compositor (PipelineReporter): "partial" = frame shown without the main thread's update, "dropped" = no new frame. rAF frame intervals and Long Animation Frames come from the page.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Frames fully presented (higher is better) | 80.3 % (±10.8) | 100 % (±5.11) | 100 % (±8.88) | 95.1 % (±2.65) | 1.18 × (0.95–1.20) ≈ | 0.95 × (0.90–1.06) ≈ | 0.95 × (0.90–1.19) ≈ |
| Frames presented without main-thread update (lower is better) | 19.0 % (±10.4) | 0.00 % (±4.67) | 0.00 % (±8.56) | 4.93 % (±2.11) | -14.1 (-15.5 to +5.48) ≈ | +4.93 (-4.91 to +8.92) ≈ | +4.93 (-14.2 to +8.92) ≈ |
| Frames dropped (lower is better) | 0.70 % (±0.39) | 0.00 % (±0.45) | 0.00 % (±0.32) | 0.00 % (±0.57) | -0.70 (-0.71 to +0.57) ≈ | 0.00 (-0.84 to +1.27) ≈ | 0.00 (-0.71 to +1.27) ≈ |
| Main thread frame rate (rAF) (higher is better) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ |
| p95 rAF frame interval (lower is better) | 16.7 ms (±0.00) | 16.7 ms (±0.00) | 16.7 ms (±0.04) | 16.7 ms (±0.04) | 1.00 × (1.00–1.01) ≈ | 1.00 × (1.00–1.01) ≈ | 1.00 × (0.99–1.01) ≈ |
| Worst rAF frame interval (lower is better) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ |
| rAF intervals > 25ms (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Long animation frames: total blocking (lower is better) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Main thread: scripting (lower is better) | 264 ms (±10.2) | 189 ms (±8.52) | 118 ms (±8.23) | 124 ms (±6.02) | 0.47 × (0.43–0.51) **Infinite** | 0.66 × (0.61–0.71) **Infinite** | 1.06 × (0.92–1.14) ≈ |
| Main thread: layout (lower is better) | 38.2 ms (±1.30) | 52.3 ms (±5.46) | 38.6 ms (±3.66) | 9.99 ms (±5.18) | 0.26 × (0.24–0.56) **Infinite** | 0.19 × (0.16–0.41) **Infinite** | 0.26 × (0.22–0.56) **Infinite** |
| Main thread: style recalc (lower is better) | 20.9 ms (±0.20) | 36.3 ms (±0.89) | 12.3 ms (±0.89) | 37.5 ms (±1.43) | 1.79 × (1.69–1.85) **MUI X** | 1.03 × (0.97–1.08) ≈ | 3.06 × (2.73–3.35) **TanStack** |
| Main thread: all tasks (lower is better) | 570 ms (±17.6) | 480 ms (±54.0) | 318 ms (±22.9) | 380 ms (±15.2) | 0.67 × (0.62–0.70) **Infinite** | 0.79 × (0.66–0.88) **Infinite** | 1.19 × (1.05–1.27) **TanStack** |

## correctness-vertical - 1,000,000 rows

Same kind of vertical wheel gesture, faster (20000px/s). After every painted frame, samples points across the body and checks the cell there is the one that should be there for the current scroll position: "blank" = no cell, "wrong" = a cell for another row/column (stale content, or position lagging behind the scroll). This is the main thread's view of the frame; it reads layout, so it is never combined with the timing passes.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Blank samples (lower is better) | 0.00 % (±0.00) | 1.94 % (±0.34) | 2.31 % (±1.04) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** |
| Wrong/stale samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 64.8 % (±10.6) | +64.8 (+48.6 to +74.6) **MUI X** | +64.8 (+48.6 to +74.6) **AG Grid** | +64.8 (+48.6 to +74.6) **TanStack** |
| Frames with any blank/wrong sample (lower is better) | 0.00 % (±0.00) | 9.72 % (±1.69) | 11.5 % (±5.18) | 85.7 % (±2.39) | +85.7 (+83.7 to +89.4) **MUI X** | 8.82 × (6.95–10.7) **AG Grid** | 7.43 × (4.46–13.5) **TanStack** |
| Worst frame: correct samples (higher is better) | 100 % (±0.00) | 80.0 % (±0.00) | 80.0 % (±0.00) | 0.00 % (±0.00) | 0.00 × (0.00–0.00) **MUI X** | 0.00 × (0.00–0.00) **AG Grid** | 0.00 × (0.00–0.00) **TanStack** |

## correctness-horizontal - 1,000,000 rows

Same kind of horizontal wheel gesture. After every painted frame, samples points across the body and checks the cell there is the one that should be there for the current scroll position: "blank" = no cell, "wrong" = a cell for another row/column (stale content, or position lagging behind the scroll). This is the main thread's view of the frame; it reads layout, so it is never combined with the timing passes.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Blank samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Wrong/stale samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Frames with any blank/wrong sample (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Worst frame: correct samples (higher is better) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ |

## visual-blank-vertical - 1,000,000 rows

Fast vertical wheel gesture (20000px/s) while recording what the compositor actually displays (CDP screencast). Each frame is checked for blank areas: vertical runs of the body with no text where rows should be. Unlike the correctness probe, this also catches the compositor scrolling ahead of the main thread. Screencast capture skips frames under load and adds overhead - compare the grids, not absolute numbers.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Captured frames with blank rows (lower is better) | 0.00 % (±0.00) | 18.3 % (±3.78) | 2.90 % (±2.32) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | -2.90 (-6.25 to 0.00) ≈ |
| Blank body area (avg over frames) (lower is better) | 0.00 % (±0.00) | 7.78 % (±0.91) | 0.32 % (±0.30) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | -0.32 (-0.76 to 0.00) ≈ |
| Worst frame: blank rows (lower is better) | 0.00 rows (±0.00) | 18.0 rows (±0.45) | 3.00 rows (±1.82) | 0.00 rows (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | -3.00 (-5.00 to 0.00) ≈ |
| Captured frames (higher is better) | 69.0 (±1.14) | 59.0 (±2.30) | 68.0 (±2.07) | 72.0 (±0.84) | 1.04 × (1.03–1.07) **Infinite** | 1.22 × (1.18–1.31) **Infinite** | 1.06 × (1.03–1.13) **Infinite** |

## updates-low - 1,000,000 rows

Live updates, low frequency. The grid shows the rows in the order of the data. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 370 ms (±18.5) | 96.9 ms (±5.51) | 364 ms (±13.7) | 213 ms (±20.6) | 0.58 × (0.53–0.67) **Infinite** | 2.20 × (2.07–2.64) **AG Grid** | 0.58 × (0.56–0.71) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 508 ms (±28.2) | 113 ms (±19.7) | 529 ms (±33.4) | 293 ms (±27.5) | 0.58 × (0.55–0.69) **Infinite** | 2.60 × (1.99–3.11) **AG Grid** | 0.55 × (0.49–0.67) **Infinite** |
| Update to settled (median of updates) (lower is better) | 370 ms (±18.5) | 96.9 ms (±5.51) | 364 ms (±13.7) | 213 ms (±20.6) | 0.58 × (0.53–0.67) **Infinite** | 2.20 × (2.07–2.64) **AG Grid** | 0.58 × (0.56–0.71) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 3.46 ms (±0.27) | 3.14 ms (±0.36) | 3.65 ms (±0.24) | 2.36 ms (±0.11) | 0.68 × (0.64–0.78) **Infinite** | 0.75 × (0.61–0.81) **Infinite** | 0.65 × (0.58–0.70) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 1.90 ms (±0.06) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.25 ms (±0.01) | 0.13 × (0.13–0.14) **Infinite** | +0.25 (+0.24 to +0.26) **AG Grid** | +0.25 (+0.24 to +0.26) **TanStack** |
| Main thread: all tasks (all updates) (lower is better) | 2057 ms (±50.0) | 612 ms (±39.7) | 2023 ms (±37.9) | 1152 ms (±79.6) | 0.56 × (0.54–0.63) **Infinite** | 1.88 × (1.72–2.16) **AG Grid** | 0.57 × (0.54–0.64) **Infinite** |

## updates-low-sorted - 1,000,000 rows

Live updates, low frequency. The grid shows sorted by salary, highest first - the updates change the salaries, so rows move. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 2052 ms (±108) | 3571 ms (±58.0) | 4143 ms (±133) | 420 ms (±28.6) | 0.20 × (0.18–0.23) **Infinite** | 0.12 × (0.11–0.13) **Infinite** | 0.10 × (0.09–0.11) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 2459 ms (±55.0) | 3698 ms (±112) | 4574 ms (±311) | 559 ms (±75.4) | 0.23 × (0.20–0.28) **Infinite** | 0.15 × (0.13–0.18) **Infinite** | 0.12 × (0.11–0.15) **Infinite** |
| Update to settled (median of updates) (lower is better) | 2052 ms (±108) | 3571 ms (±58.0) | 4143 ms (±133) | 420 ms (±28.6) | 0.20 × (0.18–0.23) **Infinite** | 0.12 × (0.11–0.13) **Infinite** | 0.10 × (0.09–0.11) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 4.93 ms (±0.15) | 4.16 ms (±0.16) | 6.70 ms (±0.22) | 9.09 ms (±0.57) | 1.84 × (1.77–2.08) **MUI X** | 2.18 × (2.02–2.43) **AG Grid** | 1.36 × (1.29–1.53) **TanStack** |
| Main thread: style recalc (all updates) (lower is better) | 11.7 ms (±0.42) | 12.2 ms (±0.56) | 5.58 ms (±0.16) | 0.33 ms (±0.04) | 0.03 × (0.02–0.03) **Infinite** | 0.03 × (0.02–0.03) **Infinite** | 0.06 × (0.05–0.07) **Infinite** |
| Main thread: all tasks (all updates) (lower is better) | 10623 ms (±379) | 17874 ms (±323) | 20771 ms (±784) | 2207 ms (±182) | 0.21 × (0.19–0.24) **Infinite** | 0.12 × (0.12–0.14) **Infinite** | 0.11 × (0.10–0.12) **Infinite** |

## updates-low-filtered - 1,000,000 rows

Live updates, low frequency. The grid shows filtered to a salary of at least 115,000 (about half of the rows) - the updates change the salaries, so rows go in and out of the filter. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 543 ms (±15.6) | 271 ms (±2.76) | 1435 ms (±23.3) | 220 ms (±12.7) | 0.41 × (0.38–0.44) **Infinite** | 0.81 × (0.75–0.87) **Infinite** | 0.15 × (0.14–0.17) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 659 ms (±22.7) | 286 ms (±4.63) | 1883 ms (±61.8) | 284 ms (±14.7) | 0.43 × (0.42–0.49) **Infinite** | 0.99 × (0.96–1.08) ≈ | 0.15 × (0.14–0.17) **Infinite** |
| Update to settled (median of updates) (lower is better) | 543 ms (±15.6) | 271 ms (±2.76) | 1435 ms (±23.3) | 222 ms (±11.9) | 0.41 × (0.38–0.44) **Infinite** | 0.82 × (0.76–0.87) **Infinite** | 0.15 × (0.14–0.17) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 4.37 ms (±0.06) | 4.80 ms (±0.16) | 3.74 ms (±0.16) | 4.18 ms (±0.23) | 0.96 × (0.90–1.05) ≈ | 0.87 × (0.82–0.95) **Infinite** | 1.12 × (1.04–1.22) **TanStack** |
| Main thread: style recalc (all updates) (lower is better) | 3.34 ms (±0.04) | 1.87 ms (±0.08) | 1.24 ms (±0.05) | 0.52 ms (±0.03) | 0.16 × (0.14–0.16) **Infinite** | 0.28 × (0.25–0.29) **Infinite** | 0.42 × (0.37–0.44) **Infinite** |
| Main thread: all tasks (all updates) (lower is better) | 2796 ms (±76.3) | 1440 ms (±14.5) | 7419 ms (±146) | 1181 ms (±24.2) | 0.42 × (0.40–0.44) **Infinite** | 0.82 × (0.79–0.83) **Infinite** | 0.16 × (0.15–0.16) **Infinite** |

## updates-low-grouped - 1,000,000 rows

Live updates, low frequency. The grid shows grouped by department (10 collapsed groups), with the sum of the salaries of each group - the updates change the salaries, so the sums change. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | TanStack median (sd) | Infinite median (sd) | Infinite vs TanStack |
|---|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 1679 ms (±48.8) | 835 ms (±24.2) | 0.50 × (0.47–0.52) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 2723 ms (±147) | 984 ms (±101) | 0.36 × (0.33–0.44) **Infinite** |
| Update to settled (median of updates) (lower is better) | 1679 ms (±48.8) | 835 ms (±24.2) | 0.50 × (0.47–0.52) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 2.09 ms (±0.03) | 1.33 ms (±0.06) | 0.64 × (0.58–0.66) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.00 ms (±0.00) | 0.49 ms (±0.03) | +0.49 (+0.47 to +0.52) **TanStack** |
| Main thread: all tasks (all updates) (lower is better) | 9431 ms (±588) | 4347 ms (±249) | 0.46 × (0.42–0.51) **Infinite** |

## updates-high - 1,000,000 rows

Live updates, high frequency. The grid shows the rows in the order of the data. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 590 ms (±158) | 148 ms (±36.9) | 445 ms (±260) | 474 ms (±83.3) | 0.80 × (0.62–1.31) ≈ | 3.20 × (2.37–4.69) **AG Grid** | 1.07 × (0.46–1.40) ≈ |
| Update delay, p95 (lower is better) | 452 ms (±23.6) | 79.6 ms (±7.44) | 488 ms (±16.2) | 298 ms (±27.2) | 0.66 × (0.58–0.75) **Infinite** | 3.75 × (3.07–4.28) **AG Grid** | 0.61 × (0.55–0.70) **Infinite** |
| Frames committed per second (higher is better) | 3.94 fps (±0.19) | 12.2 fps (±0.94) | 2.49 fps (±0.05) | 6.75 fps (±0.86) | 1.71 × (1.27–1.90) **Infinite** | 0.56 × (0.41–0.65) **AG Grid** | 2.72 × (2.02–2.87) **Infinite** |
| Gap between frames, p95 (lower is better) | 517 ms (±68.4) | 108 ms (±19.7) | 599 ms (±29.4) | 377 ms (±12.3) | 0.73 × (0.58–0.80) **Infinite** | 3.50 × (2.68–4.28) **AG Grid** | 0.63 × (0.57–0.65) **Infinite** |
| Longest gap between frames (lower is better) | 619 ms (±33.3) | 162 ms (±12.2) | 649 ms (±33.2) | 421 ms (±60.9) | 0.68 × (0.60–0.84) **Infinite** | 2.59 × (2.17–3.18) **AG Grid** | 0.65 × (0.59–0.81) **Infinite** |
| Long tasks: total blocking time (lower is better) | 3859 ms (±133) | 1377 ms (±200) | 3846 ms (±238) | 3588 ms (±84.2) | 0.93 × (0.90–0.99) **Infinite** | 2.61 × (2.06–2.75) **AG Grid** | 0.93 × (0.82–0.96) **Infinite** |
| Main thread: layout (lower is better) | 3.65 ms (±0.27) | 30.8 ms (±7.98) | 7.66 ms (±0.31) | 7.47 ms (±0.79) | 2.04 × (1.55–2.07) **MUI X** | 0.24 × (0.16–0.29) **Infinite** | 0.98 × (0.74–1.01) ≈ |
| Main thread: style recalc (lower is better) | 2.15 ms (±0.13) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.35 ms (±0.02) | 0.16 × (0.14–0.18) **Infinite** | +0.35 (+0.33 to +0.38) **AG Grid** | +0.35 (+0.33 to +0.38) **TanStack** |
| Main thread: all tasks (lower is better) | 4571 ms (±158) | 4093 ms (±33.5) | 4426 ms (±259) | 4455 ms (±83.4) | 0.97 × (0.94–1.03) ≈ | 1.09 × (1.07–1.12) **AG Grid** | 1.01 × (0.89–1.04) ≈ |

## updates-high-sorted - 1,000,000 rows

Live updates, high frequency. The grid shows sorted by salary, highest first - the updates change the salaries, so rows move. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 2976 ms (±683) | 5784 ms (±480) | 3700 ms (±497) | 487 ms (±46.6) | 0.16 × (0.14–0.27) **Infinite** | 0.08 × (0.07–0.10) **Infinite** | 0.13 × (0.10–0.16) **Infinite** |
| Update delay, p95 (lower is better) | 1766 ms (±176) | 3327 ms (±207) | 3934 ms (±49.1) | 406 ms (±30.5) | 0.23 × (0.19–0.26) **Infinite** | 0.12 × (0.11–0.13) **Infinite** | 0.10 × (0.09–0.11) **Infinite** |
| Frames committed per second (higher is better) | 0.82 fps (±0.09) | 0.31 fps (±0.01) | 0.26 fps (±0.06) | 4.05 fps (±0.25) | 4.94 × (4.56–6.10) **Infinite** | 13.2 × (12.2–14.3) **Infinite** | 15.4 × (10.7–17.6) **Infinite** |
| Gap between frames, p95 (lower is better) | 1976 ms (±135) | 6043 ms (±354) | 4115 ms (±196) | 497 ms (±36.9) | 0.25 × (0.22–0.27) **Infinite** | 0.08 × (0.07–0.09) **Infinite** | 0.12 × (0.11–0.13) **Infinite** |
| Longest gap between frames (lower is better) | 1989 ms (±154) | 6346 ms (±383) | 4152 ms (±189) | 538 ms (±24.9) | 0.27 × (0.23–0.28) **Infinite** | 0.08 × (0.07–0.09) **Infinite** | 0.13 × (0.12–0.13) **Infinite** |
| Long tasks: total blocking time (lower is better) | 6702 ms (±684) | 9409 ms (±478) | 7565 ms (±496) | 3859 ms (±35.7) | 0.58 × (0.55–0.69) **Infinite** | 0.41 × (0.38–0.43) **Infinite** | 0.51 × (0.45–0.53) **Infinite** |
| Main thread: layout (lower is better) | 2.67 ms (±0.08) | 2.74 ms (±1.95) | 3.35 ms (±0.88) | 17.2 ms (±0.74) | 6.44 × (5.84–6.70) **MUI X** | 6.26 × (2.42–6.38) **AG Grid** | 5.13 × (3.35–5.81) **TanStack** |
| Main thread: style recalc (lower is better) | 4.90 ms (±0.29) | 7.76 ms (±2.69) | 2.60 ms (±0.60) | 0.35 ms (±0.02) | 0.07 × (0.06–0.08) **Infinite** | 0.04 × (0.03–0.05) **Infinite** | 0.13 × (0.09–0.16) **Infinite** |
| Main thread: all tasks (lower is better) | 6957 ms (±683) | 10005 ms (±417) | 7682 ms (±497) | 4469 ms (±45.8) | 0.64 × (0.61–0.76) **Infinite** | 0.45 × (0.42–0.46) **Infinite** | 0.58 × (0.51–0.60) **Infinite** |

## updates-high-filtered - 1,000,000 rows

Live updates, high frequency. The grid shows filtered to a salary of at least 115,000 (about half of the rows) - the updates change the salaries, so rows go in and out of the filter. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | MUI X median (sd) | AG Grid median (sd) | TanStack median (sd) | Infinite median (sd) | Infinite vs MUI X | Infinite vs AG Grid | Infinite vs TanStack |
|---|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 1183 ms (±96.2) | 420 ms (±71.1) | 1346 ms (±68.9) | 277 ms (±146) | 0.23 × (0.15–0.46) **Infinite** | 0.66 × (0.40–1.31) ≈ | 0.21 × (0.13–0.41) **Infinite** |
| Update delay, p95 (lower is better) | 650 ms (±98.7) | 257 ms (±4.26) | 1457 ms (±29.6) | 204 ms (±15.2) | 0.31 × (0.24–0.35) **Infinite** | 0.79 × (0.73–0.88) **Infinite** | 0.14 × (0.13–0.16) **Infinite** |
| Frames committed per second (higher is better) | 2.52 fps (±0.05) | 3.75 fps (±0.10) | 0.75 fps (±0.01) | 9.06 fps (±0.19) | 3.60 × (3.45–3.64) **Infinite** | 2.42 × (2.32–2.51) **Infinite** | 12.1 × (11.6–12.4) **Infinite** |
| Gap between frames, p95 (lower is better) | 694 ms (±43.0) | 368 ms (±23.4) | 1636 ms (±20.3) | 255 ms (±6.69) | 0.37 × (0.33–0.39) **Infinite** | 0.69 × (0.64–0.75) **Infinite** | 0.16 × (0.15–0.16) **Infinite** |
| Longest gap between frames (lower is better) | 853 ms (±97.5) | 600 ms (±7.95) | 1672 ms (±26.5) | 315 ms (±19.6) | 0.37 × (0.30–0.41) **Infinite** | 0.53 × (0.48–0.57) **Infinite** | 0.19 × (0.18–0.20) **Infinite** |
| Long tasks: total blocking time (lower is better) | 4564 ms (±95.6) | 3369 ms (±61.1) | 5111 ms (±68.5) | 2992 ms (±135) | 0.66 × (0.64–0.71) **Infinite** | 0.89 × (0.86–0.97) **Infinite** | 0.59 × (0.56–0.64) **Infinite** |
| Main thread: layout (lower is better) | 6.66 ms (±0.19) | 10.8 ms (±1.10) | 3.00 ms (±0.09) | 12.7 ms (±0.63) | 1.91 × (1.76–2.03) **MUI X** | 1.18 × (0.98–1.29) ≈ | 4.25 × (3.95–4.57) **TanStack** |
| Main thread: style recalc (lower is better) | 4.48 ms (±0.10) | 3.02 ms (±0.10) | 0.96 ms (±0.05) | 1.24 ms (±0.09) | 0.28 × (0.24–0.29) **Infinite** | 0.41 × (0.35–0.42) **Infinite** | 1.30 × (1.11–1.37) **TanStack** |
| Main thread: all tasks (lower is better) | 5164 ms (±96.2) | 4378 ms (±71.3) | 5327 ms (±66.7) | 4258 ms (±146) | 0.82 × (0.81–0.88) **Infinite** | 0.97 × (0.94–1.03) ≈ | 0.80 × (0.77–0.85) **Infinite** |

## updates-high-grouped - 1,000,000 rows

Live updates, high frequency. The grid shows grouped by department (10 collapsed groups), with the sum of the salaries of each group - the updates change the salaries, so the sums change. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | TanStack median (sd) | Infinite median (sd) | Infinite vs TanStack |
|---|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 2666 ms (±132) | 1587 ms (±293) | 0.60 × (0.40–0.65) **Infinite** |
| Update delay, p95 (lower is better) | 1701 ms (±77.2) | 766 ms (±13.1) | 0.45 × (0.43–0.49) **Infinite** |
| Frames committed per second (higher is better) | 0.60 fps (±0.01) | 1.75 fps (±0.08) | 2.90 × (2.64–3.03) **Infinite** |
| Gap between frames, p95 (lower is better) | 1867 ms (±113) | 986 ms (±25.2) | 0.53 × (0.50–0.59) **Infinite** |
| Longest gap between frames (lower is better) | 1922 ms (±138) | 1052 ms (±34.0) | 0.55 × (0.52–0.63) **Infinite** |
| Long tasks: total blocking time (lower is better) | 6437 ms (±132) | 5159 ms (±270) | 0.80 × (0.73–0.83) **Infinite** |
| Main thread: layout (lower is better) | 1.63 ms (±0.06) | 1.70 ms (±0.14) | 1.04 × (0.90–1.14) ≈ |
| Main thread: style recalc (lower is better) | 0.00 ms (±0.00) | 0.29 ms (±0.02) | +0.29 (+0.28 to +0.33) **TanStack** |
| Main thread: all tasks (lower is better) | 6748 ms (±504) | 5568 ms (±296) | 0.83 × (0.69–0.86) **Infinite** |

# TanStack Table vs AG Grid vs PrimeVue DataTable vs Element Plus Table V2 vs Infinite Table — benchmark report

- Run: `ci` · 2026-12-08T02:25:29.147Z
- TanStack Table 9.3.1 · AG Grid 36.3.0 · PrimeVue DataTable 4.5.5 · Element Plus Table V2 2.14.9 · Infinite Table 12.0.0
- 1,000,000 rows (data checksum `1000000:19e5eebe`) × 20 columns, identical data for every grid
- Chrome 136.0.7103.25 · headless · CPU throttling 1× · viewport 1400×1000
- 5 measured runs per grid per scenario (+1 warmup, discarded), interleaved, fresh browser context per run
- Linux 7.0.0-1018-aws x64 · Intel(R) Xeon(R) 6975P-C × 4
- Served from http://localhost:5570/
- Grid body: 759-760 px high, with the same number of rows in view in every grid (to get there, the setup made the boxes taller: TanStack +2 px, AG Grid +3 px, Infinite +24 px)

The "Infinite vs ..." columns compare Infinite Table with one other grid: the ratio of the medians (Infinite / other, so < 1 means Infinite has the lower value), its 95% bootstrap confidence interval, and the grid that does better. A grid is only named when the interval excludes 1; "≈" means no significant difference. When the other grid has zeros among its values (e.g. 0% blank samples) a ratio means nothing, so the difference of the medians (Infinite − other) and its interval are shown instead, and a grid is only named when that interval excludes 0.

# 1,000,000 rows

Scroll range - browsers cap element sizes (Chrome ~16.7M-33.5M px, depending on the version), so a grid has to map the scrollbar onto the rows when the content is taller than that. One that doesn't can't reach its last rows: its scrolling results are for the rows it can reach, and the same wheel gesture goes over fewer rows in it.

| | TanStack | AG Grid | PrimeVue | Element Plus | Infinite |
|---|---:|---:|---:|---:|---:|
| Last row reachable with the scrollbar | **no** - stops at row 838,860 | yes (1,000,000) | **no** - stops at row 838,881 | **no** - stops at row 838,861 | yes (1,000,000) |
| Native scroll range | 33,553,630 px | 31,999,240 px | 33,553,632 px | 33,553,668 px | 31,999,240 px |
| Content px per scrollbar px | 1.000 | 1.250 | 1.000 | 1.000 | 1.250 |

## mount - 1,000,000 rows

Mount the grid with all the rows (data already in memory). "Visible" = from setState to the end of the first frame committed with the whole viewport (first/last visible row and column) showing the right content. "Settled" = until the first frame committed after the grid's last DOM mutation. Memory is the JS heap retained by the grid after GC (heap after mount - heap before mount).

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Time to first rows painted (lower is better) | 627 ms (±7.56) | 2395 ms (±32.7) | 891 ms (±27.0) | 48.0 ms (±1.90) | 530 ms (±20.3) | 0.85 × (0.80–0.89) **Infinite** | 0.22 × (0.21–0.23) **Infinite** | 0.59 × (0.56–0.63) **Infinite** | 11.1 × (10.5–11.7) **Element Plus** |
| Time until settled (lower is better) | 627 ms (±7.56) | 2499 ms (±32.8) | 891 ms (±27.0) | 48.0 ms (±1.90) | 543 ms (±19.8) | 0.87 × (0.83–0.91) **Infinite** | 0.22 × (0.21–0.23) **Infinite** | 0.61 × (0.58–0.64) **Infinite** | 11.3 × (10.8–12.0) **Element Plus** |
| Main thread: layout (lower is better) | 3.76 ms (±0.15) | 8.23 ms (±0.38) | 13.1 ms (±2.31) | 4.58 ms (±0.60) | 3.49 ms (±1.11) | 0.93 × (0.88–1.58) ≈ | 0.42 × (0.40–0.72) **Infinite** | 0.27 × (0.25–0.45) **Infinite** | 0.76 × (0.60–1.30) ≈ |
| Main thread: style recalc (lower is better) | 1.40 ms (±0.19) | 10.6 ms (±0.25) | 10.5 ms (±3.19) | 2.49 ms (±0.04) | 6.58 ms (±0.80) | 4.70 × (3.65–5.72) **TanStack** | 0.62 × (0.56–0.75) **Infinite** | 0.63 × (0.45–1.00) **Infinite** | 2.64 × (2.40–3.22) **Element Plus** |
| Main thread: all tasks (lower is better) | 629 ms (±7.59) | 2405 ms (±33.1) | 953 ms (±24.4) | 51.9 ms (±2.22) | 566 ms (±22.5) | 0.90 × (0.86–0.96) **Infinite** | 0.24 × (0.23–0.25) **Infinite** | 0.59 × (0.57–0.63) **Infinite** | 10.9 × (10.4–11.8) **Element Plus** |
| JS heap retained by grid (lower is better) | 287 MB (±0.00) | 670 MB (±0.00) | 21.6 MB (±0.03) | 2.77 MB (±0.00) | 90.8 MB (±0.00) | 0.32 × (0.32–0.32) **Infinite** | 0.14 × (0.14–0.14) **Infinite** | 4.20 × (4.20–4.21) **PrimeVue** | 32.8 × (32.8–32.8) **Element Plus** |
| DOM elements in grid (lower is better) | 352 (±0.00) | 637 (±0.00) | 1028 (±0.00) | 992 (±0.00) | 608 (±0.00) | 1.73 × (1.73–1.73) **TanStack** | 0.95 × (0.95–0.95) **Infinite** | 0.59 × (0.59–0.59) **Infinite** | 0.61 × (0.61–0.61) **Infinite** |

## sort-string - 1,000,000 rows

Click the "code" column header (string column, unique-ish values) - first click sorts ascending (cold), second click descending. Measured from pointerdown to the end of the first frame committed with all visible rows sorted (and each row consistent: its cells belong to the same data row).

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ascending: click to sorted rows painted (lower is better) | 4297 ms (±125) | 4644 ms (±203) | 10519 ms (±334) | 1010 ms (±47.9) | 1602 ms (±54.1) | 0.37 × (0.34–0.39) **Infinite** | 0.34 × (0.32–0.36) **Infinite** | 0.15 × (0.14–0.16) **Infinite** | 1.59 × (1.48–1.74) **Element Plus** |
| Ascending: click to settled (lower is better) | 4297 ms (±125) | 4644 ms (±203) | 10519 ms (±334) | 1010 ms (±47.9) | 1604 ms (±54.3) | 0.37 × (0.34–0.39) **Infinite** | 0.35 × (0.32–0.36) **Infinite** | 0.15 × (0.14–0.16) **Infinite** | 1.59 × (1.49–1.75) **Element Plus** |
| Descending: click to sorted rows painted (lower is better) | 4214 ms (±135) | 4707 ms (±316) | 10867 ms (±362) | 1078 ms (±52.5) | 1640 ms (±72.9) | 0.39 × (0.36–0.41) **Infinite** | 0.35 × (0.32–0.40) **Infinite** | 0.15 × (0.14–0.16) **Infinite** | 1.52 × (1.41–1.61) **Element Plus** |
| Descending: click to settled (lower is better) | 4214 ms (±135) | 4707 ms (±316) | 10867 ms (±362) | 1078 ms (±52.5) | 1640 ms (±72.9) | 0.39 × (0.36–0.41) **Infinite** | 0.35 × (0.32–0.40) **Infinite** | 0.15 × (0.14–0.16) **Infinite** | 1.52 × (1.41–1.61) **Element Plus** |
| Ascending: main thread, all tasks (lower is better) | 4299 ms (±125) | 4650 ms (±204) | 10532 ms (±334) | 1101 ms (±43.5) | 1634 ms (±56.3) | 0.38 × (0.35–0.40) **Infinite** | 0.35 × (0.32–0.37) **Infinite** | 0.16 × (0.14–0.16) **Infinite** | 1.48 × (1.38–1.62) **Element Plus** |
| Descending: main thread, all tasks (lower is better) | 4216 ms (±135) | 4711 ms (±316) | 10881 ms (±362) | 1165 ms (±64.2) | 1642 ms (±75.5) | 0.39 × (0.36–0.41) **Infinite** | 0.35 × (0.32–0.40) **Infinite** | 0.15 × (0.14–0.16) **Infinite** | 1.41 × (1.27–1.51) **Element Plus** |

## sort-number - 1,000,000 rows

Click the "salary" column header (number column, unique-ish values) - first click sorts ascending (cold), second click descending. Measured from pointerdown to the end of the first frame committed with all visible rows sorted (and each row consistent: its cells belong to the same data row).

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ascending: click to sorted rows painted (lower is better) | 3701 ms (±131) | 5005 ms (±237) | 9892 ms (±356) | 726 ms (±34.7) | 639 ms (±38.3) | 0.17 × (0.16–0.19) **Infinite** | 0.13 × (0.12–0.14) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.88 × (0.81–0.97) **Infinite** |
| Ascending: click to settled (lower is better) | 3701 ms (±131) | 5005 ms (±237) | 9892 ms (±356) | 726 ms (±34.7) | 642 ms (±38.4) | 0.17 × (0.16–0.19) **Infinite** | 0.13 × (0.12–0.14) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.88 × (0.82–0.97) **Infinite** |
| Descending: click to sorted rows painted (lower is better) | 3876 ms (±188) | 5207 ms (±135) | 9868 ms (±473) | 766 ms (±20.6) | 618 ms (±49.9) | 0.16 × (0.15–0.19) **Infinite** | 0.12 × (0.11–0.13) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.81 × (0.75–0.92) **Infinite** |
| Descending: click to settled (lower is better) | 3876 ms (±188) | 5207 ms (±135) | 9868 ms (±473) | 766 ms (±20.6) | 618 ms (±49.9) | 0.16 × (0.15–0.19) **Infinite** | 0.12 × (0.11–0.13) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.81 × (0.75–0.92) **Infinite** |
| Ascending: main thread, all tasks (lower is better) | 4180 ms (±139) | 5010 ms (±237) | 9917 ms (±355) | 848 ms (±64.3) | 678 ms (±36.1) | 0.16 × (0.15–0.17) **Infinite** | 0.14 × (0.12–0.15) **Infinite** | 0.07 × (0.06–0.07) **Infinite** | 0.80 × (0.73–0.89) **Infinite** |
| Descending: main thread, all tasks (lower is better) | 3878 ms (±188) | 5211 ms (±135) | 9888 ms (±471) | 862 ms (±21.0) | 616 ms (±48.1) | 0.16 × (0.15–0.19) **Infinite** | 0.12 × (0.11–0.13) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.71 × (0.67–0.81) **Infinite** |

## scroll-jump - 1,000,000 rows

Programmatic jumps to 10 far-away scroll positions (like dragging the scrollbar thumb). Measured from setting scrollTop to the end of the first frame committed with the first and last visible rows showing the right content, at the right position.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Jump to rows painted (median of jumps) (lower is better) | 13.4 ms (±0.40) | 27.6 ms (±0.25) | 266 ms (±4.20) | 34.0 ms (±0.60) | 32.4 ms (±0.71) | 2.41 × (2.29–2.47) **TanStack** | 1.18 × (1.14–1.20) **AG Grid** | 0.12 × (0.12–0.12) **Infinite** | 0.95 × (0.92–0.97) **Infinite** |
| Jump to rows painted (worst jump) (lower is better) | 31.7 ms (±4.59) | 65.2 ms (±3.78) | 406 ms (±9.58) | 57.3 ms (±1.91) | 57.3 ms (±11.3) | 1.81 × (1.37–2.42) **TanStack** | 0.88 × (0.82–1.19) ≈ | 0.14 × (0.13–0.19) **Infinite** | 1.00 × (0.93–1.38) ≈ |
| Jump to settled (median of jumps) (lower is better) | 13.4 ms (±0.40) | 27.6 ms (±0.25) | 266 ms (±4.20) | 34.0 ms (±0.60) | 32.4 ms (±0.71) | 2.41 × (2.29–2.47) **TanStack** | 1.18 × (1.14–1.20) **AG Grid** | 0.12 × (0.12–0.12) **Infinite** | 0.95 × (0.92–0.97) **Infinite** |
| Main thread, all tasks (all jumps) (lower is better) | 182 ms (±5.95) | 322 ms (±7.52) | 2944 ms (±36.0) | 463 ms (±4.12) | 467 ms (±10.5) | 2.56 × (2.42–2.66) **TanStack** | 1.45 × (1.41–1.53) **AG Grid** | 0.16 × (0.16–0.16) **Infinite** | 1.01 × (0.99–1.05) ≈ |

## scroll-vertical - 1,000,000 rows

Wheel-scroll down 24000px at 8000px/s (Input.synthesizeScrollGesture - real input pipeline, same gesture for every grid). Frame outcomes come from Chrome's compositor (PipelineReporter): "partial" = frame shown without the main thread's update, "dropped" = no new frame. rAF frame intervals and Long Animation Frames come from the page.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Frames fully presented (higher is better) | 61.5 % (±17.2) | 50.3 % (±8.40) | 13.2 % (±0.27) | 49.9 % (±0.00) | 80.6 % (±1.31) | 1.31 × (0.81–1.33) ≈ | 1.60 × (1.21–1.64) **Infinite** | 6.11 × (5.94–6.36) **Infinite** | 1.62 × (1.58–1.64) **Infinite** |
| Frames presented without main-thread update (lower is better) | 38.2 % (±17.1) | 48.0 % (±8.90) | 80.0 % (±1.39) | 49.3 % (±0.00) | 19.4 % (±1.29) | -18.8 (-20.2 to +19.4) ≈ | 0.40 × (0.38–0.63) **Infinite** | 0.24 × (0.23–0.26) **Infinite** | 0.39 × (0.37–0.43) **Infinite** |
| Frames dropped (lower is better) | 0.34 % (±0.15) | 2.00 % (±0.61) | 7.14 % (±1.59) | 0.83 % (±0.00) | 0.00 % (±0.32) | -0.34 (-0.34 to +0.25) ≈ | 0.00 × (0.00–0.30) **Infinite** | 0.00 × (0.00–0.09) **Infinite** | 0.00 × (0.00–0.71) **Infinite** |
| Main thread frame rate (rAF) (higher is better) | 60.0 fps (±0.00) | 58.1 fps (±0.43) | 5.94 fps (±0.24) | 59.4 fps (±0.00) | 54.2 fps (±0.88) | 0.90 × (0.87–0.91) **TanStack** | 0.93 × (0.90–0.94) **AG Grid** | 9.12 × (8.64–9.55) **Infinite** | 0.91 × (0.88–0.92) **Element Plus** |
| p95 rAF frame interval (lower is better) | 16.7 ms (±0.05) | 16.8 ms (±0.05) | 317 ms (±35.8) | 16.8 ms (±0.05) | 28.3 ms (±6.74) | 1.70 × (1.01–1.99) **TanStack** | 1.69 × (1.00–1.99) **AG Grid** | 0.09 × (0.05–0.11) **Infinite** | 1.69 × (1.00–1.99) **Element Plus** |
| Worst rAF frame interval (lower is better) | 16.8 ms (±0.00) | 66.8 ms (±13.9) | 333 ms (±45.7) | 33.4 ms (±0.00) | 117 ms (±0.04) | 6.95 × (6.94–6.95) **TanStack** | 1.75 × (1.40–2.33) **AG Grid** | 0.35 × (0.28–0.35) **Infinite** | 3.49 × (3.49–3.49) **Element Plus** |
| rAF intervals > 25ms (lower is better) | 0.00 % (±0.00) | 1.12 % (±0.50) | 60.0 % (±3.07) | 1.08 % (±0.00) | 5.39 % (±1.52) | +5.39 (+4.76 to +8.64) **TanStack** | 4.82 × (2.41–7.73) **AG Grid** | 0.09 × (0.08–0.14) **Infinite** | 4.99 × (4.40–7.99) **Element Plus** |
| Long animation frames: total blocking (lower is better) | 0.00 ms (±0.00) | 20.8 ms (±6.81) | 2447 ms (±41.6) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ |
| Main thread: layout (lower is better) | 83.8 ms (±2.72) | 368 ms (±4.77) | 93.8 ms (±2.52) | 116 ms (±0.84) | 72.0 ms (±1.65) | 0.86 × (0.82–0.90) **Infinite** | 0.20 × (0.19–0.20) **Infinite** | 0.77 × (0.75–0.81) **Infinite** | 0.62 × (0.62–0.65) **Infinite** |
| Main thread: style recalc (lower is better) | 41.4 ms (±1.71) | 125 ms (±3.70) | 60.5 ms (±2.52) | 106 ms (±1.32) | 215 ms (±5.97) | 5.19 × (4.70–5.36) **TanStack** | 1.72 × (1.62–1.76) **AG Grid** | 3.55 × (3.27–3.69) **PrimeVue** | 2.02 × (1.90–2.05) **Element Plus** |
| Main thread: all tasks (lower is better) | 939 ms (±24.2) | 1647 ms (±11.0) | 3186 ms (±82.0) | 2213 ms (±33.6) | 1692 ms (±19.3) | 1.80 × (1.78–1.90) **TanStack** | 1.03 × (1.02–1.05) **AG Grid** | 0.53 × (0.50–0.54) **Infinite** | 0.76 × (0.75–0.78) **Infinite** |

## scroll-horizontal - 1,000,000 rows

Wheel-scroll right/left over all columns, 4 sweeps at 4000px/s (Input.synthesizeScrollGesture - real input pipeline, same gesture for every grid). Frame outcomes come from Chrome's compositor (PipelineReporter): "partial" = frame shown without the main thread's update, "dropped" = no new frame. rAF frame intervals and Long Animation Frames come from the page.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Frames fully presented (higher is better) | 80.3 % (±8.82) | 100 % (±8.62) | 96.8 % (±0.35) | 80.3 % (±0.23) | 95.9 % (±2.57) | 1.19 × (0.96–1.24) ≈ | 0.96 × (0.92–1.19) ≈ | 0.99 × (0.95–1.03) ≈ | 1.19 × (1.15–1.24) **Infinite** |
| Frames presented without main-thread update (lower is better) | 19.0 % (±8.50) | 0.00 % (±8.26) | 3.20 % (±0.35) | 18.9 % (±0.35) | 3.47 % (±1.88) | -15.5 (-18.3 to +3.47) ≈ | +3.47 (-15.4 to +5.92) ≈ | 1.09 × (0.21–1.85) ≈ | 0.18 × (0.04–0.31) **Infinite** |
| Frames dropped (lower is better) | 0.70 % (±0.31) | 0.00 % (±0.43) | 0.00 % (±0.00) | 0.68 % (±0.31) | 0.00 % (±0.86) | -0.70 (-0.70 to +1.27) ≈ | 0.00 (-0.84 to +1.97) ≈ | 0.00 (0.00 to +1.97) ≈ | 0.00 × (0.00–2.92) ≈ |
| Main thread frame rate (rAF) (higher is better) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.21) | 60.0 fps (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.01) ≈ |
| p95 rAF frame interval (lower is better) | 16.7 ms (±0.05) | 16.7 ms (±0.05) | 16.8 ms (±0.05) | 16.7 ms (±0.00) | 16.7 ms (±0.05) | 1.00 × (0.99–1.01) ≈ | 1.00 × (0.99–1.01) ≈ | 1.00 × (0.99–1.01) ≈ | 1.00 × (1.00–1.01) **Element Plus** |
| Worst rAF frame interval (lower is better) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 16.8 ms (±7.33) | 16.8 ms (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (0.51–1.00) ≈ |
| rAF intervals > 25ms (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.35) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (-0.79 to 0.00) ≈ |
| Long animation frames: total blocking (lower is better) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Main thread: layout (lower is better) | 52.2 ms (±1.41) | 77.7 ms (±2.86) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 23.4 ms (±0.32) | 0.45 × (0.44–0.47) **Infinite** | 0.30 × (0.29–0.32) **Infinite** | +23.4 (+22.8 to +23.6) **PrimeVue** | +23.4 (+22.8 to +23.6) **Element Plus** |
| Main thread: style recalc (lower is better) | 15.5 ms (±0.27) | 34.0 ms (±1.37) | 0.00 ms (±0.00) | 13.1 ms (±0.60) | 31.3 ms (±0.60) | 2.02 × (1.95–2.08) **TanStack** | 0.92 × (0.86–0.96) **Infinite** | +31.3 (+30.4 to +31.9) **PrimeVue** | 2.39 × (2.29–2.60) **Element Plus** |
| Main thread: all tasks (lower is better) | 406 ms (±9.20) | 497 ms (±28.3) | 55.8 ms (±4.89) | 1072 ms (±10.6) | 488 ms (±11.5) | 1.20 × (1.16–1.25) **TanStack** | 0.98 × (0.95–1.10) ≈ | 8.75 × (8.46–10.7) **PrimeVue** | 0.46 × (0.44–0.47) **Infinite** |

## correctness-vertical - 1,000,000 rows

Same kind of vertical wheel gesture, faster (20000px/s). After every painted frame, samples points across the body and checks the cell there is the one that should be there for the current scroll position: "blank" = no cell, "wrong" = a cell for another row/column (stale content, or position lagging behind the scroll). This is the main thread's view of the frame; it reads layout, so it is never combined with the timing passes.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Blank samples (lower is better) | 2.28 % (±0.11) | 2.39 % (±1.36) | 0.00 % (±0.00) | 2.16 % (±0.83) | 0.00 % (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** |
| Wrong/stale samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Frames with any blank/wrong sample (lower is better) | 11.4 % (±0.57) | 11.9 % (±6.82) | 0.00 % (±0.00) | 10.8 % (±4.15) | 0.00 % (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** |
| Worst frame: correct samples (higher is better) | 80.0 % (±0.00) | 80.0 % (±0.00) | 100 % (±0.00) | 80.0 % (±0.00) | 100 % (±0.00) | 1.25 × (1.25–1.25) **Infinite** | 1.25 × (1.25–1.25) **Infinite** | 1.00 × (1.00–1.00) ≈ | 1.25 × (1.25–1.25) **Infinite** |

## correctness-horizontal - 1,000,000 rows

Same kind of horizontal wheel gesture. After every painted frame, samples points across the body and checks the cell there is the one that should be there for the current scroll position: "blank" = no cell, "wrong" = a cell for another row/column (stale content, or position lagging behind the scroll). This is the main thread's view of the frame; it reads layout, so it is never combined with the timing passes.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Blank samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Wrong/stale samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Frames with any blank/wrong sample (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Worst frame: correct samples (higher is better) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ |

## visual-blank-vertical - 1,000,000 rows

Fast vertical wheel gesture (20000px/s) while recording what the compositor actually displays (CDP screencast). Each frame is checked for blank areas: vertical runs of the body with no text where rows should be. Unlike the correctness probe, this also catches the compositor scrolling ahead of the main thread. Screencast capture skips frames under load and adds overhead - compare the grids, not absolute numbers.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Captured frames with blank rows (lower is better) | 9.09 % (±1.98) | 13.2 % (±3.41) | 93.2 % (±0.60) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ |
| Blank body area (avg over frames) (lower is better) | 2.41 % (±0.73) | 7.42 % (±1.25) | 88.9 % (±0.12) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ |
| Worst frame: blank rows (lower is better) | 11.0 rows (±2.41) | 18.0 rows (±0.00) | 18.0 rows (±0.00) | 0.00 rows (±0.00) | 0.00 rows (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ |
| Captured frames (higher is better) | 66.0 (±1.30) | 53.0 (±0.89) | 74.0 (±0.00) | 59.0 (±0.84) | 72.0 (±1.48) | 1.09 × (1.06–1.14) **Infinite** | 1.36 × (1.31–1.40) **Infinite** | 0.97 × (0.95–1.00) ≈ | 1.22 × (1.19–1.26) **Infinite** |

## updates-low - 1,000,000 rows

Live updates, low frequency. The grid shows the rows in the order of the data. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 464 ms (±11.9) | 130 ms (±6.90) | 682 ms (±7.39) | 20.9 ms (±1.22) | 357 ms (±27.8) | 0.77 × (0.73–0.89) **Infinite** | 2.75 × (2.52–3.19) **AG Grid** | 0.52 × (0.50–0.61) **Infinite** | 17.0 × (15.2–19.8) **Element Plus** |
| Update to rows painted (worst update) (lower is better) | 635 ms (±6.94) | 146 ms (±7.85) | 881 ms (±15.1) | 35.3 ms (±8.85) | 426 ms (±37.3) | 0.67 × (0.63–0.78) **Infinite** | 2.93 × (2.71–3.41) **AG Grid** | 0.48 × (0.45–0.57) **Infinite** | 12.1 × (8.70–14.9) **Element Plus** |
| Update to settled (median of updates) (lower is better) | 464 ms (±11.9) | 130 ms (±6.90) | 682 ms (±7.39) | 20.9 ms (±1.22) | 357 ms (±27.8) | 0.77 × (0.73–0.89) **Infinite** | 2.75 × (2.52–3.19) **AG Grid** | 0.52 × (0.50–0.61) **Infinite** | 17.0 × (15.2–19.8) **Element Plus** |
| Main thread: layout (all updates) (lower is better) | 4.22 ms (±0.23) | 2.94 ms (±0.28) | 8.99 ms (±0.78) | 6.81 ms (±0.42) | 2.16 ms (±0.07) | 0.51 × (0.47–0.55) **Infinite** | 0.73 × (0.69–0.88) **Infinite** | 0.24 × (0.21–0.26) **Infinite** | 0.32 × (0.30–0.36) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.00 ms (±0.00) | 1.49 ms (±0.08) | 0.00 ms (±0.00) | 1.15 ms (±0.13) | 16.7 ms (±0.31) | +16.7 (+16.4 to +17.1) **TanStack** | 11.2 × (10.6–12.1) **AG Grid** | +16.7 (+16.4 to +17.1) **PrimeVue** | 14.5 × (12.9–16.4) **Element Plus** |
| Main thread: all tasks (all updates) (lower is better) | 2527 ms (±47.3) | 665 ms (±34.0) | 3590 ms (±60.5) | 201 ms (±14.9) | 1827 ms (±139) | 0.72 × (0.70–0.84) **Infinite** | 2.75 × (2.52–3.21) **AG Grid** | 0.51 × (0.49–0.59) **Infinite** | 9.11 × (7.85–10.6) **Element Plus** |

## updates-low-sorted - 1,000,000 rows

Live updates, low frequency. The grid shows sorted by salary, highest first - the updates change the salaries, so rows move. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 4054 ms (±222) | 5391 ms (±129) | 8810 ms (±376) | 681 ms (±9.96) | 533 ms (±9.89) | 0.13 × (0.13–0.15) **Infinite** | 0.10 × (0.10–0.10) **Infinite** | 0.06 × (0.06–0.06) **Infinite** | 0.78 × (0.76–0.81) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 4179 ms (±263) | 5551 ms (±105) | 9033 ms (±362) | 695 ms (±17.7) | 698 ms (±39.9) | 0.17 × (0.15–0.19) **Infinite** | 0.13 × (0.11–0.13) **Infinite** | 0.08 × (0.07–0.08) **Infinite** | 1.00 × (0.90–1.04) ≈ |
| Update to settled (median of updates) (lower is better) | 4054 ms (±222) | 5391 ms (±129) | 8810 ms (±376) | 681 ms (±9.96) | 533 ms (±9.89) | 0.13 × (0.13–0.15) **Infinite** | 0.10 × (0.10–0.10) **Infinite** | 0.06 × (0.06–0.06) **Infinite** | 0.78 × (0.76–0.81) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 27.4 ms (±11.6) | 15.8 ms (±1.15) | 14.9 ms (±0.44) | 11.0 ms (±0.46) | 8.46 ms (±0.44) | 0.31 × (0.29–1.34) ≈ | 0.54 × (0.50–0.62) **Infinite** | 0.57 × (0.53–0.62) **Infinite** | 0.77 × (0.74–0.88) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 14.8 ms (±5.58) | 0.14 ms (±0.02) | 17.3 ms (±1.39) | 8.04 ms (±0.64) | 18.8 ms (±0.87) | 1.27 × (1.19–4.29) **TanStack** | 131 × (114–152) **AG Grid** | 1.09 × (0.94–1.17) ≈ | 2.34 × (2.21–2.78) **Element Plus** |
| Main thread: all tasks (all updates) (lower is better) | 21789 ms (±1251) | 27079 ms (±924) | 44157 ms (±1876) | 3693 ms (±83.8) | 2847 ms (±65.5) | 0.13 × (0.12–0.15) **Infinite** | 0.11 × (0.10–0.11) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.77 × (0.73–0.79) **Infinite** |

## updates-low-filtered - 1,000,000 rows

Live updates, low frequency. The grid shows filtered to a salary of at least 115,000 (about half of the rows) - the updates change the salaries, so rows go in and out of the filter. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 1452 ms (±12.6) | 274 ms (±8.04) | 602 ms (±15.5) | 50.1 ms (±2.84) | 320 ms (±19.6) | 0.22 × (0.20–0.23) **Infinite** | 1.17 × (1.07–1.24) **AG Grid** | 0.53 × (0.49–0.58) **Infinite** | 6.40 × (5.74–6.81) **Element Plus** |
| Update to rows painted (worst update) (lower is better) | 1644 ms (±20.8) | 289 ms (±10.4) | 722 ms (±7.07) | 61.2 ms (±1.97) | 384 ms (±22.4) | 0.23 × (0.22–0.26) **Infinite** | 1.33 × (1.23–1.46) **AG Grid** | 0.53 × (0.50–0.58) **Infinite** | 6.29 × (5.90–6.88) **Element Plus** |
| Update to settled (median of updates) (lower is better) | 1452 ms (±12.6) | 274 ms (±8.04) | 602 ms (±15.5) | 50.1 ms (±2.84) | 320 ms (±19.6) | 0.22 × (0.20–0.23) **Infinite** | 1.17 × (1.07–1.24) **AG Grid** | 0.53 × (0.49–0.58) **Infinite** | 6.40 × (5.74–6.81) **Element Plus** |
| Main thread: layout (all updates) (lower is better) | 4.19 ms (±0.25) | 5.20 ms (±0.22) | 10.1 ms (±0.47) | 6.52 ms (±0.44) | 4.21 ms (±0.40) | 1.00 × (0.96–1.26) ≈ | 0.81 × (0.76–0.97) **Infinite** | 0.42 × (0.39–0.50) **Infinite** | 0.65 × (0.57–0.77) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 1.20 ms (±0.05) | 0.64 ms (±0.05) | 7.57 ms (±0.28) | 1.65 ms (±0.09) | 17.9 ms (±1.01) | 14.9 × (14.0–16.5) **TanStack** | 28.1 × (24.9–31.6) **AG Grid** | 2.37 × (2.20–2.58) **PrimeVue** | 10.9 × (10.2–12.6) **Element Plus** |
| Main thread: all tasks (all updates) (lower is better) | 6849 ms (±41.5) | 1651 ms (±35.7) | 3091 ms (±53.2) | 362 ms (±15.8) | 1658 ms (±68.5) | 0.24 × (0.23–0.26) **Infinite** | 1.00 × (0.96–1.06) ≈ | 0.54 × (0.51–0.57) **Infinite** | 4.58 × (4.27–4.86) **Element Plus** |

## updates-low-grouped - 1,000,000 rows

Live updates, low frequency. The grid shows grouped by department (10 collapsed groups), with the sum of the salaries of each group - the updates change the salaries, so the sums change. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | TanStack median (sd) | Infinite median (sd) | Infinite vs TanStack |
|---|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 1967 ms (±13.3) | 963 ms (±38.9) | 0.49 × (0.45–0.50) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 2333 ms (±26.5) | 1127 ms (±38.7) | 0.48 × (0.47–0.51) **Infinite** |
| Update to settled (median of updates) (lower is better) | 1967 ms (±13.3) | 963 ms (±38.9) | 0.49 × (0.45–0.50) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 2.10 ms (±0.18) | 1.32 ms (±0.04) | 0.63 × (0.55–0.70) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.00 ms (±0.00) | 11.0 ms (±0.62) | +11.0 (+9.99 to +11.6) **TanStack** |
| Main thread: all tasks (all updates) (lower is better) | 10402 ms (±92.3) | 4945 ms (±198) | 0.48 × (0.44–0.50) **Infinite** |

## updates-high - 1,000,000 rows

Live updates, high frequency. The grid shows the rows in the order of the data. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 696 ms (±115) | 176 ms (±18.4) | 931 ms (±144) | 25.2 ms (±5.35) | 554 ms (±102) | 0.80 × (0.54–1.24) ≈ | 3.14 × (2.15–3.77) **AG Grid** | 0.59 × (0.41–0.72) **Infinite** | 22.0 × (15.0–39.1) **Element Plus** |
| Update delay, p95 (lower is better) | 561 ms (±12.5) | 124 ms (±4.18) | 688 ms (±38.5) | 16.7 ms (±0.77) | 368 ms (±39.4) | 0.66 × (0.61–0.80) **Infinite** | 2.98 × (2.77–3.61) **AG Grid** | 0.53 × (0.48–0.65) **Infinite** | 22.0 × (20.4–26.7) **Element Plus** |
| Frames committed per second (higher is better) | 1.71 fps (±0.04) | 7.51 fps (±0.31) | 1.20 fps (±0.07) | 57.2 fps (±0.51) | 2.65 fps (±0.24) | 1.55 × (1.29–1.65) **Infinite** | 0.35 × (0.29–0.38) **AG Grid** | 2.21 × (1.84–2.52) **Infinite** | 0.05 × (0.04–0.05) **Element Plus** |
| Gap between frames, p95 (lower is better) | 984 ms (±17.7) | 191 ms (±1.97) | 1351 ms (±90.5) | 29.6 ms (±1.33) | 473 ms (±49.8) | 0.48 × (0.43–0.57) **Infinite** | 2.47 × (2.23–2.93) **AG Grid** | 0.35 × (0.31–0.41) **Infinite** | 16.0 × (14.2–18.9) **Element Plus** |
| Longest gap between frames (lower is better) | 1147 ms (±22.9) | 259 ms (±12.0) | 1569 ms (±83.3) | 142 ms (±37.5) | 520 ms (±56.9) | 0.45 × (0.40–0.53) **Infinite** | 2.01 × (1.70–2.33) **AG Grid** | 0.33 × (0.29–0.38) **Infinite** | 3.65 × (3.08–6.26) **Element Plus** |
| Long tasks: total blocking time (lower is better) | 4225 ms (±115) | 2519 ms (±61.6) | 4561 ms (±129) | 87.1 ms (±39.9) | 3887 ms (±109) | 0.92 × (0.87–0.98) **Infinite** | 1.54 × (1.46–1.60) **AG Grid** | 0.85 × (0.80–0.88) **Infinite** | 44.6 × (33.3–143) **Element Plus** |
| Main thread: layout (lower is better) | 5.71 ms (±0.16) | 16.6 ms (±3.54) | 10.0 ms (±1.48) | 156 ms (±13.7) | 5.05 ms (±0.30) | 0.88 × (0.81–0.96) **Infinite** | 0.30 × (0.21–0.34) **Infinite** | 0.50 × (0.38–0.55) **Infinite** | 0.03 × (0.03–0.04) **Infinite** |
| Main thread: style recalc (lower is better) | 0.00 ms (±0.00) | 8.60 ms (±10.5) | 0.00 ms (±0.00) | 24.2 ms (±3.79) | 37.3 ms (±2.75) | +37.3 (+32.0 to +39.5) **TanStack** | 4.33 × (1.17–4.67) **AG Grid** | +37.3 (+32.0 to +39.5) **PrimeVue** | 1.54 × (1.22–1.83) **Element Plus** |
| Main thread: all tasks (lower is better) | 4692 ms (±119) | 4156 ms (±19.1) | 4913 ms (±144) | 2598 ms (±137) | 4546 ms (±102) | 0.97 × (0.93–1.03) ≈ | 1.09 × (1.05–1.11) **AG Grid** | 0.93 × (0.88–0.96) **Infinite** | 1.75 × (1.63–1.90) **Element Plus** |

## updates-high-sorted - 1,000,000 rows

Live updates, high frequency. The grid shows sorted by salary, highest first - the updates change the salaries, so rows move. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 8775 ms (±251) | 7436 ms (±675) | 14371 ms (±1026) | 1034 ms (±122) | 688 ms (±196) | 0.08 × (0.07–0.12) **Infinite** | 0.09 × (0.08–0.15) **Infinite** | 0.05 × (0.04–0.08) **Infinite** | 0.67 × (0.53–1.05) ≈ |
| Update delay, p95 (lower is better) | 3779 ms (±55.9) | 5378 ms (±341) | 9035 ms (±524) | 687 ms (±14.8) | 585 ms (±11.6) | 0.15 × (0.15–0.16) **Infinite** | 0.11 × (0.10–0.12) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.85 × (0.82–0.87) **Infinite** |
| Frames committed per second (higher is better) | 0.16 fps (±0.00) | 0.09 fps (±0.01) | 0.05 fps (±0.00) | 1.20 fps (±0.03) | 1.72 fps (±0.03) | 11.0 × (10.6–11.3) **Infinite** | 19.7 × (17.7–21.0) **Infinite** | 31.6 × (29.3–33.8) **Infinite** | 1.44 × (1.42–1.54) **Infinite** |
| Gap between frames, p95 (lower is better) | 7969 ms (±223) | 11416 ms (±675) | 18351 ms (±1026) | 1331 ms (±21.4) | 720 ms (±13.6) | 0.09 × (0.09–0.10) **Infinite** | 0.06 × (0.06–0.07) **Infinite** | 0.04 × (0.04–0.04) **Infinite** | 0.54 × (0.52–0.55) **Infinite** |
| Longest gap between frames (lower is better) | 8153 ms (±234) | 11416 ms (±675) | 18351 ms (±1026) | 1532 ms (±22.5) | 752 ms (±21.4) | 0.09 × (0.09–0.10) **Infinite** | 0.07 × (0.06–0.07) **Infinite** | 0.04 × (0.04–0.04) **Infinite** | 0.49 × (0.47–0.50) **Infinite** |
| Long tasks: total blocking time (lower is better) | 12605 ms (±251) | 11316 ms (±675) | 18251 ms (±1026) | 4664 ms (±121) | 4190 ms (±172) | 0.33 × (0.32–0.36) **Infinite** | 0.37 × (0.35–0.41) **Infinite** | 0.23 × (0.22–0.25) **Infinite** | 0.90 × (0.85–0.97) **Infinite** |
| Main thread: layout (lower is better) | 3.41 ms (±0.38) | 6.15 ms (±0.40) | 6.84 ms (±0.10) | 15.7 ms (±2.27) | 13.4 ms (±0.74) | 3.92 × (3.27–4.38) **TanStack** | 2.17 × (1.90–2.42) **AG Grid** | 1.95 × (1.92–2.18) **PrimeVue** | 0.85 × (0.64–0.95) **Infinite** |
| Main thread: style recalc (lower is better) | 2.20 ms (±0.21) | 0.03 ms (±0.01) | 4.42 ms (±0.42) | 10.8 ms (±0.62) | 28.2 ms (±1.21) | 12.8 × (12.3–15.7) **TanStack** | 940 × (542–1021) **AG Grid** | 6.39 × (5.53–6.94) **PrimeVue** | 2.62 × (2.34–2.84) **Element Plus** |
| Main thread: all tasks (lower is better) | 12757 ms (±251) | 11419 ms (±675) | 18373 ms (±1026) | 5216 ms (±89.1) | 4670 ms (±198) | 0.37 × (0.36–0.40) **Infinite** | 0.41 × (0.39–0.46) **Infinite** | 0.25 × (0.24–0.28) **Infinite** | 0.90 × (0.87–0.97) **Infinite** |

## updates-high-filtered - 1,000,000 rows

Live updates, high frequency. The grid shows filtered to a salary of at least 115,000 (about half of the rows) - the updates change the salaries, so rows go in and out of the filter. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | TanStack median (sd) | AG Grid median (sd) | PrimeVue median (sd) | Element Plus median (sd) | Infinite median (sd) | Infinite vs TanStack | Infinite vs AG Grid | Infinite vs PrimeVue | Infinite vs Element Plus |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 1218 ms (±34.0) | 322 ms (±62.1) | 714 ms (±29.9) | 63.0 ms (±5.47) | 484 ms (±127) | 0.40 × (0.26–0.51) **Infinite** | 1.51 × (0.89–1.92) ≈ | 0.68 × (0.43–0.86) **Infinite** | 7.69 × (4.62–9.79) **Element Plus** |
| Update delay, p95 (lower is better) | 1422 ms (±11.3) | 310 ms (±24.5) | 562 ms (±3.71) | 42.8 ms (±1.71) | 317 ms (±8.83) | 0.22 × (0.21–0.23) **Infinite** | 1.02 × (0.94–1.16) ≈ | 0.56 × (0.54–0.57) **Infinite** | 7.42 × (7.02–7.82) **Element Plus** |
| Frames committed per second (higher is better) | 0.58 fps (±0.00) | 3.16 fps (±0.11) | 1.49 fps (±0.01) | 22.8 fps (±0.38) | 3.12 fps (±0.09) | 5.40 × (5.23–5.64) **Infinite** | 0.99 × (0.94–1.04) ≈ | 2.09 × (2.02–2.18) **Infinite** | 0.14 × (0.13–0.14) **Element Plus** |
| Gap between frames, p95 (lower is better) | 2449 ms (±12.8) | 534 ms (±53.2) | 1081 ms (±10.4) | 50.0 ms (±2.19) | 393 ms (±12.7) | 0.16 × (0.16–0.17) **Infinite** | 0.74 × (0.69–0.91) **Infinite** | 0.36 × (0.36–0.38) **Infinite** | 7.85 × (7.48–8.67) **Element Plus** |
| Longest gap between frames (lower is better) | 2544 ms (±15.9) | 571 ms (±21.7) | 1292 ms (±12.8) | 106 ms (±2.99) | 431 ms (±14.6) | 0.17 × (0.16–0.18) **Infinite** | 0.76 × (0.71–0.79) **Infinite** | 0.33 × (0.32–0.35) **Infinite** | 4.09 × (3.87–4.28) **Element Plus** |
| Long tasks: total blocking time (lower is better) | 4998 ms (±34.0) | 3586 ms (±52.0) | 4293 ms (±29.9) | 58.1 ms (±9.21) | 3668 ms (±115) | 0.73 × (0.70–0.76) **Infinite** | 1.02 × (0.97–1.06) ≈ | 0.85 × (0.82–0.88) **Infinite** | 63.1 × (52.9–81.0) **Element Plus** |
| Main thread: layout (lower is better) | 2.57 ms (±0.15) | 12.3 ms (±0.63) | 16.0 ms (±0.40) | 95.3 ms (±1.84) | 9.94 ms (±0.19) | 3.87 × (3.56–4.15) **TanStack** | 0.81 × (0.76–0.87) **Infinite** | 0.62 × (0.60–0.64) **Infinite** | 0.10 × (0.10–0.11) **Infinite** |
| Main thread: style recalc (lower is better) | 0.95 ms (±0.02) | 2.05 ms (±0.45) | 10.2 ms (±0.25) | 19.6 ms (±1.30) | 43.8 ms (±1.03) | 46.3 × (44.2–47.8) **TanStack** | 21.3 × (16.9–29.8) **AG Grid** | 4.28 × (4.09–4.36) **PrimeVue** | 2.24 × (2.14–2.59) **Element Plus** |
| Main thread: all tasks (lower is better) | 5200 ms (±30.6) | 4305 ms (±62.9) | 4695 ms (±29.9) | 4035 ms (±6.62) | 4466 ms (±127) | 0.86 × (0.83–0.88) **Infinite** | 1.04 × (0.99–1.07) ≈ | 0.95 × (0.91–0.98) **Infinite** | 1.11 × (1.06–1.14) **Element Plus** |

## updates-high-grouped - 1,000,000 rows

Live updates, high frequency. The grid shows grouped by department (10 collapsed groups), with the sum of the salaries of each group - the updates change the salaries, so the sums change. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | TanStack median (sd) | Infinite median (sd) | Infinite vs TanStack |
|---|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 2144 ms (±869) | 1418 ms (±143) | 0.66 × (0.37–0.75) **Infinite** |
| Update delay, p95 (lower is better) | 1962 ms (±64.0) | 840 ms (±16.7) | 0.43 × (0.41–0.46) **Infinite** |
| Frames committed per second (higher is better) | 0.33 fps (±0.03) | 1.11 fps (±0.03) | 3.34 × (2.78–3.48) **Infinite** |
| Gap between frames, p95 (lower is better) | 3973 ms (±179) | 1027 ms (±42.4) | 0.26 × (0.24–0.28) **Infinite** |
| Longest gap between frames (lower is better) | 4080 ms (±131) | 1035 ms (±43.4) | 0.25 × (0.24–0.27) **Infinite** |
| Long tasks: total blocking time (lower is better) | 5974 ms (±842) | 5071 ms (±143) | 0.85 × (0.67–0.88) **Infinite** |
| Main thread: layout (lower is better) | 1.00 ms (±0.22) | 1.52 ms (±0.04) | 1.52 × (1.16–1.89) **TanStack** |
| Main thread: style recalc (lower is better) | 0.00 ms (±0.00) | 11.9 ms (±0.57) | +11.9 (+11.4 to +12.9) **TanStack** |
| Main thread: all tasks (lower is better) | 6125 ms (±869) | 5400 ms (±140) | 0.88 × (0.69–0.91) **Infinite** |

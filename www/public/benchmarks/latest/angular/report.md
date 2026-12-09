# Infinite Table vs PrimeNG Table vs AG Grid vs TanStack Table vs NG-ZORRO Table — benchmark report

- Run: `ci` · 2026-12-08T02:24:45.751Z
- Infinite Table 12.0.0 · PrimeNG Table 21.1.10 · AG Grid 36.3.0 · TanStack Table 9.3.2 · NG-ZORRO Table 22.2.1
- 1,000,000 rows (data checksum `1000000:19e5eebe`) × 20 columns, identical data for every grid
- Chrome 136.0.7103.25 · headless · CPU throttling 1× · viewport 1400×1000
- 5 measured runs per grid per scenario (+1 warmup, discarded), interleaved, fresh browser context per run
- Linux 7.0.0-1020-azure x64 · AMD EPYC 7763 64-Core Processor × 4
- Served from http://localhost:5580/
- Grid body: 759-760 px high, with the same number of rows in view in every grid (to get there, the setup made the boxes taller: Infinite +24 px, AG Grid +3 px, TanStack +2 px)

The "Infinite vs ..." columns compare Infinite Table with one other grid: the ratio of the medians (Infinite / other, so < 1 means Infinite has the lower value), its 95% bootstrap confidence interval, and the grid that does better. A grid is only named when the interval excludes 1; "≈" means no significant difference. When the other grid has zeros among its values (e.g. 0% blank samples) a ratio means nothing, so the difference of the medians (Infinite − other) and its interval are shown instead, and a grid is only named when that interval excludes 0.

# 1,000,000 rows

Scroll range - browsers cap element sizes (Chrome ~16.7M-33.5M px, depending on the version), so a grid has to map the scrollbar onto the rows when the content is taller than that. One that doesn't can't reach its last rows: its scrolling results are for the rows it can reach, and the same wheel gesture goes over fewer rows in it.

| | Infinite | PrimeNG | AG Grid | TanStack | NG-ZORRO |
|---|---:|---:|---:|---:|---:|
| Last row reachable with the scrollbar | yes (1,000,000) | **no** - stops at row 838,881 | yes (1,000,000) | **no** - stops at row 838,860 | **no** - stops at row 838,861 |
| Native scroll range | 31,999,240 px | 33,553,632 px | 31,999,240 px | 33,553,630 px | 33,553,668 px |
| Content px per scrollbar px | 1.250 | 1.000 | 1.250 | 1.000 | 1.000 |

## mount - 1,000,000 rows

Mount the grid with all the rows (data already in memory). "Visible" = from setState to the end of the first frame committed with the whole viewport (first/last visible row and column) showing the right content. "Settled" = until the first frame committed after the grid's last DOM mutation. Memory is the JS heap retained by the grid after GC (heap after mount - heap before mount).

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Time to first rows painted (lower is better) | 639 ms (±17.1) | 123 ms (±5.71) | 964 ms (±11.5) | 871 ms (±7.46) | 125 ms (±5.31) | 5.18 × (4.79–5.41) **PrimeNG** | 0.66 × (0.64–0.69) **Infinite** | 0.73 × (0.71–0.75) **Infinite** | 5.10 × (4.70–5.34) **NG-ZORRO** |
| Time until settled (lower is better) | 679 ms (±18.1) | 123 ms (±5.71) | 1069 ms (±9.39) | 871 ms (±7.46) | 167 ms (±6.51) | 5.51 × (5.10–5.74) **PrimeNG** | 0.64 × (0.61–0.66) **Infinite** | 0.78 × (0.75–0.80) **Infinite** | 4.06 × (3.78–4.25) **NG-ZORRO** |
| Main thread: layout (lower is better) | 4.17 ms (±0.14) | 11.9 ms (±0.38) | 9.24 ms (±0.14) | 4.73 ms (±0.05) | 10.2 ms (±0.33) | 0.35 × (0.34–0.38) **Infinite** | 0.45 × (0.44–0.48) **Infinite** | 0.88 × (0.86–0.93) **Infinite** | 0.41 × (0.38–0.43) **Infinite** |
| Main thread: style recalc (lower is better) | 8.68 ms (±0.35) | 7.31 ms (±0.27) | 15.5 ms (±0.44) | 2.06 ms (±0.08) | 9.71 ms (±0.10) | 1.19 × (1.13–1.29) **PrimeNG** | 0.56 × (0.53–0.59) **Infinite** | 4.22 × (4.04–4.61) **TanStack** | 0.89 × (0.86–0.95) **Infinite** |
| Main thread: all tasks (lower is better) | 718 ms (±19.5) | 127 ms (±5.67) | 981 ms (±12.0) | 897 ms (±6.96) | 297 ms (±8.08) | 5.65 × (5.31–5.98) **PrimeNG** | 0.73 × (0.70–0.75) **Infinite** | 0.80 × (0.77–0.82) **Infinite** | 2.41 × (2.31–2.55) **NG-ZORRO** |
| JS heap retained by grid (lower is better) | 90.6 MB (±0.03) | 2.15 MB (±0.00) | 212 MB (±0.00) | 288 MB (±0.00) | 14.2 MB (±0.00) | 42.1 × (42.0–42.1) **PrimeNG** | 0.43 × (0.43–0.43) **Infinite** | 0.31 × (0.31–0.31) **Infinite** | 6.38 × (6.38–6.39) **NG-ZORRO** |
| DOM elements in grid (lower is better) | 609 (±0.00) | 1068 (±0.00) | 637 (±0.00) | 352 (±0.00) | 797 (±0.00) | 0.57 × (0.57–0.57) **Infinite** | 0.96 × (0.96–0.96) **Infinite** | 1.73 × (1.73–1.73) **TanStack** | 0.76 × (0.76–0.76) **Infinite** |

## sort-string - 1,000,000 rows

Click the "code" column header (string column, unique-ish values) - first click sorts ascending (cold), second click descending. Measured from pointerdown to the end of the first frame committed with all visible rows sorted (and each row consistent: its cells belong to the same data row).

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ascending: click to sorted rows painted (lower is better) | 2025 ms (±279) | 1765 ms (±310) | 3832 ms (±424) | 4739 ms (±349) | 1700 ms (±188) | 1.15 × (0.82–1.42) ≈ | 0.53 × (0.42–0.65) **Infinite** | 0.43 × (0.38–0.53) **Infinite** | 1.19 × (1.01–1.47) **NG-ZORRO** |
| Ascending: click to settled (lower is better) | 2028 ms (±279) | 1765 ms (±310) | 3832 ms (±424) | 4739 ms (±349) | 1700 ms (±188) | 1.15 × (0.82–1.42) ≈ | 0.53 × (0.42–0.66) **Infinite** | 0.43 × (0.38–0.53) **Infinite** | 1.19 × (1.02–1.48) **NG-ZORRO** |
| Descending: click to sorted rows painted (lower is better) | 2089 ms (±230) | 368 ms (±22.3) | 3764 ms (±407) | 4526 ms (±461) | 1672 ms (±235) | 5.67 × (4.89–6.74) **PrimeNG** | 0.56 × (0.46–0.66) **Infinite** | 0.46 × (0.39–0.55) **Infinite** | 1.25 × (1.05–1.54) **NG-ZORRO** |
| Descending: click to settled (lower is better) | 2089 ms (±230) | 368 ms (±22.3) | 3764 ms (±407) | 4526 ms (±461) | 1672 ms (±235) | 5.67 × (4.89–6.74) **PrimeNG** | 0.56 × (0.46–0.66) **Infinite** | 0.46 × (0.39–0.55) **Infinite** | 1.25 × (1.05–1.54) **NG-ZORRO** |
| Ascending: main thread, all tasks (lower is better) | 2095 ms (±282) | 1998 ms (±296) | 4163 ms (±443) | 4740 ms (±349) | 1785 ms (±198) | 1.05 × (0.80–1.29) ≈ | 0.50 × (0.41–0.62) **Infinite** | 0.44 × (0.39–0.54) **Infinite** | 1.17 × (1.00–1.45) **NG-ZORRO** |
| Descending: main thread, all tasks (lower is better) | 2116 ms (±232) | 369 ms (±22.3) | 3767 ms (±408) | 4527 ms (±461) | 1673 ms (±235) | 5.74 × (4.95–6.80) **PrimeNG** | 0.56 × (0.46–0.67) **Infinite** | 0.47 × (0.40–0.55) **Infinite** | 1.26 × (1.07–1.55) **NG-ZORRO** |

## sort-number - 1,000,000 rows

Click the "salary" column header (number column, unique-ish values) - first click sorts ascending (cold), second click descending. Measured from pointerdown to the end of the first frame committed with all visible rows sorted (and each row consistent: its cells belong to the same data row).

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ascending: click to sorted rows painted (lower is better) | 665 ms (±12.3) | 1348 ms (±60.8) | 3000 ms (±52.7) | 3725 ms (±111) | 915 ms (±44.3) | 0.49 × (0.45–0.51) **Infinite** | 0.22 × (0.21–0.23) **Infinite** | 0.18 × (0.17–0.19) **Infinite** | 0.73 × (0.67–0.75) **Infinite** |
| Ascending: click to settled (lower is better) | 668 ms (±12.2) | 1348 ms (±60.8) | 3000 ms (±52.7) | 3725 ms (±111) | 915 ms (±44.3) | 0.50 × (0.45–0.51) **Infinite** | 0.22 × (0.22–0.23) **Infinite** | 0.18 × (0.17–0.19) **Infinite** | 0.73 × (0.67–0.76) **Infinite** |
| Descending: click to sorted rows painted (lower is better) | 719 ms (±55.5) | 496 ms (±5.79) | 3105 ms (±67.6) | 3353 ms (±92.8) | 930 ms (±45.2) | 1.45 × (1.30–1.61) **PrimeNG** | 0.23 × (0.21–0.26) **Infinite** | 0.21 × (0.19–0.24) **Infinite** | 0.77 × (0.68–0.86) **Infinite** |
| Descending: click to settled (lower is better) | 719 ms (±55.5) | 496 ms (±5.79) | 3105 ms (±67.6) | 3353 ms (±92.8) | 930 ms (±45.2) | 1.45 × (1.30–1.61) **PrimeNG** | 0.23 × (0.21–0.26) **Infinite** | 0.21 × (0.19–0.24) **Infinite** | 0.77 × (0.68–0.86) **Infinite** |
| Ascending: main thread, all tasks (lower is better) | 728 ms (±13.3) | 1571 ms (±75.8) | 3309 ms (±32.3) | 3732 ms (±304) | 1104 ms (±45.9) | 0.46 × (0.45–0.51) **Infinite** | 0.22 × (0.21–0.22) **Infinite** | 0.20 × (0.17–0.21) **Infinite** | 0.66 × (0.63–0.70) **Infinite** |
| Descending: main thread, all tasks (lower is better) | 737 ms (±52.9) | 643 ms (±16.6) | 3379 ms (±73.9) | 3354 ms (±92.9) | 1079 ms (±66.0) | 1.15 × (1.04–1.26) **PrimeNG** | 0.22 × (0.20–0.24) **Infinite** | 0.22 × (0.20–0.24) **Infinite** | 0.68 × (0.59–0.75) **Infinite** |

## scroll-jump - 1,000,000 rows

Programmatic jumps to 10 far-away scroll positions (like dragging the scrollbar thumb). Measured from setting scrollTop to the end of the first frame committed with the first and last visible rows showing the right content, at the right position.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Jump to rows painted (median of jumps) (lower is better) | 43.7 ms (±1.21) | 52.6 ms (±1.35) | 34.6 ms (±0.82) | 29.6 ms (±0.61) | 23.0 ms (±0.54) | 0.83 × (0.80–0.86) **Infinite** | 1.26 × (1.20–1.31) **AG Grid** | 1.48 × (1.42–1.54) **TanStack** | 1.90 × (1.82–1.98) **NG-ZORRO** |
| Jump to rows painted (worst jump) (lower is better) | 82.4 ms (±19.8) | 72.5 ms (±2.39) | 66.0 ms (±1.90) | 66.9 ms (±2.26) | 32.3 ms (±3.24) | 1.14 × (0.79–1.49) ≈ | 1.25 × (0.87–1.64) ≈ | 1.23 × (0.86–1.61) ≈ | 2.56 × (1.76–3.35) **NG-ZORRO** |
| Jump to settled (median of jumps) (lower is better) | 43.7 ms (±1.21) | 52.6 ms (±1.35) | 34.6 ms (±0.82) | 29.6 ms (±0.61) | 23.0 ms (±0.54) | 0.83 × (0.80–0.86) **Infinite** | 1.26 × (1.20–1.31) **AG Grid** | 1.48 × (1.42–1.54) **TanStack** | 1.90 × (1.82–1.98) **NG-ZORRO** |
| Main thread, all tasks (all jumps) (lower is better) | 569 ms (±6.40) | 644 ms (±10.7) | 578 ms (±4.93) | 617 ms (±5.22) | 360 ms (±6.21) | 0.88 × (0.86–0.90) **Infinite** | 0.98 × (0.97–1.00) ≈ | 0.92 × (0.91–0.94) **Infinite** | 1.58 × (1.54–1.63) **NG-ZORRO** |

## scroll-vertical - 1,000,000 rows

Wheel-scroll down 24000px at 8000px/s (Input.synthesizeScrollGesture - real input pipeline, same gesture for every grid). Frame outcomes come from Chrome's compositor (PipelineReporter): "partial" = frame shown without the main thread's update, "dropped" = no new frame. rAF frame intervals and Long Animation Frames come from the page.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Frames fully presented (higher is better) | 72.9 % (±5.39) | 51.1 % (±1.86) | 49.4 % (±0.21) | 49.7 % (±0.22) | 61.7 % (±6.02) | 1.43 × (1.29–1.58) **Infinite** | 1.47 × (1.33–1.59) **Infinite** | 1.47 × (1.32–1.58) **Infinite** | 1.18 × (1.02–1.40) **Infinite** |
| Frames presented without main-thread update (lower is better) | 27.1 % (±5.54) | 48.9 % (±1.95) | 48.9 % (±0.25) | 48.9 % (±0.22) | 38.3 % (±5.88) | 0.55 × (0.43–0.70) **Infinite** | 0.55 × (0.44–0.70) **Infinite** | 0.55 × (0.44–0.70) **Infinite** | 0.71 × (0.50–0.96) **Infinite** |
| Frames dropped (lower is better) | 0.00 % (±0.30) | 0.00 % (±0.19) | 1.69 % (±0.45) | 1.40 % (±0.44) | 0.00 % (±0.25) | 0.00 (-0.43 to +0.67) ≈ | 0.00 × (0.00–0.39) **Infinite** | 0.00 × (0.00–0.48) **Infinite** | 0.00 (-0.56 to +0.67) ≈ |
| Main thread frame rate (rAF) (higher is better) | 35.7 fps (±4.17) | 35.7 fps (±1.76) | 58.4 fps (±0.51) | 58.7 fps (±0.51) | 59.0 fps (±0.70) | 1.00 × (0.85–1.14) ≈ | 0.61 × (0.52–0.68) **AG Grid** | 0.61 × (0.51–0.68) **TanStack** | 0.60 × (0.51–0.68) **NG-ZORRO** |
| p95 rAF frame interval (lower is better) | 50.0 ms (±0.05) | 50.0 ms (±0.05) | 16.8 ms (±0.00) | 16.8 ms (±0.05) | 16.8 ms (±0.04) | 1.00 × (1.00–1.00) ≈ | 2.98 × (2.98–2.98) **AG Grid** | 2.98 × (2.98–3.00) **TanStack** | 2.98 × (2.98–2.99) **NG-ZORRO** |
| Worst rAF frame interval (lower is better) | 133 ms (±7.50) | 100 ms (±14.9) | 33.4 ms (±9.09) | 66.8 ms (±29.8) | 33.4 ms (±37.2) | 1.33 × (1.00–1.50) ≈ | 3.99 × (2.67–4.49) **AG Grid** | 2.00 × (1.33–4.01) **TanStack** | 3.99 × (1.14–4.49) **NG-ZORRO** |
| rAF intervals > 25ms (lower is better) | 41.8 % (±18.1) | 40.9 % (±2.15) | 2.78 % (±0.65) | 1.10 % (±0.24) | 1.12 % (±0.72) | 1.02 × (0.71–1.76) ≈ | 15.1 × (10.5–32.6) **AG Grid** | 37.8 × (25.4–65.2) **TanStack** | 37.2 × (15.1–64.1) **NG-ZORRO** |
| Long animation frames: total blocking (lower is better) | 0.41 ms (±9.14) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±2.42) | 0.00 ms (±0.00) | +0.41 (0.00 to +21.1) ≈ | +0.41 (0.00 to +21.1) ≈ | +0.41 (-5.01 to +21.1) ≈ | +0.41 (0.00 to +21.1) ≈ |
| Main thread: layout (lower is better) | 86.4 ms (±2.52) | 186 ms (±3.89) | 527 ms (±9.01) | 107 ms (±3.97) | 235 ms (±4.78) | 0.46 × (0.45–0.49) **Infinite** | 0.16 × (0.16–0.17) **Infinite** | 0.81 × (0.77–0.86) **Infinite** | 0.37 × (0.35–0.39) **Infinite** |
| Main thread: style recalc (lower is better) | 298 ms (±14.0) | 240 ms (±6.26) | 180 ms (±5.07) | 55.8 ms (±3.05) | 312 ms (±9.52) | 1.24 × (1.16–1.32) **PrimeNG** | 1.66 × (1.54–1.77) **AG Grid** | 5.34 × (4.94–5.78) **TanStack** | 0.95 × (0.89–1.02) ≈ |
| Main thread: all tasks (lower is better) | 1909 ms (±37.6) | 1742 ms (±25.4) | 1999 ms (±44.7) | 1456 ms (±35.4) | 1852 ms (±36.2) | 1.10 × (1.07–1.14) **PrimeNG** | 0.95 × (0.92–1.00) **Infinite** | 1.31 × (1.27–1.37) **TanStack** | 1.03 × (0.99–1.06) ≈ |

## scroll-horizontal - 1,000,000 rows

Wheel-scroll right/left over all columns, 4 sweeps at 4000px/s (Input.synthesizeScrollGesture - real input pipeline, same gesture for every grid). Frame outcomes come from Chrome's compositor (PipelineReporter): "partial" = frame shown without the main thread's update, "dropped" = no new frame. rAF frame intervals and Long Animation Frames come from the page.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Frames fully presented (higher is better) | 88.5 % (±1.50) | 96.8 % (±0.32) | 80.7 % (±3.45) | 80.3 % (±4.96) | 81.9 % (±0.87) | 0.91 × (0.88–0.92) **PrimeNG** | 1.10 × (1.06–1.21) **Infinite** | 1.10 × (1.07–1.29) **Infinite** | 1.08 × (1.04–1.10) **Infinite** |
| Frames presented without main-thread update (lower is better) | 11.5 % (±1.50) | 3.23 % (±0.32) | 18.5 % (±3.19) | 19.0 % (±4.73) | 18.1 % (±0.87) | 3.56 × (3.26–4.56) **PrimeNG** | 0.62 × (0.45–0.78) **Infinite** | 0.60 × (0.38–0.76) **Infinite** | 0.64 × (0.57–0.80) **Infinite** |
| Frames dropped (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.74 % (±0.26) | 0.70 % (±0.57) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 (0.00 to 0.00) ≈ |
| Main thread frame rate (rAF) (higher is better) | 59.5 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 60.0 fps (±0.00) | 0.99 × (0.99–0.99) **PrimeNG** | 0.99 × (0.99–0.99) **AG Grid** | 0.99 × (0.99–0.99) **TanStack** | 0.99 × (0.99–0.99) **NG-ZORRO** |
| p95 rAF frame interval (lower is better) | 16.8 ms (±0.05) | 16.8 ms (±0.04) | 16.7 ms (±0.00) | 16.7 ms (±0.05) | 16.7 ms (±0.04) | 1.00 × (0.99–1.01) ≈ | 1.01 × (1.00–1.01) ≈ | 1.01 × (0.99–1.01) ≈ | 1.01 × (1.00–1.01) ≈ |
| Worst rAF frame interval (lower is better) | 33.3 ms (±0.07) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 16.8 ms (±0.00) | 1.98 × (1.98–1.99) **PrimeNG** | 1.98 × (1.98–1.99) **AG Grid** | 1.98 × (1.98–1.99) **TanStack** | 1.98 × (1.98–1.99) **NG-ZORRO** |
| rAF intervals > 25ms (lower is better) | 0.81 % (±0.01) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | +0.81 (+0.81 to +0.83) **PrimeNG** | +0.81 (+0.81 to +0.83) **AG Grid** | +0.81 (+0.81 to +0.83) **TanStack** | +0.81 (+0.81 to +0.83) **NG-ZORRO** |
| Long animation frames: total blocking (lower is better) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Main thread: layout (lower is better) | 12.4 ms (±0.21) | 0.00 ms (±0.00) | 87.5 ms (±3.60) | 57.1 ms (±6.50) | 0.00 ms (±0.00) | +12.4 (+12.1 to +12.6) **PrimeNG** | 0.14 × (0.13–0.15) **Infinite** | 0.22 × (0.17–0.22) **Infinite** | +12.4 (+12.1 to +12.6) **NG-ZORRO** |
| Main thread: style recalc (lower is better) | 31.6 ms (±0.81) | 0.00 ms (±0.00) | 45.9 ms (±1.47) | 18.0 ms (±0.22) | 4.14 ms (±0.25) | +31.6 (+31.1 to +32.8) **PrimeNG** | 0.69 × (0.65–0.72) **Infinite** | 1.76 × (1.73–1.86) **TanStack** | 7.65 × (7.01–8.15) **NG-ZORRO** |
| Main thread: all tasks (lower is better) | 444 ms (±7.79) | 304 ms (±15.5) | 584 ms (±14.4) | 588 ms (±18.5) | 247 ms (±8.50) | 1.46 × (1.36–1.54) **PrimeNG** | 0.76 × (0.73–0.79) **Infinite** | 0.75 × (0.71–0.77) **Infinite** | 1.80 × (1.72–1.88) **NG-ZORRO** |

## correctness-vertical - 1,000,000 rows

Same kind of vertical wheel gesture, faster (20000px/s). After every painted frame, samples points across the body and checks the cell there is the one that should be there for the current scroll position: "blank" = no cell, "wrong" = a cell for another row/column (stale content, or position lagging behind the scroll). This is the main thread's view of the frame; it reads layout, so it is never combined with the timing passes.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Blank samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 2.11 % (±0.99) | 1.97 % (±1.12) | 15.2 % (±0.75) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** |
| Wrong/stale samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Frames with any blank/wrong sample (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 10.5 % (±4.94) | 9.84 % (±5.62) | 87.5 % (±1.98) | 0.00 (0.00 to 0.00) ≈ | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** |
| Worst frame: correct samples (higher is better) | 100 % (±0.00) | 100 % (±0.00) | 80.0 % (±0.00) | 80.0 % (±0.00) | 0.00 % (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.25 × (1.25–1.25) **Infinite** | 1.25 × (1.25–1.25) **Infinite** | +100 (+100 to +100) **Infinite** |

## correctness-horizontal - 1,000,000 rows

Same kind of horizontal wheel gesture. After every painted frame, samples points across the body and checks the cell there is the one that should be there for the current scroll position: "blank" = no cell, "wrong" = a cell for another row/column (stale content, or position lagging behind the scroll). This is the main thread's view of the frame; it reads layout, so it is never combined with the timing passes.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Blank samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Wrong/stale samples (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Frames with any blank/wrong sample (lower is better) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 % (±0.00) | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ | 0.00 (0.00 to 0.00) ≈ |
| Worst frame: correct samples (higher is better) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 100 % (±0.00) | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ | 1.00 × (1.00–1.00) ≈ |

## visual-blank-vertical - 1,000,000 rows

Fast vertical wheel gesture (20000px/s) while recording what the compositor actually displays (CDP screencast). Each frame is checked for blank areas: vertical runs of the body with no text where rows should be. Unlike the correctness probe, this also catches the compositor scrolling ahead of the main thread. Screencast capture skips frames under load and adds overhead - compare the grids, not absolute numbers.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Captured frames with blank rows (lower is better) | 0.00 % (±0.00) | 93.2 % (±0.72) | 52.6 % (±3.88) | 52.2 % (±5.66) | 97.2 % (±1.36) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** |
| Blank body area (avg over frames) (lower is better) | 0.00 % (±0.00) | 88.2 % (±0.43) | 19.6 % (±2.39) | 20.8 % (±2.16) | 73.5 % (±2.56) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** |
| Worst frame: blank rows (lower is better) | 0.00 rows (±0.00) | 18.0 rows (±0.00) | 18.0 rows (±0.00) | 18.0 rows (±0.00) | 18.0 rows (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** | 0.00 × (0.00–0.00) **Infinite** |
| Captured frames (higher is better) | 61.0 (±0.84) | 74.0 (±2.61) | 39.0 (±1.14) | 46.0 (±1.14) | 72.0 (±0.84) | 0.82 × (0.81–0.90) **PrimeNG** | 1.56 × (1.52–1.65) **Infinite** | 1.33 × (1.30–1.39) **Infinite** | 0.85 × (0.82–0.86) **NG-ZORRO** |

## updates-low - 1,000,000 rows

Live updates, low frequency. The grid shows the rows in the order of the data. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 358 ms (±10.2) | 29.0 ms (±0.70) | 96.8 ms (±1.22) | 627 ms (±16.3) | 37.7 ms (±0.73) | 12.4 × (11.9–12.9) **PrimeNG** | 3.70 × (3.57–3.85) **AG Grid** | 0.57 × (0.55–0.60) **Infinite** | 9.52 × (9.18–9.90) **NG-ZORRO** |
| Update to rows painted (worst update) (lower is better) | 479 ms (±8.89) | 41.0 ms (±1.98) | 112 ms (±2.01) | 901 ms (±23.9) | 42.6 ms (±0.22) | 11.7 × (11.0–12.4) **PrimeNG** | 4.29 × (4.11–4.36) **AG Grid** | 0.53 × (0.51–0.54) **Infinite** | 11.2 × (10.9–11.4) **NG-ZORRO** |
| Update to settled (median of updates) (lower is better) | 358 ms (±10.2) | 29.0 ms (±0.70) | 96.8 ms (±1.22) | 627 ms (±16.3) | 37.7 ms (±0.73) | 12.4 × (11.9–12.9) **PrimeNG** | 3.70 × (3.57–3.85) **AG Grid** | 0.57 × (0.55–0.60) **Infinite** | 9.52 × (9.18–9.90) **NG-ZORRO** |
| Main thread: layout (all updates) (lower is better) | 3.04 ms (±0.27) | 26.4 ms (±1.02) | 3.88 ms (±0.37) | 5.06 ms (±0.52) | 9.23 ms (±1.09) | 0.12 × (0.10–0.12) **Infinite** | 0.79 × (0.67–0.95) **Infinite** | 0.60 × (0.46–0.65) **Infinite** | 0.33 × (0.25–0.35) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.21 ms (±0.02) | 13.1 ms (±0.64) | 2.08 ms (±0.22) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.02 × (0.02–0.02) **Infinite** | 0.10 × (0.10–0.13) **Infinite** | +0.21 (+0.20 to +0.24) **TanStack** | +0.21 (+0.20 to +0.24) **NG-ZORRO** |
| Main thread: all tasks (all updates) (lower is better) | 1876 ms (±32.1) | 258 ms (±3.88) | 676 ms (±2.68) | 3420 ms (±59.8) | 303 ms (±2.97) | 7.28 × (7.11–7.54) **PrimeNG** | 2.78 × (2.75–2.86) **AG Grid** | 0.55 × (0.54–0.57) **Infinite** | 6.20 × (6.12–6.41) **NG-ZORRO** |

## updates-low-sorted - 1,000,000 rows

Live updates, low frequency. The grid shows sorted by salary, highest first - the updates change the salaries, so rows move. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 674 ms (±36.1) | 1769 ms (±65.4) | 4062 ms (±149) | 5030 ms (±227) | 1402 ms (±44.0) | 0.38 × (0.35–0.40) **Infinite** | 0.17 × (0.15–0.18) **Infinite** | 0.13 × (0.12–0.15) **Infinite** | 0.48 × (0.44–0.50) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 787 ms (±67.2) | 1854 ms (±51.1) | 4139 ms (±166) | 5321 ms (±288) | 1470 ms (±45.9) | 0.42 × (0.39–0.49) **Infinite** | 0.19 × (0.18–0.22) **Infinite** | 0.15 × (0.13–0.17) **Infinite** | 0.54 × (0.49–0.62) **Infinite** |
| Update to settled (median of updates) (lower is better) | 674 ms (±36.1) | 1769 ms (±65.4) | 4062 ms (±149) | 5030 ms (±227) | 1402 ms (±44.0) | 0.38 × (0.35–0.40) **Infinite** | 0.17 × (0.15–0.18) **Infinite** | 0.13 × (0.12–0.15) **Infinite** | 0.48 × (0.44–0.50) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 13.8 ms (±1.49) | 31.3 ms (±14.3) | 21.2 ms (±1.08) | 16.4 ms (±14.5) | 17.0 ms (±0.29) | 0.44 × (0.23–0.50) **Infinite** | 0.65 × (0.55–0.74) **Infinite** | 0.84 × (0.29–1.04) ≈ | 0.81 × (0.68–0.93) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.41 ms (±0.04) | 29.4 ms (±8.92) | 0.12 ms (±0.01) | 0.00 ms (±0.00) | 9.45 ms (±0.40) | 0.01 × (0.01–0.02) **Infinite** | 3.38 × (2.69–3.59) **AG Grid** | +0.41 (+0.34 to +0.43) **TanStack** | 0.04 × (0.04–0.05) **Infinite** |
| Main thread: all tasks (all updates) (lower is better) | 3495 ms (±178) | 9216 ms (±290) | 20622 ms (±695) | 25794 ms (±1159) | 7477 ms (±183) | 0.38 × (0.34–0.40) **Infinite** | 0.17 × (0.15–0.18) **Infinite** | 0.14 × (0.12–0.14) **Infinite** | 0.47 × (0.42–0.49) **Infinite** |

## updates-low-filtered - 1,000,000 rows

Live updates, low frequency. The grid shows filtered to a salary of at least 115,000 (about half of the rows) - the updates change the salaries, so rows go in and out of the filter. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 309 ms (±13.0) | 89.8 ms (±0.56) | 350 ms (±12.7) | 1990 ms (±31.9) | 61.0 ms (±1.08) | 3.44 × (3.41–3.76) **PrimeNG** | 0.88 × (0.83–0.96) **Infinite** | 0.16 × (0.15–0.17) **Infinite** | 5.06 × (4.88–5.53) **NG-ZORRO** |
| Update to rows painted (worst update) (lower is better) | 432 ms (±11.9) | 139 ms (±1.31) | 395 ms (±10.9) | 2070 ms (±29.8) | 65.6 ms (±1.86) | 3.12 × (3.02–3.26) **PrimeNG** | 1.09 × (1.04–1.14) **AG Grid** | 0.21 × (0.20–0.22) **Infinite** | 6.59 × (6.26–6.89) **NG-ZORRO** |
| Update to settled (median of updates) (lower is better) | 320 ms (±8.54) | 98.9 ms (±1.17) | 350 ms (±12.7) | 1990 ms (±31.9) | 61.0 ms (±1.08) | 3.23 × (3.16–3.41) **PrimeNG** | 0.91 × (0.86–0.96) **Infinite** | 0.16 × (0.16–0.17) **Infinite** | 5.24 × (5.05–5.53) **NG-ZORRO** |
| Main thread: layout (all updates) (lower is better) | 5.03 ms (±0.35) | 34.9 ms (±1.16) | 6.78 ms (±1.35) | 6.25 ms (±0.74) | 8.73 ms (±0.45) | 0.14 × (0.13–0.15) **Infinite** | 0.74 × (0.52–0.78) **Infinite** | 0.80 × (0.64–0.89) **Infinite** | 0.58 × (0.48–0.60) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.45 ms (±0.04) | 24.7 ms (±1.22) | 0.66 ms (±0.07) | 0.70 ms (±0.06) | 0.50 ms (±0.05) | 0.02 × (0.02–0.02) **Infinite** | 0.68 × (0.55–0.79) **Infinite** | 0.64 × (0.57–0.75) **Infinite** | 0.89 × (0.80–1.10) ≈ |
| Main thread: all tasks (all updates) (lower is better) | 1672 ms (±75.7) | 608 ms (±4.74) | 1938 ms (±58.0) | 8886 ms (±116) | 546 ms (±57.5) | 2.75 × (2.73–3.03) **PrimeNG** | 0.86 × (0.82–0.95) **Infinite** | 0.19 × (0.18–0.21) **Infinite** | 3.06 × (3.02–3.95) **NG-ZORRO** |

## updates-low-grouped - 1,000,000 rows

Live updates, low frequency. The grid shows grouped by department (10 collapsed groups), with the sum of the salaries of each group - the updates change the salaries, so the sums change. 5 updates of 1,000 random rows each, one at a time: each update is sent 500 ms after the previous one is painted. An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. Measured from sending the update to the end of the first frame committed with the viewport showing it (the right rows, with the new values, in the right order).

| Metric | Infinite median (sd) | TanStack median (sd) | Infinite vs TanStack |
|---|---:|---:|---:|
| Update to rows painted (median of updates) (lower is better) | 1171 ms (±47.7) | 2052 ms (±46.9) | 0.57 × (0.53–0.59) **Infinite** |
| Update to rows painted (worst update) (lower is better) | 1405 ms (±58.2) | 2539 ms (±116) | 0.55 × (0.52–0.59) **Infinite** |
| Update to settled (median of updates) (lower is better) | 1171 ms (±47.7) | 2052 ms (±46.9) | 0.57 × (0.53–0.59) **Infinite** |
| Main thread: layout (all updates) (lower is better) | 1.62 ms (±0.16) | 2.90 ms (±0.27) | 0.56 × (0.51–0.71) **Infinite** |
| Main thread: style recalc (all updates) (lower is better) | 0.49 ms (±0.06) | 0.00 ms (±0.00) | +0.49 (+0.40 to +0.54) **TanStack** |
| Main thread: all tasks (all updates) (lower is better) | 6075 ms (±248) | 11528 ms (±222) | 0.53 × (0.49–0.55) **Infinite** |

## updates-high - 1,000,000 rows

Live updates, high frequency. The grid shows the rows in the order of the data. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 534 ms (±105) | 49.7 ms (±8.55) | 113 ms (±24.4) | 1073 ms (±128) | 61.7 ms (±6.82) | 10.7 × (7.70–15.6) **PrimeNG** | 4.72 × (3.06–5.85) **AG Grid** | 0.50 × (0.36–0.65) **Infinite** | 8.65 × (6.20–11.3) **NG-ZORRO** |
| Update delay, p95 (lower is better) | 387 ms (±18.6) | 29.6 ms (±2.48) | 99.3 ms (±4.05) | 874 ms (±93.6) | 59.5 ms (±2.60) | 13.1 × (11.3–14.2) **PrimeNG** | 3.90 × (3.63–4.23) **AG Grid** | 0.44 × (0.42–0.57) **Infinite** | 6.51 × (6.24–7.09) **NG-ZORRO** |
| Frames committed per second (higher is better) | 2.66 fps (±0.13) | 32.2 fps (±0.16) | 9.30 fps (±0.39) | 1.39 fps (±0.04) | 28.0 fps (±0.31) | 0.08 × (0.07–0.09) **PrimeNG** | 0.29 × (0.26–0.30) **AG Grid** | 1.92 × (1.73–1.99) **Infinite** | 0.10 × (0.09–0.10) **NG-ZORRO** |
| Gap between frames, p95 (lower is better) | 503 ms (±12.3) | 44.2 ms (±3.24) | 149 ms (±22.1) | 1022 ms (±77.8) | 50.5 ms (±6.29) | 11.4 × (10.6–13.1) **PrimeNG** | 3.37 × (2.97–4.49) **AG Grid** | 0.49 × (0.47–0.58) **Infinite** | 9.95 × (9.07–13.0) **NG-ZORRO** |
| Longest gap between frames (lower is better) | 534 ms (±16.3) | 60.2 ms (±0.96) | 222 ms (±4.67) | 1066 ms (±83.4) | 142 ms (±15.4) | 8.87 × (8.65–9.34) **PrimeNG** | 2.40 × (2.32–2.53) **AG Grid** | 0.50 × (0.47–0.59) **Infinite** | 3.75 × (3.10–4.10) **NG-ZORRO** |
| Long tasks: total blocking time (lower is better) | 3656 ms (±113) | 0.00 ms (±0.00) | 2129 ms (±80.9) | 4660 ms (±138) | 153 ms (±12.3) | +3656 (+3517 to +3782) **PrimeNG** | 1.72 × (1.65–1.85) **AG Grid** | 0.78 × (0.75–0.83) **Infinite** | 23.8 × (20.6–25.2) **NG-ZORRO** |
| Main thread: layout (lower is better) | 6.00 ms (±0.55) | 631 ms (±8.13) | 23.7 ms (±0.85) | 6.34 ms (±0.32) | 193 ms (±7.69) | 0.01 × (0.01–0.01) **Infinite** | 0.25 × (0.24–0.29) **Infinite** | 0.95 × (0.85–1.10) ≈ | 0.03 × (0.03–0.04) **Infinite** |
| Main thread: style recalc (lower is better) | 0.30 ms (±0.01) | 298 ms (±13.6) | 11.7 ms (±0.48) | 0.00 ms (±0.00) | 0.00 ms (±0.00) | 0.00 × (0.00–0.00) **Infinite** | 0.03 × (0.02–0.03) **Infinite** | +0.30 (+0.29 to +0.31) **TanStack** | +0.30 (+0.29 to +0.31) **NG-ZORRO** |
| Main thread: all tasks (lower is better) | 4516 ms (±105) | 4026 ms (±8.62) | 4093 ms (±24.5) | 5054 ms (±121) | 4039 ms (±6.69) | 1.12 × (1.08–1.15) **PrimeNG** | 1.10 × (1.07–1.14) **AG Grid** | 0.89 × (0.86–0.94) **Infinite** | 1.12 × (1.08–1.15) **NG-ZORRO** |

## updates-high-sorted - 1,000,000 rows

Live updates, high frequency. The grid shows sorted by salary, highest first - the updates change the salaries, so rows move. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 1255 ms (±229) | 3584 ms (±181) | 4773 ms (±1993) | 6365 ms (±459) | 2176 ms (±187) | 0.35 × (0.23–0.38) **Infinite** | 0.26 × (0.11–0.28) **Infinite** | 0.20 × (0.13–0.21) **Infinite** | 0.58 × (0.38–0.69) **Infinite** |
| Update delay, p95 (lower is better) | 774 ms (±68.3) | 1912 ms (±69.0) | 3839 ms (±52.4) | 5053 ms (±156) | 1469 ms (±45.7) | 0.40 × (0.33–0.44) **Infinite** | 0.20 × (0.16–0.21) **Infinite** | 0.15 × (0.12–0.16) **Infinite** | 0.53 × (0.43–0.56) **Infinite** |
| Frames committed per second (higher is better) | 1.33 fps (±0.06) | 0.53 fps (±0.01) | 0.12 fps (±0.03) | 0.19 fps (±0.01) | 0.65 fps (±0.02) | 2.51 × (2.36–2.68) **Infinite** | 11.4 × (7.94–12.1) **Infinite** | 6.87 × (6.46–7.49) **Infinite** | 2.04 × (1.90–2.18) **Infinite** |
| Gap between frames, p95 (lower is better) | 916 ms (±32.0) | 2015 ms (±58.9) | 8561 ms (±466) | 5284 ms (±317) | 1592 ms (±41.6) | 0.45 × (0.43–0.48) **Infinite** | 0.11 × (0.10–0.12) **Infinite** | 0.17 × (0.16–0.18) **Infinite** | 0.58 × (0.55–0.61) **Infinite** |
| Longest gap between frames (lower is better) | 956 ms (±41.2) | 2029 ms (±64.2) | 8561 ms (±372) | 5296 ms (±327) | 1599 ms (±39.9) | 0.47 × (0.46–0.51) **Infinite** | 0.11 × (0.11–0.12) **Infinite** | 0.18 × (0.16–0.20) **Infinite** | 0.60 × (0.58–0.65) **Infinite** |
| Long tasks: total blocking time (lower is better) | 4661 ms (±196) | 7235 ms (±182) | 8653 ms (±1961) | 10219 ms (±459) | 5892 ms (±187) | 0.64 × (0.58–0.66) **Infinite** | 0.54 × (0.36–0.55) **Infinite** | 0.46 × (0.41–0.47) **Infinite** | 0.79 × (0.73–0.84) **Infinite** |
| Main thread: layout (lower is better) | 15.7 ms (±4.37) | 61.8 ms (±19.5) | 10.0 ms (±6.40) | 7.68 ms (±1.05) | 18.6 ms (±0.41) | 0.25 × (0.20–0.46) **Infinite** | 1.57 × (0.70–2.50) ≈ | 2.05 × (1.86–3.26) **TanStack** | 0.85 × (0.78–1.35) ≈ |
| Main thread: style recalc (lower is better) | 0.34 ms (±0.02) | 31.1 ms (±6.94) | 0.03 ms (±0.02) | 0.00 ms (±0.00) | 10.5 ms (±0.71) | 0.01 × (0.01–0.02) **Infinite** | 12.3 × (6.37–16.0) **AG Grid** | +0.34 (+0.33 to +0.36) **TanStack** | 0.03 × (0.03–0.04) **Infinite** |
| Main thread: all tasks (lower is better) | 5241 ms (±230) | 7565 ms (±182) | 8757 ms (±1991) | 10346 ms (±459) | 6158 ms (±187) | 0.69 × (0.63–0.71) **Infinite** | 0.60 × (0.40–0.62) **Infinite** | 0.51 × (0.46–0.53) **Infinite** | 0.85 × (0.78–0.90) **Infinite** |

## updates-high-filtered - 1,000,000 rows

Live updates, high frequency. The grid shows filtered to a salary of at least 115,000 (about half of the rows) - the updates change the salaries, so rows go in and out of the filter. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | Infinite median (sd) | PrimeNG median (sd) | AG Grid median (sd) | TanStack median (sd) | NG-ZORRO median (sd) | Infinite vs PrimeNG | Infinite vs AG Grid | Infinite vs TanStack | Infinite vs NG-ZORRO |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 609 ms (±103) | 124 ms (±69.7) | 584 ms (±95.3) | 2973 ms (±52.8) | 75.6 ms (±14.6) | 4.90 × (2.31–6.71) **PrimeNG** | 1.04 × (0.97–1.55) ≈ | 0.20 × (0.20–0.28) **Infinite** | 8.06 × (5.67–11.0) **NG-ZORRO** |
| Update delay, p95 (lower is better) | 388 ms (±15.7) | 91.4 ms (±1.71) | 343 ms (±16.6) | 1923 ms (±22.5) | 57.5 ms (±0.54) | 4.24 × (4.13–4.58) **PrimeNG** | 1.13 × (1.06–1.22) **AG Grid** | 0.20 × (0.20–0.22) **Infinite** | 6.74 × (6.57–7.27) **NG-ZORRO** |
| Frames committed per second (higher is better) | 2.40 fps (±0.04) | 10.5 fps (±0.14) | 2.60 fps (±0.11) | 0.58 fps (±0.00) | 16.8 fps (±0.06) | 0.23 × (0.22–0.24) **PrimeNG** | 0.92 × (0.89–1.00) **AG Grid** | 4.17 × (4.13–4.33) **Infinite** | 0.14 × (0.14–0.15) **NG-ZORRO** |
| Gap between frames, p95 (lower is better) | 526 ms (±10.7) | 112 ms (±8.73) | 587 ms (±37.6) | 2056 ms (±22.5) | 69.4 ms (±1.91) | 4.71 × (4.07–4.91) **PrimeNG** | 0.90 × (0.80–0.93) **Infinite** | 0.26 × (0.25–0.26) **Infinite** | 7.58 × (7.31–7.84) **NG-ZORRO** |
| Longest gap between frames (lower is better) | 552 ms (±31.1) | 170 ms (±4.53) | 874 ms (±37.4) | 2069 ms (±23.3) | 113 ms (±2.06) | 3.25 × (3.15–3.63) **PrimeNG** | 0.63 × (0.59–0.70) **Infinite** | 0.27 × (0.26–0.30) **Infinite** | 4.90 × (4.70–5.46) **NG-ZORRO** |
| Long tasks: total blocking time (lower is better) | 3787 ms (±69.9) | 1176 ms (±43.0) | 3911 ms (±87.7) | 6695 ms (±55.2) | 236 ms (±12.3) | 3.22 × (3.03–3.35) **PrimeNG** | 0.97 × (0.95–1.01) ≈ | 0.57 × (0.56–0.59) **Infinite** | 16.0 × (15.3–17.0) **NG-ZORRO** |
| Main thread: layout (lower is better) | 11.0 ms (±0.59) | 252 ms (±8.45) | 14.2 ms (±0.79) | 5.22 ms (±0.33) | 114 ms (±3.20) | 0.04 × (0.04–0.05) **Infinite** | 0.77 × (0.71–0.85) **Infinite** | 2.11 × (1.86–2.27) **TanStack** | 0.10 × (0.09–0.10) **Infinite** |
| Main thread: style recalc (lower is better) | 0.81 ms (±0.05) | 137 ms (±3.78) | 1.35 ms (±0.31) | 0.59 ms (±0.07) | 2.03 ms (±0.09) | 0.01 × (0.01–0.01) **Infinite** | 0.60 × (0.41–0.65) **Infinite** | 1.39 × (1.16–1.57) **TanStack** | 0.40 × (0.37–0.44) **Infinite** |
| Main thread: all tasks (lower is better) | 4594 ms (±102) | 4118 ms (±103) | 4566 ms (±95.7) | 6954 ms (±52.8) | 4053 ms (±14.5) | 1.12 × (1.06–1.17) **PrimeNG** | 1.01 × (1.00–1.06) ≈ | 0.66 × (0.65–0.69) **Infinite** | 1.13 × (1.12–1.19) **NG-ZORRO** |

## updates-high-grouped - 1,000,000 rows

Live updates, high frequency. The grid shows grouped by department (10 collapsed groups), with the sum of the salaries of each group - the updates change the salaries, so the sums change. A feed of 50 updates a second, of 100 random rows each, for 4 s (200 updates). An update changes salary, bonus, hours, score (by up to ±1%) in new copies of the rows: random rows, plus all the rows in the viewport, so that every update changes what is on screen. Every grid gets the same updates, through the API it documents for changing rows. The page hands the grid the updates once per animation frame: all the ones that arrived since the previous frame, as one update - so a grid that keeps the main thread busy gets them later, and more at once. "Lag at the end" = from the arrival of the last update to the end of the first frame committed with the viewport showing it. "Update delay" = from the arrival of an update to the frame that hands it to the grid. Frames, gaps and blocking time come from the trace, from the first update until the last one is painted: the frames the main thread committed, and the part over 50 ms of every task.

| Metric | Infinite median (sd) | TanStack median (sd) | Infinite vs TanStack |
|---|---:|---:|---:|
| Lag at the end: last update to painted (lower is better) | 2145 ms (±466) | 2490 ms (±39.5) | 0.86 × (0.51–0.98) **Infinite** |
| Update delay, p95 (lower is better) | 1234 ms (±63.4) | 2201 ms (±56.6) | 0.56 × (0.51–0.59) **Infinite** |
| Frames committed per second (higher is better) | 0.79 fps (±0.03) | 0.46 fps (±0.00) | 1.71 × (1.65–1.81) **Infinite** |
| Gap between frames, p95 (lower is better) | 1376 ms (±61.7) | 2389 ms (±49.7) | 0.58 × (0.54–0.61) **Infinite** |
| Longest gap between frames (lower is better) | 1404 ms (±56.4) | 2427 ms (±56.2) | 0.58 × (0.54–0.60) **Infinite** |
| Long tasks: total blocking time (lower is better) | 5788 ms (±438) | 6304 ms (±40.7) | 0.92 × (0.79–0.96) **Infinite** |
| Main thread: layout (lower is better) | 1.29 ms (±0.10) | 1.41 ms (±0.10) | 0.92 × (0.79–1.06) ≈ |
| Main thread: style recalc (lower is better) | 0.31 ms (±0.04) | 0.00 ms (±0.00) | +0.31 (+0.25 to +0.35) **TanStack** |
| Main thread: all tasks (lower is better) | 6307 ms (±564) | 6471 ms (±39.5) | 0.97 × (0.81–1.04) ≈ |

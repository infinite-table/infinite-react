---
title: Faster live updates, unsorting, and string sorting at 1,000,000 rows
description: Infinite Table 12.2.1 cuts 1M-row live updates by up to 6x, unsorting by 8x, mount memory by 16%, plain string sorting by a third, and valueGetter sorting by 2-12x. Here is what changed and how it measured.
date: 2026-12-30
author: radu
tags: performance, benchmark, sorting
---

<ReleaseLink version="12.2.1">Infinite Table 12.2.1</ReleaseLink> ships a set of DataSource and sorting optimizations across React, Vue, and Angular. There are no API changes and the rendered output and sort order stay identical — the grid simply stops repeating work it already did.

The short version, measured at **1,000,000 rows × 20 columns** in headless Chromium:

- **Live updates:** `335 ms → 57 ms` (**5.9× faster**) on unsorted rows, `577 ms → 314 ms` sorted, `303 ms → 129 ms` filtered, and `1,051 ms → 678 ms` grouped; high-frequency feed p95 update delay drops `430 ms → 47 ms` (**9.1× lower**).
- **Unsorting:** `435 ms → 54 ms` (**8× faster**).
- **Mount & retained memory:** `539 ms → 439 ms` (**−19%**), retained memory after mount `90.4 MB → 75.5 MB` (**−16%**).
- **Plain string sorting:** **33–45% faster** across React, Vue, and Angular — flipping from slower than TanStack Table (`1.22–1.35×`) to faster across all three frameworks (`0.76–0.83×`) and **2.9–3.4× faster than AG Grid**.
- **`valueGetter` string sorting:** **~2× faster** in the browser on a simple `toLowerCase()` getter (virtually identical to plain field sorting), up to **12.8× faster** on an `Intl`-formatted getter, and **7.6× faster** on tree grids.

## 1. Live updates, unsorting, and mount

Two things were dominating non-sorting work at a million rows:

1. **Full rebuilds on update-only batches.** A batch of `updateData` / `updateDataArray` calls that only modified existing rows still cleared and rebuilt the entire row index and allocated a fresh `rowInfo` object for every row. Now the index is updated in place for only the rows that changed, and unchanged rows keep their `rowInfo` objects when displayed in data order. Inserts, removals, primary-key changes, and duplicate keys fall back to the full rebuild as before.
2. **Eager primary-key indexing and discarded unsorted rows.** Clearing a sort on flat data rebuilt all 1,000,000 `rowInfo` objects from scratch, and every load or sort eagerly populated `idToIndexMap` even if nothing ever looked up a row by primary key. Now the flat unsorted `rowInfo` array is cached while a sort is active (and invalidated on any data, filter, selection, disabled-state, `primaryKey`, or reducer change), and `idToIndexMap` is populated lazily on the first lookup.

Measured in the same-machine 1M-row build comparison (medians of 10 runs per build on the same GitHub Actions runner):

| 1,000,000 rows | 12.2.0 | 12.2.1 | Ratio |
|---|---:|---:|---:|
| Live update to painted (unsorted) | 335 ms | **57 ms** | **×0.17** |
| Live update to painted (sorted) | 577 ms | **314 ms** | **×0.54** |
| Live update to painted (filtered) | 303 ms | **129 ms** | **×0.43** |
| Live update to painted (grouped) | 1,051 ms | **678 ms** | **×0.64** |
| High-frequency feed: p95 delay (unsorted) | 430 ms | **47 ms** | **×0.11** |
| High-frequency feed: p95 delay (sorted) | 745 ms | **331 ms** | **×0.44** |
| High-frequency feed: p95 delay (filtered) | 331 ms | **158 ms** | **×0.48** |
| High-frequency feed: p95 delay (grouped) | 1,354 ms | **729 ms** | **×0.54** |
| Unsort | 435 ms | **54 ms** | **×0.12** |
| Mount | 539 ms | **439 ms** | **×0.81** |
| Memory retained after mount | 90.4 MB | **75.5 MB** | **×0.84** |

### Trade-offs to know

- **Memory while sorted:** keeping the unsorted `rowInfo` array raises retained memory while a sort is active from ~95 MB to ~138 MB at 1M rows; it drops back when the sort is removed.
- **First primary-key lookup:** the first `getIndexByPrimaryKey` call after a load or sort pays to build the map lazily.
- **Stable `rowInfo` references:** unchanged rows keep the same `rowInfo` object across an update-only batch. In React, `repaintCellsKey` now forces memoized cells to repaint even when `rowInfo` stays the same.

## 2. Sorting: read once, sort indexes, carry forward on flip

When sorting 1,000,000 rows with a comparator, `Array.prototype.sort` makes roughly 20 million comparisons. Reading a `valueGetter` — or even repeatedly looking up and coercing a plain string property — inside the comparator multiplied that cost ~30–40× per row.

In `12.2.1`, `multisort` changes four things:

- **Read-once `valueGetter` sorting with lazy secondary levels.** The primary `valueGetter` (or `groupBy` function field) is evaluated once per row into a dense array before sorting row indexes, with a single-column fast path that avoids the inner multi-sort loop. Any secondary `valueGetter`, string, or date tie-breaker is computed and cached lazily only when rows tie — so sorting by `[uniqueColumn, expensiveGetter]` calls `expensiveGetter` **0 times**.
- **Read-once plain `string` sort (`>= 1,000` rows) with `Uint32Array` indexes.** Plain string columns pre-read and coerce values once into a dense `string[]`, resolve the string comparator once, and sort `Uint32Array` indexes whenever all active sort levels are strict weak orderings (`string` / `date`). That also speeds up live updates on string-grouped grids (`updates-*-grouped`).
- **Carry-forward caching on direction flips (`asc` → `desc`).** Reversing an already-sorted column walks adjacent pairs `(i - 1, i)` to preserve tie order; carrying the previous row's value forward cuts value reads in half (1× per row instead of 2×) and adds a single-level fast path.
- **Tree grids (`sortTreeLevels`).** Each level of a tree now goes through the same numeric fast path and read-once value sort instead of calling `valueGetter` on every comparison.

### 1,000,000-row sorting results across React, Vue, and Angular

Measured on GitHub Actions (`ubuntu-24.04`, headless Chromium, 5 measured runs + 1 warmup) in our [React](https://github.com/infinite-table/react-datagrid-performance-comparison), [Vue](https://github.com/infinite-table/vue-datagrid-performance-comparison), and [Angular](https://github.com/infinite-table/angular-datagrid-performance-comparison) benchmark suites. Because separate CI runs can land on different runner CPUs, the `Inf / TanStack` and `Inf / AG Grid` ratios (`< 1.00×` means Infinite Table is faster) normalize for runner speed:

| Framework | Plain string sort (`asc`) | `Inf / TanStack` | `Inf / AG Grid` | `valueGetter` string sort (`asc`) | `valueGetter` flip (`desc`) |
|---|---:|---:|---:|---:|---:|
| **React** | 2,057 ms → **1,143 ms** | 1.30× → **0.76×** | 0.55× → **0.30×** | **1,218 ms** (`0.76×` TS · `0.26×` AG) | **889 ms** (`0.54×` TS · `0.19×` AG) |
| **Vue** | 2,085 ms → **1,221 ms** | 1.35× → **0.83×** | 0.44× → **0.29×** | **1,226 ms** (`0.82×` TS · `0.24×` AG) | **795 ms** (`0.52×` TS · `0.16×` AG) |
| **Angular** | 1,790 ms → **1,055 ms** | 1.22× → **0.82×** | 0.50× → **0.35×** | **1,051 ms** (`0.81×` TS · `0.31×` AG) | **677 ms** (`0.52×` TS · `0.20×` AG) |

Same-runner A/B checks (300k rows, `12.2.0` vs the new sort path on the exact same CPU) confirmed **−45% to −55%** on `valueGetter` ascending sorts and **−16.5% to −29.6%** on plain string ascending sorts across all three frameworks. In Node microbenchmarks with an `Intl`-formatted getter, 100k-row sorting drops from `1,260 ms → 98 ms` (**12.8×**), direction flips drop `95.6 ms → 54.5 ms` (**1.75×**), and 50.5k-row tree sorting drops `216 ms → 28.5 ms` (**7.6×**).

## Keeping the gains

Alongside the runtime changes, we added two pieces of benchmark automation so regressions don't sneak back in:

- An in-repo **Benchmark check** workflow that compares two builds on the same runner every night (and on any PR with the `benchmark` label), failing if a metric regresses by more than 10%.
- First-class `INFINITE_REF` and `baseline_ref` support in the React, Vue, and Angular benchmark repositories so any branch or commit can be benchmarked against competitors or A/B-tested on the same runner without hardcoding versions.

Update with `npm install @infinite-table/infinite-react@12.2.1` (or `infinite-vue` / `infinite-angular`).

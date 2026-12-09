# Spec 005 — World Streaming, Chunk Rendering & Viewport Culling

Status: DRAFT → approved-by-goal (user GOAL 2026-11-16: global performance
optimization; explicit authorization to touch protected paths for this scope).
Risk: HIGH (timers/production/realtime-adjacent). Verification: HIGH matrix.

## Measured problem (production evidence, see scratch/perf/BASELINE-MEASUREMENTS.md)

1. **#1 bottleneck — full-App React re-render storms.** Each App re-render
   costs ~230–330ms in the deployed production build (bundle line 437/439 =
   App render body/effects dominate the CPU profile; drawImage is only
   ~0.9%). Triggers measured live: `arcadeState` set unconditionally every 2s
   (App.tsx:3767), `chatHistory` new array every 2.5s poll (10699) and
   onSnapshot, `privateMessages` new array every 4s (13733), `placedBuildings`
   structural changes bypassing the 1200ms throttle (19674). Live tab: 77
   long tasks / 45s = 43% of wall time blocked. Aged headless repro: 12.4%.
2. **Per-frame gameLoop costs that scale with total world size, not viewport:**
   trebuchet loop over ALL buildings every frame (17871), mortar loop (18137),
   full `{...b}` spread of every building per 250ms tick (19125), full-array
   filters per tick.
3. **Render-side scaling gaps:** cached virtual-tree list iterated fully every
   frame (14657–14678); sector buckets rebuilt O(N) on any array identity
   change (combat churn); no chunk-granular structure; no diagnostics.
4. **Production writer duplication:** gameLoop writes `workState:'finished'`
   keeping `workEndTime` (19262); 1s growth loop writes `finished' +
   workEndTime: deleteField()` per building unbatched (23188). Convergent
   shape required for idempotency (constitution III).

## Non-problems (hypotheses disproven by measurement — keep documented)

- Chunk pre-rendered textures via OffscreenCanvas: **DISPROVEN by memory
  math** — a 50×50-tile chunk at zoom 0.5 needs a 6400×3200px texture
  (~82MB GPU RAM per chunk); even 16×16 chunks cost ~8MB each × ~12 visible
  = ~96MB. Canvas 2D at this tile size (256×128) draws sparse sprites faster
  than compositing cached textures. Terrain is already a cached pattern fill
  (14351–14381). Re-evaluate only if TILE_W/H shrink.
- "Culling doesn't exist": it does (sector buckets + screen cull + LOD gates);
  the gaps are tree-list iteration, bucket rebuild churn, and React, not the
  culling math itself.
- Network/pocketbase latency: ruled out (long tasks don't correlate with
  fetches; wrapper already coalesces with 250ms cooldown).

## Architecture (4 independent responsibilities, unchanged ownership)

1. **World state storage** — stays exactly as is: PocketBase snapshots +
   refs (`placedBuildingsRef`, `mapResourcesRef`, `droppedItemsRef`). The
   chunk index is a **derived cache** (INV-STATE-03), invalidated by layout
   version + cheap hash auto-heal; never a second source of truth.
2. **Game simulation** — stays in gameLoop; completion stays visibility-
   independent (already true; add regression test).
3. **Rendering** — draw() consumes the chunk index: visible chunks only,
   3-tier LOD, chunk-culled tree iteration.
4. **Visual resource loading** — chunk-priority preload via existing
   `enqueueImagePreload`; adjacent-chunk ring = prepare-ahead.

## Work slices (each independently verifiable, rollback = git)

- **S1 diagnostics** (LOW risk): `window.__PERF__` + `perfDiagnostics` module:
  FPS (avg/p95/worst), long tasks, drawn-object count, visible/materialized
  chunk counts, active animation count, canvas-op estimate, React flush
  counters (exact App render counter), chunk-grid overlay toggle (F9,
  `?perf=1`). Never enabled by default; zero cost when disabled.
- **S6 re-render guards** (MEDIUM): arcadeState shallow-equal guard; chat/PM
  poll identity guards (return `prev` when unchanged). Behavior-neutral: same
  values rendered, fewer renders. Target: eliminate the 2s/2.5s/4s storm.
- **S2 chunk manager** (MEDIUM): `src/game/world/chunkManager.js` —
  CHUNK_SIZE=50 (viewport 47×32 tiles at zoom 0.5 → 2–3×2–3 visible chunks;
  exact isometric chunk AABB from rhombus corners); buildingsByChunk /
  resourcesByChunk / treesByChunk (LRU materialized from forest mask,
  suppression semantics preserved) / dirtyChunks / visibleChunks; layout
  version + allocation-free hash auto-heal every 500ms; draw path consumes
  visible chunks (tree iteration proportional to viewport); boundary rule:
  chunk = floor(x/50), floor(y/50) — no duplicates possible.
- **S3 LOD tiers** (MEDIUM, visual-behavior): CLOSE zoom>=0.9 = unchanged
  full fidelity; MEDIUM 0.55–0.9 = static animation frames, static coin,
  spinner→static dot, no shadowBlur; FAR <0.55 = sprites only, no overlays
  (existing gates), skip tree iteration beyond screen bounds, skip hover
  extras. Default zoom 1.0 unchanged.
- **S4 gameLoop gating** (HIGH): trebuchet/mortar per-frame loops → 250ms
  tick (fire timing still uses absolute timestamps — no behavior change);
  copy-on-write in the 19125 pass (spread only mutated buildings); structural
  flush throttle 250ms for completion-burst re-renders (combat hp via direct
  setPlacedBuildings at 18009 stays immediate).
- **S5 production writer convergence** (HIGH): the finished-transition write
  becomes `{workState:'finished', workEndTime: deleteField()}` in both
  writers so persisted shape converges regardless of writer; growth loop
  remains as backstop. No reward timing change (rewards grant at collect;
  collect fence unchanged).
- **S7 chunk-priority preload** (MEDIUM): image preload ordered
  visible-chunk → adjacent ring → rest, dedup via existing signature cache.

## Invariants to hold (from specs/_baseline/15-invariants.md)

INV-TIME-02 (absolute end timestamps), INV-TIME-05 (reload replay),
INV-TIME-08 (idempotent completion), INV-STATE-01/03 (one owner; caches not
authority), INV-RT-01/02 (subscriptions once, cleanup), INV-GAME-01 (no
balance change), INV-GAME-03 (App.tsx stays orchestration root — extraction
of focused modules only), INV-PB-01..04 (record compatibility).

## Verification

Per-slice: `npm run lint`, `node check_regressions_worker6.mjs`,
`npm run test`, `npm run build` at milestones; browser verification on
production and local; after-benchmarks with the identical injected-sampler
methodology + CPU profile comparison. Tests: `tests/world-streaming/*.test.mjs`
(chunk math, AABB, culling, LRU bounds, off-screen production completion,
boundary no-dup, zoom-thrash consistency).

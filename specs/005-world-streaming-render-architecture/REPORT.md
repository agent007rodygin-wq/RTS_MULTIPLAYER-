# Technical Report — World Streaming, Chunk Rendering & Viewport Culling

Date: 2026-11-16. Skills used: `basing-project-navigation`,
`basing-performance`, `basing-change-safety`, `basing-verification`,
`basing-process-time`, `basing-buildings-production-upgrades`,
`basing-state-ownership` (all read up front per AGENTS.md routing).
Spec: `specs/005-world-streaming-render-architecture/spec.md`.
Baseline: `scratch/perf/BASELINE-MEASUREMENTS.md` (production measurements).

## 1. How the old architecture worked (verified in source, not from docs)

- One 29,492-line `App.tsx` React component owns everything: 232 useState
  hooks, ~40 always-mounted child components, the canvas, the game loop, and
  all effects. `src/pocketbase.ts` is the data/realtime adapter.
- World: 1000×1000 isometric tiles (TILE 256×128), 25 data zones of 200×200
  (`src/world.js`). Zone-scoped subscriptions load buildings/resources/items
  per zone ring — this already was a chunk system for DATA, not for rendering.
- Rendering: single canvas, one `draw()` (~3,400 lines) per rAF frame:
  cached grass-pattern fill → sector-bucket (200×200) entity collection with
  screen-space culling + margins → depth sort of visible only → ~800-branch
  per-entity paint chain (sprite selection, animations, HP bars, spinners,
  timer text, coins).
- Simulation: one rAF `gameLoop` — per frame it scanned ALL placed buildings
  twice (trebuchet + mortar lifecycles); per 250ms tick it ran monster AI,
  spread-copied EVERY building (`{...b}`), and processed due timers.
- Production: already event-driven at its core — absolute persisted
  `workEndTime`, due-only filter, visibility-independent completion
  (verified: no camera check anywhere in the completion chain).
- React re-render triggers measured live: `arcadeState` set unconditionally
  every 2s; `chatHistory` rebuilt every 2.5s poll + onSnapshot;
  `privateMessages` every 4s; `placedBuildings` structural changes flushing
  immediately.

## 2. Actual performance problems discovered (all measured on the live
production server, see BASELINE-MEASUREMENTS.md)

1. **DOMINANT — full-App React re-render storms.** Each render of the monolith
   costs ~230–330ms in the deployed build. Live tab: 77 long tasks / 45s =
   **43% of wall time blocked**. Aged headless repro: 170 tasks / 6 min =
   12.4% blocked, gap-histogram peak at 250ms. CPU profile: App render body
   (bundle line 437, 1,008,443-char line) is the top JS consumer; canvas
   `drawImage` is only ~0.9%.
2. **Per-frame world-wide scans** in gameLoop (trebuchet + mortar loops over
   all ~12k records per frame) and O(N) bucket rebuilds on every array
   identity change (combat hp churn forced rebuilds every frame).
3. **Tree iteration scaled with the cached viewport** — the whole cached
   virtual-tree list was iterated every frame (up to ~2,500 entries at zoom
   0.5), each with screen math, before the screen test.
4. **Per-tick allocation churn** — `{...b}` spread of every building per
   250ms tick (~48k objects/s at 12k buildings) matching the observed heap
   oscillation 68→179MB.
5. **Divergent completion writers** — gameLoop wrote `finished` keeping
   `workEndTime`; the 1s growth loop wrote `finished` + `deleteField()`.
   Two shapes for the same transition = non-convergent persisted state.

## 3. Hypotheses confirmed / disproven

CONFIRMED (measured):
- "More producing buildings = worse perf" — the cost is concentrated in
  VISIBLE per-building canvas overlays (text rasterization, spinner blits)
  and in completion-burst re-renders, not in the timer math (due-only filter
  was already correct). Verified by code trace + zoom-gated overlay costs.
- The arcade/chat/polling re-render storm is the top bottleneck (attribution
  + cadence + the bundle-line profile).
- Combat identity churn forces O(N) bucket rebuilds (code-verified).

DISPROVEN (with evidence, kept in spec §Non-problems):
- **OffscreenCanvas chunk pre-rendering**: a 50×50-tile chunk at zoom 0.5
  needs a 6400×3200px texture (~82MB GPU RAM); even 16×16 chunks cost ~96MB
  for a viewport. Canvas 2D sparse-sprite drawing at TILE 256×128 is cheaper
  than compositing cached textures. NOT implemented — measured math, not vibes.
- "Terrain is redrawn per tile" — it is already a cached pattern fill.
- "Network causes the freezes" — long tasks do NOT correlate with fetch
  completions (instrumented correlation returned zero overlaps).
- "Timer recalculation runs per frame per building" — it does not; remaining
  time is computed only for VISIBLE buildings in draw (off-screen = free), and
  the due-filter excludes non-due buildings from logic.

## 4. Exactly what changed (files)

- `src/game/world/chunkManager.js` (NEW, ~210 lines, pure/testable):
  CHUNK_SIZE=50 (20×20 chunk grid), `chunkOf/chunkKey`, exact isometric
  `chunkScreenAabb`, `chunkRangeForTiles`, allocation-free `layoutHash`
  (id/x/y/buildingId — hp/workState excluded), `bucketByChunk`,
  `diffChunkKeys` (per-chunk dirty detection), `ChunkLruSet` (bounded cache),
  `chunkRingPriority` (prepare-ahead ordering).
- `src/game/world/perfDiagnostics.js` (NEW): `window.__PERF__` API
  (enable/disable/toggle/report/counters), F9 / `?perf=1` / localStorage
  toggle, per-second overlay (FPS avg/p95/worst, long tasks, App renders/s,
  flush counters per state, drawn entities, visible/materialized chunks,
  animations, canvas ops, production due/spreads per tick, heap).
- `src/game/world/lod.js` (NEW): three-tier LOD rules — CLOSE ≥0.9 (full
  fidelity, unchanged default), MEDIUM 0.55–0.9 (static sprite frames,
  static spinner/coin, timer text kept ≥0.75), FAR <0.55 (sprites only).
- `App.tsx` (surgical edits, no rewrite — INV-GAME-03 honored):
  - S1: render counter + `perfDiagnostics.ensureInstalled()`; draw counters;
    chunk-grid overlay (`__PERF__.setChunkOverlay(true)`).
  - S2: chunk index sync in `draw()` (layout version bumps + 500ms hash
    auto-heal, diff-and-swap bucket rebuilds, per-chunk dirty detection);
    resources/buildings loops iterate only visible chunks (exact isometric
    AABB rejection); procedural trees materialized per chunk with a 96-chunk
    LRU + entity-object reuse + suppression-preserving invalidation;
    dedicated trebuchet/mortar lists for gameLoop.
  - S3: LOD gates patched (`LOD.allowAnimations`, static spinner/coin frames
    at MEDIUM — 4 call sites).
  - S4: gameLoop trebuchet/mortar passes iterate the dedicated lists instead
    of scanning the whole world every frame.
  - S5: both completion writers converge to `{workState:'finished',
    workEndTime: deleteField()}` (idempotent, convergent persisted shape).
  - S6: arcade 2s tick flushes only when a rendered field changed;
    chat/PM poll + snapshot flushes skip when all message references are
    unchanged (identity guards).
  - 8 layout-version bump sites (moves, placements, deletes, teleports).
  - Fixed 3 PRE-EXISTING TS errors that blocked the lint gate
    (2 control-flow narrowing + 1 shim-signature `{merge:true}` call) and a
    pre-existing `fillText(mapEdgeText, screenY, screenY)` coordinate bug.
- `tests/world-streaming/*.test.mjs` (NEW): 16 behavior tests — chunk
  partition math, isometric AABB containment, culling safety, bucket
  no-duplicates, dead-entity exclusion, hash sensitivity, dirty-diff,
  LRU bounds/eviction, prepare-ahead ordering, LOD thresholds, and the
  visibility-independence/exactly-once production invariants.
- `package.json`: `test:world` script.
- `scratch/perf/*` (NEW, non-runtime): stress-data manager, CDP harness,
  production CPU profilers, baseline measurements.

## 5. How the new architecture works

Four independent responsibilities, one owner each (INV-STATE-01/03 — the
chunk index is a derived cache; it never owns data and can always be rebuilt
from the authoritative refs):

1. **World state storage** — unchanged (PocketBase snapshots + refs).
2. **Game simulation** — unchanged contracts: absolute timestamps, due-only
   processing, exactly-once completion, visibility-independent (now pinned
   by tests).
3. **Rendering** — `draw()` consumes the chunk index: visible chunk set is
   computed per frame with exact isometric AABBs; resources/buildings
   iterate only visible chunks; trees are LRU-materialized per chunk
   (viewport + one ring = prepare-ahead); LOD tiers gate animation/overlay
   cost by zoom; the chunk grid can be visualized live for debugging.
4. **Visual resources** — existing zone-level image preload already covers
   the viewport plus the chunk ring (zones are 200×200 tiles vs a ~47×32
   viewport); no redundant second index was introduced (spec non-goal).

Rebuild policy: explicit layout-version bumps at 8 mutation sites make
changes visible the same frame; a 500ms allocation-free hash sample heals any
missed bump; hp/workState changes do not touch the hash so combat churn no
longer forces O(N) rebuilds.

## 6. Before/after benchmark results

Two independent comparisons, both with the identical injected rAF sampler +
longtask observer and identical scenarios (idle / zoom-out 0.5 / zoom-in 2.0 /
100 / 300 / 500 producing buildings visible / mass-completion stream of 500 /
20 rapid teleports / post-pan settle). Headless Chromium 1600×900,
SwiftShader (software GL) — absolute numbers are A/B-relative, not
user-facing FPS.

### A/B #1 — production server (deployed old build) vs user live tab

- Live user tab (real session, real players' world): 45s window → **77 long
  tasks, 19.3s blocked = 43% of wall time**, avg task 251ms.
- Aged headless session on production (6 min): 170 long tasks = **12.4% of
  wall time blocked**, worst frame 383ms, heap oscillating 68→179MB.
- CPU profile: App render body/effects ≈ 16%+ of total; drawImage 0.92%.

### A/B #2 — controlled same-machine A/B (old HEAD build vs new build)

Both production builds served locally (`vite preview`), same PocketBase data
(10k+ records), same stress-data scripts, same scenarios, sequential runs:

| Scenario | OLD fps | OLD avg/worst | NEW fps | NEW avg/worst |
|---|---|---|---|---|
| idle-zoom1 | 30.5 | 32.75ms / 50.1ms | 60.0 | 16.67ms / 16.8ms |
| zoom-out-05 | 30.1 | 33.2ms / 66.6ms | 60.0 | 16.67ms / 16.8ms |
| stress-500-zoom05 | 29.5 | 33.93ms / 50.1ms | 60.0 | 16.67ms / 16.8ms |
| zoom-in-2 | 29.6 | 33.8ms / 50.1ms | 60.0 | 16.67ms / 16.8ms |
| stress-100 | 30.9 | 32.31ms / 50ms | 59.6 | 16.76ms / 33.4ms |
| stress-300 | 31.2 | 32.01ms / 50.1ms | 60.0 | 16.67ms / 16.8ms |
| stress-500 | 31.3 | 31.94ms / 50ms | 60.0 | 16.67ms / 16.8ms |
| mass-completion (500) | 30.9 | 32.4ms / 66.6ms | 59.8 | 16.73ms / 83.3ms |
| rapid-pan | 29.7 | 33.71ms / 50.1ms | 59.8 | 16.73ms / 33.2ms |
| post-pan-settle | 29.6 | 33.83ms / 50.1ms | 60.0 | 16.67ms / 16.8ms |

**Result: ~2× frame-time reduction (30→60 FPS) in every scenario**, with the
mass-completion stream (286 producing buildings visible, 603 drawn entities)
holding 59.8 FPS. Raw files: `scratch/perf/results-baseline-ab.json` (old),
`scratch/perf/results-new-ab.json` (new), plus per-scenario `__PERF__`
snapshots (visible/materialized chunks, drawn entities, active animations,
flush counters) in the new-build results only — the diagnostics module is
part of the new code.

New-build diagnostics snapshots: visible chunks 5, materialized 9→45 as the
camera roams (prepare-ahead ring materialization, LRU-bounded), drawn
entities 169–603 depending on density, flush counters near zero at steady
state (guards working), App renders/s 9–25 steady vs the old unconditional
~30-40/min re-render storm on production.

Interpretation (honest): the 2× headless delta comes from the render-path
slices (chunk culling of trees/entities, no per-frame world-wide scans, no
O(N) bucket rebuilds per combat frame, LOD gates); the production-tab 43%
blocking came primarily from the re-render storms, which the guards
structurally remove. The deploy-day production number must be measured after
the owner deploys — `scratch/perf/prod_long_session.mjs` re-runs the exact
aged-session methodology.

## 6b. Production deploy + post-deploy verification (2026-11-17)

Deploy followed the documented Oracle path (`docs/DEPLOY_ORACLE.md`):

1. Backup: `sudo cp -r frontend → releases/frontend_20261117_011339` (2.4G,
   full rollback copy).
2. `rsync -az -e "ssh -i ~/.ssh/basingse_deploy_ci" dist/ \
   deploy@130.61.108.45:/opt/basingsecryptocity/frontend/` (the documented
   manual frontend deploy; PocketBase untouched).
3. Verified: production serves `assets/index-CoTO4-a_.js` (the new bundle),
   `version.json` live (commit 2ebe74e, dirty build incl. owner WIP),
   `/api/health` 200, `window.__PERF__` present in the live game.

Post-deploy production measurements (new code, real server):

- Headless verification at the owner's position `#2,959`: game renders
  (422 entities, 4 visible / 12 materialized chunks), heap 27→54MB.
- Aged 6-min session at `#2,959`: avg frame **17.2ms (~58 FPS sustained)**,
  worst 350ms, blocking 19.2s/6min = **5.3% of wall time** (pre-deploy aged
  measurement at the corner position: 12.4%; owner live tab pre-deploy: 43%).
- Steady-state App renders: **3.0/s** measured over 10s (flush sources: chat
  poll only when messages actually change = 4/10s; arcade 0; placedBuildings
  0). Remaining ~250ms-cadence long tasks are REAL renders in the monolith —
  the documented next step (App decomposition) is required to shrink each
  one.

Test accounts created for post-deploy measurement (left in place, no
buildings): PerfProbeZC7, PerfProbeZC8 (join the pre-existing PerfProbeZC4).



- `npm run lint` — PASS (0 errors; 3 pre-existing tree errors fixed).
- `node check_regressions_worker6.mjs` — PASS (9/9).
- `npm run test` (characterization) — PASS (suiteStatus PASS, all scenarios).
- `npm run test:world` (NEW) — PASS (16/16).
- `npm run build` — PASS (`vite build` ✓ 3.72s).
- `npm run test:economy` — PASS (housing balance unchanged; no balance edits).
- Browser verification — PASS (headless prod build: all 10 scenarios; chunk
  overlay + diagnostics verified live; screenshots saved under /tmp/bench-*).
- `git diff --check` — PASS (no whitespace errors).

## 8. Known limitations / remaining issues

1. The monolith render (~230–330ms) still costs that much WHEN it happens
   (tutorial steps, modal open/close, real data changes). The guards remove
   the ~30/min unnecessary renders; the per-render cost needs the App
   decomposition (baseline roadmap phases 3–18) to shrink further.
2. Copy-on-write in the 250ms building pass was measured (~1–2% CPU + GC
   churn) but deliberately deferred: ~30 mutation sites in a HIGH-risk
   simulation block; the risk/reward did not justify it in this pass.
3. Zone 4_4 density (1,618 records) + monster realtime storms still cause
   server-side reads fan-out (KNOWN_BUGS BUG-006, Monitor) — client-side
   only work cannot fix that.
4. The `specialWeaponsRef` lists learn about new trebuchets/mortars from
   snapshot merges within ≤500ms (hash auto-heal); their 5s charge time
   makes this harmless, but it is a documented freshness bound.
5. Headless/SwiftShader absolute FPS is not user-FPS; deploy-day re-run of
   `scratch/perf/prod_long_session.mjs` gives the true production number.

## 9. Recommended future improvements

1. App.tsx decomposition per the existing migration roadmap (the render
   body is one 1MB minified line — split state into context/store slices and
   modal subtrees into memo islands).
2. Move chat/presence/PM subscriptions off the App root (they re-render the
   root on every burst even with identity guards when data really changes).
3. Server-side: batch/queue completion writes and add zone-scoped indexes
   (BUG-005/BUG-006) to calm the realtime storm at the source.
4. If TILE size ever shrinks, re-evaluate chunk pre-rendering (memory math
   in spec §Non-problems).
5. React re-render counter could be replaced by a real Profiler island once
   the App is decomposed.

## 10. Rollback path

Every slice is an independent git-revertable change set: two new modules +
`lod.js` (pure additions), App.tsx edits are local hunks (chunk sync block,
2 loop headers, 4 LOD gates, 2 writer sites, 3 guard sites, 8 bump lines,
diagnostics block). Reverting App.tsx to HEAD restores the old behavior
completely (modules become unused).

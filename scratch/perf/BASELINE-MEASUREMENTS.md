# Baseline Measurements — BEFORE any changes (2026-11-16)

All numbers are real, measured today. Methodology: rAF frame sampler +
PerformanceObserver('longtask') injected into the page; V8 CPU profiler via
CDP; production = https://basingsecryptocity.duckdns.org (deployed build
`index-DTvmBYLn.js`); local = vite dev :3000 + local PocketBase :8090.

## Production, user's live tab (IAB, visible, session already aged)
- Position: world bottom edge (#11,960 … #997,969), zone 4_4 (1,618 buildings
  in zone; 11,987 buildings in world).
- 45s window: **77 long tasks, 19.3s total blocking = 43% of wall time**,
  avg task 251ms, worst 332ms.
- Cadence: bursts of 3–4 back-to-back ~230–300ms tasks; gap histogram peak
  ~300ms (45×) and ~200ms (8×). NOT strictly periodic (no clean 2s alignment).
- Long tasks do NOT correlate with fetch completions (network ruled out).
- rAF gameLoop callbacks: avg 1.54ms, p95 3.8ms, worst 6.6ms → canvas loop
  itself is cheap at this position.
- One 10s window during pane occlusion: 0 rAF frames (browser throttling,
  not a game fault).

## Production, headless fresh session (18s profile, #997,969, with panning)
- 1049 frames, avg 17.27ms, p95 16.8ms, worst 266.6ms; 4 long tasks (584ms).
- Top self-time (minified bundle): `(anonymous) @ index-DTvmBYLn.js:439` 2.7%,
  `:437` 2.1%, `Ua @ :232` 1.1%, drawImage 0.92%.

## Production, headless aged session (6 min aging, then 20s profile, #997,969)
- REPRODUCED the user's pattern: long-task gap histogram peak **250ms** (21×),
  500ms (10×); 170 long tasks in 6 min = **44.7s blocked (12.4% of wall time)**;
  avg frame 19.4ms, p95 16.8, worst 383ms; heap oscillating 68→179MB.
- Top self-time:
  - `(anonymous) @ :439` 7.52% + `l @ :439` 1.02% — **App component body/effects**
  - `(anonymous) @ :437` 3.81% + `fN` 1.91% + `sO` 1.02% + `YA` 0.24% + `a0` 0.18%
    + `S2` 0.12% — **App JSX render body + inner callbacks**
  - drawImage 0.92%, strokeText 0.1%, GC 0.28%
- Bundle line identification (bundle downloaded and inspected):
  - line 437 (1,008,443 chars) = App monolith render JSX
  - line 439 (239,024 chars) = App body/effects
  - line 423 = ComboJuiceOverlay (floating juice), line 448 = TownHallOrdersModal
- CONCLUSION: dominant cost = full-App React re-renders (~230–330ms each in
  production), triggered by: arcadeState every 2s unconditional (App.tsx:3767),
  chatHistory new array every 2.5s poll (App.tsx:10699) + onSnapshot,
  privateMessages new array every 4s poll (App.tsx:13733), placedBuildings
  structural changes bypassing the 1200ms throttle (App.tsx:19674), realtime
  snapshot merges. Canvas is NOT the primary bottleneck at sparse positions.

## Static source facts (verified first-hand, App.tsx 29,492 lines)
- World: 1000×1000 tiles, TILE 256×128, ZOOM_LEVELS [0.5,0.75,1,1.5,2],
  ZONE_SIZE=200 (src/world.js) — 25 zones.
- Existing draw culling: sector buckets (200×200) rebuilt on ANY array identity
  change (App.tsx:14484-14497, 14713-14729); screen-space cull with margins;
  slot-recycled visible entity pool; LOD gates zoom>=0.65 animations,
  >=0.55 spinner, >=0.75 timer text; cached grass pattern; cached virtual tree
  list — but the whole cached tree list is iterated every frame
  (App.tsx:14657-14678).
- gameLoop per frame (not gated): trebuchet loop over ALL buildings
  (App.tsx:17871), mortar loop (18137), 4+ container allocations
  (18390-18398), 6 closures (17735-17867).
- gameLoop per 250ms tick: full `{...b}` spread of EVERY building
  (App.tsx:19125), monsters filter (19075), monster runtime snapshot (18406).
- Production completion: already visibility-independent (workEndTime absolute,
  due-only filter App.tsx:18369-18387, completion at 19247, write 19262).
- Double completion writer: gameLoop writes `workState:'finished'` keeping
  workEndTime (19262); 1s growth loop writes `workState:'finished' +
  workEndTime: deleteField()` per building unbatched (App.tsx:23188).
- createOptimizedCanvasFromImage is a no-op (App.tsx:3018-3020).
- No devicePixelRatio handling (canvas = CSS pixels, maxDim 3840, 19856-19863).
- `new Image()` constructed inside draw loop for missing sprites
  (14930, 14947, 14961, 16345, 16677, 16733, 16794, 17600).
- React: 232 useState in one App component; ~33 modals always mounted;
  inline arrow props defeat memo on the heaviest children (SelectedBuildingModal
  7, TabletMenuModal 9, ProfileModal 2...); arcade 2s unconditional set
  (3767); chat 2.5s unconditional new array (10699); PM 4s unconditional
  (13733); dead timerTick (12516-12526, already disabled by prior work).
- No FPS/frame-time/chunk diagnostics exist in the app.

# Current production freeze investigation, 2026-11-17

User: all tested browsers; freezes even with stationary camera; worst just
after entry then improves; reports 4 FPS on weak laptop.
Production bundle index-Czb7IXTv.js at #988,972, existing PerfProbe test account.
Fresh 20s pan sample: avg 16.78ms, worst 133.2ms, 1201 frame intervals.
After 60s stationary warmup: 20s sample, 1122 intervals, avg 17.97ms,
p95 16.8ms, worst 500ms; 4 long tasks totaling 1297ms. Confirms intermittent
stalls even without motion, does not reproduce sustained 4 FPS.
Caveats: headless browser, test account, no user's GPU/viewport measurements;
profiler cleanup first run raised kill EACCES after saving results; second
probe tolerates that cleanup error. Self-time printed by legacy script has
incorrect ms scaling; percentages and frame/long-task milliseconds are usable.

Source candidate (not proven cause): App.tsx nearby-asset preload selects all
building animation types in current sectors, not only visible entities, starts
1 second after loading screen; six parallel loads per independent enqueue.
No runtime patch or production change made from this hypothesis.
Need F9 overlay screenshot during user's actual slowdown plus coordinates;
compare FPS/frame p95, App renders, entity count, simulation logic and viewport.

## Screenshot follow-up and patch

User screenshot: 3.4 FPS / avg 291.65ms / p95 566.7ms; one 562ms long task;
same scene next screenshot 59.3 FPS, zero long tasks. 675 drawn entities,
6473 snapshot buildings, tick logic 6ms. These are intermittent stalls.
25s trace of stationary test client: React Scheduler `ge` task 399.2ms;
separate compositor Commit tasks ~58–62ms. No claim those are all user stalls.
CPU samples include processOfflineTimers (bL), final byId reconciliation and
its buildings.find callback. Source: App.tsx processOfflineTimers rebuilt
original lookup for each building (quadratic work) during snapshot updates.

Narrow fix: originalById index, preserving Array.find first duplicate semantics;
replace repeated find with get. No target/damage/timer policy change. HIGH
risk due snapshot/timer surface; exact diff 8 additions/2 removals. Rollback:
/tmp/game-App-before-offline-index.tsx (restore only this hunk).
Plan: reproduce cost and overdue-work behavior; replace repeated lookup;
verify tests/typecheck and build; publish with backup and verify HTTPS.
New test executes actual processOfflineTimers via TS transpilation in isolated
VM, controlled non-combat fixtures; ID-access bound fails before (20,978,993
reads), passes after. VM microbenchmark with 6473 ordinary records: prior
1850–1934ms, indexed 6.18–8.97ms; VM numbers are not browser FPS predictions.
PASS: test:world 23/23; npm test 14/14; lint 0 errors; regressions 9/9;
build succeeds, existing bundle-size warning. Exact diff reviewed. Full
working tree diff has previously recorded unrelated whitespace warnings.
PowerShell repository health unavailable. Skills: systematic-debugging,
basing-performance, change-safety, verification, monster-combat-ai,
process-time; TDD and verification-before-completion.
Other known costs (adjacency scans, compositor time, animation loading) remain
outside this patch; no claim sustained laptop 4 FPS is fully solved.
Deployment: bundle index-25iVbbZw.js, build 2ebe74eff838-20261117T130215.
Previous HTML/version backed up to
/home/deploy/frontend-backups/20261117-offline-index-25iVbbZw/.
Assets uploaded first, SHA256 verified; HTML atomically switched last.
Public HTTPS HTML/JS hashes match local; PocketBase health 200.
No backend changes. Post-patch user-device FPS remains unverified.

## Remaining stalls: indexed offline attack candidates

Current production trace on index-25iVbbZw.js: 333.6ms timer task and 329.8ms
React task. CPU samples isolated to each task show ~70% in
processOfflineTimers -> getMonsterAdjacentAttackTarget ->
collectAdjacentCandidates -> buildings.filter/neighbors.some. Thus the previous
React-only hypothesis is refined: expensive reconciliation runs inside React
state updates; animations are not the measured cause of these specific stalls.
Trace /tmp/game-current-trace.json; CPU /tmp/game-current-cpu.json.

Plan/acceptance: build a per-snapshot tile index; pass adjacent candidates in
original input order for ordinary monsters; resolve records against current
byId after every attack; preserve complete arrays for Troll's distant-farm
rules; preserve wrapping and damage/timers. Test cost, target order/wrapping,
and sequential damage before publishing. Scope: processOfflineTimers only.
Risk HIGH. No schema, balance, target policy or timing changes.
Rollback copy /tmp/game-App-before-offline-neighbors.tsx, restore just new hunk.
New selection test fails before (6004 candidates) and passes after (<=3),
compared with real selection on the complete fixture. Existing tests still
cover overdue work and linear ID reconciliation. Added sequential-hit test
confirms target HP 100->88->76 and original input unaffected.

Verification: PASS lint (0 errors), characterization 14/14, world 25/25,
regressions 9/9; build passes with existing large-chunk warning. New diff
reviewed for scope/order/fresh-record semantics. Existing unrelated whitespace
warnings preserved. PowerShell health script unavailable (pwsh absent).
Skills applied: systematic-debugging, basing-performance, change-safety,
verification, realtime-sync, monster-combat-ai and process-time; TDD.
Changed runtime: App.tsx (snapshot-local neighbor index, ordinary candidates
only). Tests: offline-snapshot-cost.test.mjs. This report records evidence.
No balance/schema/save changes. Runtime rollback: reverse this hunk.

Deployed index-DHx016HO.js; buildId 2ebe74eff838-20261117T131204.
Backup previous index/version:
/home/deploy/frontend-backups/20261117-offline-neighbors-DHx016HO/.
Uploaded hashed assets first, SHA256 checked, atomic index replacement last.
Old assets retained. Repeat matched-route CPU+timeline capture in progress.

First after-deploy trace invalidated: CPU profile contained old bundle
index-25iVbbZw.js despite navigation. Do not count its stalls as patch outcome.
Re-running with Network.setCacheDisabled and unique build query to verify
actual loaded bundle identity before interpreting results.

Valid post-deploy matched-route capture (cache disabled, unique build query):
CPU profile confirmed bundle index-DHx016HO.js. Frame sampler: 1587 intervals,
avg 16.848ms (~59.4 FPS), worst 83.3ms. Before: two specific tasks 329.8 and
333.6ms dominated by offline neighbor full scans. Their 300ms+ stalls did not
recur in this 25s sample. This is a controlled headless comparison, not a
promise of minimum FPS on the user's notebook. Remaining minor spikes need
separate attribution if they remain noticeable. Public HTML/JS checksums
match local build, API health 200. Rollback ready as recorded above.

## Idle tick copies, follow-up

User screenshot: 8505 copies/tick, reported last mutation tick 16ms, sporadic
83–100ms frames. Fresh probe did not reproduce 16ms tick reliably on test
account (only 2 renderer tasks >50ms, 64/70ms). Frame result invalid: repeated
samplers survived same-URL hash navigation, halving intervals. Do not use its
FPS figure. CPU still showed gameLoop work and allocation churn; source
unconditionally spread every record in damage/destruction pass.

Bounded plan: preserve healthy inactive records with no pending update map
entry; leave all working/construction/destruction, trebuchet, damage/heal and
movement records on original path. Clone previously retained counterattack
target before mutation. No throttling, time or reward changes. Risk HIGH.
Test actual extracted tick callback: before idle fixture cloned all 8505;
after 0. Tests also cover movement replacement and overdue/future work.
Scope: App.tsx local fast path + counterattack copy; tick-idle-copy.test.mjs.
Rollback /tmp/game-App-before-idle-tick.tsx (only these hunks).
PASS: typecheck, characterization14/14, regressions9/9, targeted3/3.
Full world rerun and build below. Existing unrelated whitespace unchanged.
PowerShell health unavailable. Skills: systematic-debugging, basing-performance,
change-safety, verification, process-time, monster-combat-ai, TDD.

PASS: final world suite30/30, build succeeded (existing large-bundle warning).
Published index-Cn9tHNr3.js, build2ebe74eff838-20261117T142648.
Backup previous HTML/version:
/home/deploy/frontend-backups/20261117-idle-tick-Cn9tHNr3/.
Assets uploaded first, SHA256 verified; atomic HTML replacement. Old bundles
retained. Public HTML/JS match SHA256; API200. Browser probe uses unique query
to force a fresh document and avoid duplicated previous frame samplers.
No guarantee of minimum FPS on user devices; need observed production result.
Valid new-document post-publish probe: bundle index-Cn9tHNr3.js verified.
1602 measured frame intervals, avg16.779ms (~59.6FPS), worst83.4ms.
The corresponding previous test scene already averaged near60; this does
not establish improvement of the user's 8505-record owner tick. Actual-copy
regression fixture proves idle copies8505->0; user-device tick/FPS improvement
must still be verified. No claim all frame hitches eliminated.

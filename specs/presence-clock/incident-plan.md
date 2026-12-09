# Collection / workers / online list incident — 2026-12-08

Approved scope: diagnose and resolve delayed collection/worker actions and missing
online lists for Native/Марусечка. HIGH risk: state reconciliation and server work.
Evidence: 477 logged slow starts, p95 writer wait6804ms vs work323ms; 59 slow
collects p95 wait8063ms vs work122ms. Marusechka lastSeen >server time by ~35min.
Factory endpoint silently returns empty claims and no confirmed building state;
UI relies on realtime and silently ignores failures. Boat navigation reads all
3887 river records inside writer; holder not yet measured.

Plan: server-clock presence filter/sort, preserve authoritative updated; additive
factory snapshots with same-cycle reconciliation and UI pending/error feedback;
boat timing and recheck under lock, then optimize only measured expensive phase.
No schema/balance/reward changes. Keep exact claim guards and no automatic retry
of writes. Tests: skew/expiry, stale cycles, duplicate claims, fishing no-op and
transaction timing; tsc/regressions/repository health when available/browser.
Build isolated from latest deployed source; compare hashes; stage additive hook
first, backup rollback, frontend swap, API and timing verification.

## Delivery / evidence

Used project safety, PocketBase, realtime, verification and systematic-debugging
workflows. Root coordinated separate income/workers/presence investigations.
HIGH risk review; no schema, balance, reward or save-format changes. Owner asked
to investigate and resolve live issues; build/deploy continuation authorized.

Confirmed: actual Марусечка presence lastSeen was ~35 minutes in future while PB
updated was server-current. Own row is injected so local-clock filtering hid
others. Native's sampled lastSeen did not show the same skew: specific cause of
Native's screenshot remains unconfirmed; existing 20s poll/realtime retained.
Presence now uses HTTP Date + monotonic clock and PB updated, sorted by updated.

Factory endpoint returns additive confirmed snapshots even for rejected/stale
claims; client only reconciles matching cycle/owner/revision. Reward path and
idempotent claim unchanged. Pending indicator and error/empty messages added;
selected-factory button shares direct collect handler. No automatic write retry.

Fishing instrumentation measured river load1096ms of writer1297ms; cron river
load1033ms. Slim projection retains same transaction and availability conditions,
reduces full Record hydration. Recheck skips topology when another writer already
settled boat. Initial deployment hit DynamicModel NULL/int scan mismatch; corrected
to COALESCE/0 immediately and verified successful subsequent map/cron cycles.
Fresh final sample: 19 slow fishing events, failures0; writer wait0–6ms; river load
sample211–388ms. Different load/time means not a controlled peak-load benchmark.

PASS: TypeScript; worker regressions9/9; 16 targeted test files (presence/railway/
fishing); diff check; Vite isolated build; Chromium fixture with clock+37min,
real factory click, delayed pending feedback, exactly one request and coin cleared
without realtime. Unit tests cover duplicate claims, stale cycles/revisions/owner,
river availability and junction-free fishing semantics. Browser screenshot:
/tmp/game-delay-fix/browser.png. Test mock JSON getter corrected to match PB
serialization. SKIPPED full verify_repository_health.ps1: pwsh unavailable.
Existing Vite bundle-size warning persists. No commits.

Changed files: App.tsx; src/pocketbase.ts; src/game/realtime/presenceClock.js;
src/game/railway/manualRailwayProduction.ts; reconcileFactoryProduction.js;
pb_hooks/railway_collect.pb.js; fishing_transaction_timing.cjs;
fishing_boat_map.pb.js; fishing_boat_navigation.pb.js; fishing_boat_operations.cjs;
targeted tests and presence-clock docs. Built from previous deployed snapshot
plus only these frontend changes; all unrelated worktree edits excluded.

Backups: 20261208T183209Z-fishing-diagnostics;
20261208T183421Z-collection-delay-fix; 20261208T183653Z-collection-presence-client
under /opt/basingsecryptocity/releases. Frontend index-D4b3_dy1.js exact hash
verified via both public domains; health200 on both. No outstanding deploy blocker.
Residuals: broader client timer skew is not changed; network EOFs may recur and
are separate from writer contention. No guarantee of all latency eliminated under
peak load. Specific Native client behavior should be rechecked after reload.

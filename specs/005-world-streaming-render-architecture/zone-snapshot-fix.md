# Complete zone snapshot delivery

Evidence: subscribeZonePartitionedQuery emits partial results after 350ms.
App.tsx initializes an empty map for every requested building zone and replaces
all of those caches on each snapshot. A pending zone is therefore treated as
confirmed empty, removing cached buildings and river terrain until fetch ends.
The same pooled adapter serves resources and dropped items.

Acceptance: never emit a replacement while any requested zone is not loaded;
confirmed empty zones still emit; errors still reach existing bounded retries;
unsubscribe suppresses pending callbacks. Keep warm pool reuse and batching.
PocketBase remains authoritative; no writes, schema, balance or save changes.

Plan/tasks: (1) reproduce delayed and failed zone reads with actual adapter
function and controlled transport/clock; (2) remove the partial-delivery timeout;
(3) verify empty snapshots and cleanup plus existing suites/typecheck.
Rollback: restore only the snapshot completeness hunk from the pre-edit copy
/tmp/game-pocketbase-before-zone-completeness.ts; preserve other local work.
Risk: HIGH (shared realtime adapter). Slow/failing zones delay the combined
snapshot, preserving the last good world; existing App retries remain unchanged.
Live-site symptom and deployment remain unverified until a browser/server check.

## Verification

PASS: failing reproduction before patch (slow and failed neighbour published
partial snapshots); all 3 regression cases pass after patch.
PASS: npm test, 14/14 characterization scenarios (rerun with child-process
permission after sandbox EPERM). Regression diagnostics: 9/9.
FAIL (pre-existing): test:world 18/19; `LOD tiers: three levels with the
documented thresholds` expects medium-tier static sprites, actual value true.
FAIL (outside modified source): lint reports 8 App.tsx errors: TS2554 at
15553, 17421, 17615, 17651, 17687, 17712, 17739; TS2345 at 24302 ('loot').
PASS: targeted git diff --check src/pocketbase.ts. Full diff has unrelated
pre-existing whitespace warnings in App.tsx, .gitignore and other files.
BLOCKED: repository health PowerShell script (pwsh unavailable).
SKIPPED: build/network/deployment: not run; local AGENTS.md requires explicit
owner approval for local-write builds/network helpers. Production unverified.

Changed in this pass only: one completeness guard in src/pocketbase.ts
(6 additions / 10 removals relative to pre-edit copy), this note and
 tests/world-streaming/zone-snapshot-completeness.test.mjs. Existing App.tsx
and other working tree edits preserved. Skills: systematic-debugging,
test-driven-development, verification-before-completion; basing navigation,
debug-investigation, change-safety, realtime-sync, pocketbase-contracts,
state-ownership and verification. Graphify not used; direct live-source anchors.
No commit/push; no unrelated LOD/type-error repairs, gameplay or server edits.

## Follow-up: eight TypeScript errors

Owner requested all 8 reported compiler errors fixed. MEDIUM risk: preserve
animation behavior, accept the renderer's numeric zoom argument in the three
LOD animation predicates (7 TS2554 call errors); classify the theft history
entry using the supported economy category (1 TS2345 error). No schema/type
union expansion, rewards or durations changed. Files: App.tsx (one line),
src/game/world/lod.js (three typed signatures). Rollback copies are in /tmp/
game-App-before-eight-type-fixes.tsx and game-lod-before-eight-type-fixes.js.
PASS: npm run lint (0 errors), npm test (14/14), regression diagnostics (9/9).
Reviewed exact diffs against pre-edit copies. Added lines have no whitespace
errors; unrelated existing App.tsx whitespace warnings remain. The existing LOD
medium-animation test mismatch remains intentionally unchanged, since this pass
fixes type errors and preserves current animation behavior. No new runtime
tests for signature-only changes; compiler reproduced failures before fix.
No build/deployment performed; PowerShell health check unavailable as above.
Skills: systematic-debugging, basing-change-safety and basing-verification.

## Follow-up: LOD test failure

Owner requested resolving the remaining LOD failure. Classification:
CONFIRMED_RUNTIME_BUG against spec.md S3 and the existing behavioral test.
Current predicates unconditionally enabled animations/spinners and lowered the
text cutoff, contradicting documented tiers. MEDIUM risk, visual-only.
Plan completed: reproduce existing failure; add boundary/browser-scale cases
(three failing tests before fix); restore predicates using effective zoom;
verify. Acceptance: close >=0.9 animates; medium >=0.55 uses static frames;
far hides spinner; timers require >=0.75. No terrain/entity filtering changed.

Changed files: src/game/world/lod.js (5 predicates),
tests/world-streaming/chunk-system.test.mjs (2 additional behavior tests),
this report. Existing test expectations retained. Rollback copy:
/tmp/game-lod-before-tier-fix.js. Skills: systematic-debugging, TDD,
basing-change-safety, basing-verification, verification-before-completion.
PASS: test:world 21/21, npm test 14/14, lint 0 errors, regressions 9/9,
targeted diff --check; exact runtime diff reviewed. Build/deployment skipped;
no explicit local-write build approval. No server/browser verification claimed.
No balance, schema, saves, simulation, commits or unrelated work modified.

## Production deployment — 2026-11-17

Owner explicitly authorized deployment. PASS: npm run build (Vite 6.4.1),
1850 modules, bundle index-Czb7IXTv.js; non-blocking large-bundle warning.
Published dist/assets, index.html and version.json to
 deploy@130.61.108.45:/opt/basingsecryptocity/frontend/ via verified SSH.
Uploaded assets first, verified SHA256, atomically renamed index.html last.
Existing hashed assets retained; public game assets and PocketBase untouched.
Backup: /home/deploy/frontend-backups/20261117-zone-lod-Czb7IXTv/index.html.
Rollback: restore that HTML atomically; it references retained prior assets.
No prior version.json existed. Published metadata accurately records dirty
working tree, commit 2ebe74e, buildId 2ebe74eff838-20261117T125017.
PASS: public HTTPS HTML and JS SHA256 match local build; version endpoint
returns new buildId; /api/health returns 200, API is healthy.
In-game authenticated camera movement remains UNCONFIRMED (not exercised).

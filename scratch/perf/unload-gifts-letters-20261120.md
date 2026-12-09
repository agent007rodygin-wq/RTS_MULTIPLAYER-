# Gifts/letters unload — 2026-11-20

User-authorized scope: Сгрузить returns own placed gift/letter to existing inventory; existing generic inventory placement puts it back free, consumes one unit. HIGH risk inventory/deletion. No schema migration, price/duration changes, direct live player operations, commit or push.

## Implementation
SelectedBuildingModal own category button, disabled while damaged or busy; processing label and click capture prevent concurrent move/sell/destruction. Existing memo comparator includes processing state, without forcing map-tick rerenders.
Server authenticated users endpoint POST /api/basingse/building/unload. Canonical allowlist195 templates from data/buildings.ts via generator. Transaction validates owner, canonical category, full health including legacy JSON HP, active process/destruction/expiration guards; reads latest user inventory, increments target by exactly1, saves user and deletes building atomically. Duplicate requests after delete return404 and never grant again; rollback covers failed delete. Historical completed construction/upgrade/idle work deadlines accepted; future/active/ready work denied.
Client no optimistic grant/removal. Synchronous duplicate guard, drains queued/in-flight prior resource debits before calling endpoint, aborts on failed drain or account change. From-inventory placements blocked while transfer pending. ACK reconciles only granted target item count, preserving other local inventory; removes map snapshot caches/tombstones by logical/native IDs. No client increment persistence after ACK.
Re-placing inventory gifts/letters does not increment construction-achievement counter, preventing unload/place reward farming; other placement categories and paid construction unchanged.

## Changed files
App.tsx; src/components/game/SelectedBuildingModal.tsx; src/game/buildings/buildingUnloadEligibility.js; src/pocketbase.ts; pb_hooks/building_unload.pb.js/building_unload_utils.js/building_unload_catalog.js; scripts/generate_unload_catalog.py; tests/world-streaming/building-unload-{eligibility,handler,server}.test.mjs; UI fixture and plan. Exact before snapshots /tmp/unload-gifts-before-20261120. Unrelated dirty-tree edits preserved.

## Checks
PASS TypeScript npm run lint; world suite194/194 including16 server tests; npm test14 characterization scenarios; regression script9/9. PASS Vite build. PASS scoped added-line whitespace. Global diff-check has pre-existing whitespace findings; pwsh repository-health check SKIPPED unavailable.
PASS real local PocketBase0.36.8 isolated fixtures with native health and JSON-only health schemas: auth, ownership, native/logical ID, duplicate prevention, atomic save+delete, unchanged unrelated JSON, fullhealth/active-process guards, retained completed timers. No production DB fixture/data used.
PASS actual modal browser fixture desktop1280x900/mobile390x844: own letter+gift button enabled, foreign and other category hidden, damaged disabled, busy disabled; mobile button within viewport, no JS errors. Screenshots /tmp/building-unload-desktop.png and /tmp/building-unload-mobile.png. Actual extracted App handler tests cover deferred preceding debit, duplicate clicks, failure preserving object/inventory, other-account late response, target-only reconciliation, no achievement farming on repeated placement.
Independent review found retained construction deadline rejection and pending-debit race; both fixed, regression tested and rereviewed without further findings.

## Publication
Backup /opt/basingsecryptocity/backups/unload-gifts-20261120/index.html. Installer /tmp/deploy-unload-gifts.py checks previous HTML SHA5e1b92a4ef1d259f845fee67bfd352e8aae9d483ce798fb155af042dd51b09b5 and absence of new hook files. Installs assets/catalog/utils/hook, restarts PB and checks health, swaps HTML atomically last; restores prior HTML/removes only new hooks on failed health.
Expected final HTML SHA17583f329edf76bf86b57935aeca98b24b305cdad83bb8f29c6727d77aeec6aa; JS index-C2MmavvF.js. Live post-publication hash/health/unauthenticated-route verification recorded in tool transcript.

Skills used: project navigation/change safety/buildings lifecycle/state ownership/optimistic commands/PocketBase contracts/verification plus Superpowers planning/TDD/parallel dispatch/code review. Existing inventory item IDs/count format retained; no second persistent authority.

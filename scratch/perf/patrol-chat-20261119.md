# System chat and owned patrol — 2026-11-19

User decision: automatic system notices belong to Loot; ordinary player conversation and TUT links stay General. No message deletion or database rewrite.

Skills: basing navigation/change safety/state ownership/realtime/PocketBase/performance/verification/process/buildings/optimistic/monster AI; systematic debugging, TDD, writing plans and requesting code review.

Causes: 22s movement interval; procedural forest checked before permitted road; generic client/server placement collisions denied owned road; no timed friendly overlap recovery; movement block gated by unrelated production/combat; first zone-resource snapshot generated false chest discovery announcements on subsequent subscriptions.

Changes: owned academy patrol4s (wild timing unchanged); only four academy monster types placeable on own roads; same-owner mobile monsters may cross. Observe overlaps every AI tick250ms, move extras after3s to distinct free cardinal empty/ownroad tiles, avoid previous tile unless sole choice. Bounds, real resources, houses, foreign roads and occupied destinations remain blocked. If no space, wait. Separated entities skip stale attack/movement/troll whip same tick. No combat strength/heal amounts/attack cooldown changes. System display routing retroactive without mutating history; clan privacy retained. First resource snapshot per subscription silent.

Independent review caught idle overlap gate and stale Troll whip, both corrected; boundary regression also corrected. Existing friend-road server restriction remains outside own-road scope.

Verification: TypeScript lint PASS;113/113 world tests PASS;14 characterization scenarios PASS;9/9 worker regressions PASS; node --check both server files PASS; scoped added whitespace PASS; production build PASS (existing large chunk warning). Native PocketBase empty synthetic database proved all4 ownroad create/movement, same-owner overlap movement, foreign/static/create-over-monster denied. Initial full-production-copy fixture was rejected by automatic safety review and never used; replaced with entirely empty synthetic fixture. No account tokens minted or exported. Browser built bundle smoke with synthetic invalid credentials, all mutations intercepted: entered, zero JavaScript errors. PowerShell repository-health unavailable (pwsh absent). Actual player hardware FPS not measured.

Deployment: exact pre-change Vite build reproduced live JS SHA33582e10122ffd447a2891fa02719db5b4a91b7a52a26c5ce87a7bf95dc67a9b. Backup /opt/basingsecryptocity/backups/patrol-chat-20261119 contains previous HTML/main hook. Helper/main installed before frontend, health checked; assets first/index last, previous hashed assets retained. No schema/data migrations, no session resets or player data changes. Release JS index-BSvvB1KX.js SHA dd95aa9a28612043b9957eaa2d95d54d868e990791761fe8bceef83e91bac659.

Rollback: restore backup main hook and HTML, restart PocketBase. Keep old/new assets. New helper can remain unreferenced. Runtime health/public hashes recorded in deployment output.

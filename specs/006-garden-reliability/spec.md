# Garden Reliability

## Problem

Players report that final garden harvests and thefts may not show super items in inventory, and garden actions can remain unresponsive. The live `garden-action` hook persists account inventory in the same transaction and returns item deltas, while `App.tsx/runGardenAction` currently relies on the user realtime subscription to update inventory. The request has no explicit abort deadline, and its in-flight lock clears only when the promise settles. Production logs show GardenAction calls waiting up to 4.9 seconds for a PocketBase transaction and worker-capacity scans taking up to 376 ms.

## Requirements

1. A confirmed harvest or theft updates the local inventory from the authoritative server response, with profile-version ordering that prevents an older realtime snapshot from replacing it.
2. If the request response is lost, the client performs a bounded read to reconcile the current garden and profile; it does not repeat a committed reward.
3. A GardenAction HTTP request has a bounded duration. Timeout releases its per-bed in-flight guard and queue slot after reconciliation.
4. Existing costs, probabilities, item IDs, and configured reward quantities remain unchanged.
5. `Super Mushroom 4` (ID 80) yields 1 Super Mushroom Piece per harvest or theft, as explicitly chosen by the owner.

## Acceptance

- Harvest and theft return the post-transaction inventory; client applies it only for the active account and only at a non-stale profile version.
- Realtime snapshots at the same version are idempotent; older snapshots are rejected.
- Request timeout clears in-flight state and permits later garden actions. A committed operation is reconciled by reading current server state.
- No schema, item identity, cost, chance, duration, or unrelated production behavior changes.
- Super Mushroom 4 awards exactly 1 Super Mushroom Piece.
- Regression coverage exercises response reconciliation, stale snapshot ordering, and timeout cleanup.

## Current Runtime Evidence

- Oracle runs the same `garden_theft.pb.js`, `garden_theft_utils.cjs`, and generated garden domain hashes as this checkout.
- Recent server logs show a 4.9-second transaction wait and 376 ms worker-capacity scan.
- The live database has expired garden timers with valid deadlines; the client readiness helper considers an expired `working` timer ready. No garden rows with missing deadlines were found in the inspected snapshot.
- The `Super Mushroom 4` (ID 80) production definition omits `stats.produces`; it does contain destruction loot, which is a separate reward path and must not be silently reused as a harvest quantity.

## Scope

Client: `App.tsx/runGardenAction`. Server: `pb_hooks/garden_theft_utils.cjs` garden action result. Preserve the current transaction and collection contracts. Do not deploy, mutate live player data, or add schema in this local implementation pass.

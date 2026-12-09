# Player Network Action Reliability

## Problem

Капелька reported garden actions remaining in “Отправка” and one of two house
upgrades not persisting after leaving the game. Current-source review found an
unbounded garden queue wait, background PocketBase building writes without a
caller deadline, and optimistic upgrade state without an acknowledgement
reconciliation path. Oracle logs later showed 13 failed production start writes
for this account and server GardenAction transaction waits up to 29.5 seconds
across players in the observed 24-hour window. These facts support a network or
server contention failure path; they do not identify VPN as the cause.

## Requirements

1. A garden action may wait in the local request queue for at most 30 seconds;
   expiry releases the bed lock, informs the player, and never sends the stale
   queued action later.
2. Garden action HTTP timeout must exceed the maximum observed server-side
   transaction wait, while remaining bounded.
3. Production-start and house-upgrade building writes must have explicit
   network deadlines. House-upgrade retries are allowed only after a fresh
   server read confirms the original building state is still eligible; an
   already-applied upgrade is reconciled without replay.
4. Garden and upgrade outcomes are recorded using closed event vocabularies,
   authenticated account identity, and only duration/status fields. No
   building IDs, coordinates, free text, or network addresses are recorded.
5. Costs, rewards, building IDs, construction durations, and PocketBase schema
   remain unchanged. No player records are edited as part of the fix.

## Acceptance

- Queue timeout test proves expired jobs are rejected and not later sent.
- Upgrade tests prove ambiguous successful writes are reconciled, transient
  unchanged writes are retried, definitive errors are not retried, and newer
  server state is never overwritten.
- Incident recorder test proves the new event kinds survive the existing
  allowlist, while invalid fields remain stripped.
- Live deployment verification checks both site bundles and API health; no
  write is made to player data.

## Evidence Status

- Server-side transaction latency and account-specific failed production-start
  writes are confirmed from sanitized journal aggregates.
- Cause of the two reported house actions is still not proven from historical
  records because the old client did not record upgrade write outcomes.
- VPN or local connectivity quality remains unconfirmed.

# Garden Timer Reliability

## Problem

Garden beds can remain in `gardenHarvestPhase=resetting` with an expired deadline, rendering `0м 0с` after reload. The server completion guard rejects every final-stage garden with a phase, which also rejects the valid resetting phase and prevents the transactional reset hook from running. Garden starts also wait for the PocketBase response before setting the local working state, so a slow request displays a sending spinner instead of immediate feedback.

## Requirements

1. A garden timer completion is accepted only for the owner's exact current elapsed deadline; `resetting` may complete through the server's reset transaction, while `claimed` remains protected.
2. Starting an owned garden immediately displays its expected timer locally, then replaces it with the authoritative PocketBase snapshot.
3. Optimistic display changes do not grant rewards or alter server costs, durations, stages, or ownership; authoritative state wins on response/reconciliation.
4. A completion write cannot race an in-flight action for the same bed.
5. Existing expired resetting beds recover through the normal completion loop after the hook fix; do not edit player rows directly.

## Acceptance

- Regression tests prove valid elapsed resetting completion passes and stale, future, foreign, and claimed transitions remain rejected.
- Regression coverage proves the optimistic start deadline uses the stage's expected duration, with the one-second reset and five-second prepare cases.
- Client action success installs the server snapshot and failures reconcile from PocketBase without granting client-only state.
- Oracle read-only aggregates show previously overdue resetting beds converge to idle/base stage after deployment.

## Scope and Risk

HIGH: PocketBase completion hooks, absolute timers, client optimistic state, and realtime snapshots. No schema, balance, rewards, or save format changes. Roll back only the garden hook/client edits from this change; preserve unrelated dirty files.

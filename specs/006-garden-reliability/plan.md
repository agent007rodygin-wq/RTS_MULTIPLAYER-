# Plan: Garden Reliability

## State Ownership

- PocketBase `users.inventory` and `buildings` remain authoritative.
- React inventory and placed-building state are mirrors. A successful action response is a confirmed server snapshot, not an optimistic grant.
- Realtime remains the transport for later changes; `updated` version checks suppress older profile events.

## Implementation

1. Extend the existing transactional garden response with the player's post-save inventory snapshot.
2. In `runGardenAction`, apply inventory and version only after a successful harvest/theft response. Keep reward animations based on the existing `items` delta.
3. Add an explicit timeout to the existing `pb.send` call. On ambiguous collect/start outcomes, keep the current building reconciliation; on collect/theft, read the current profile to recover the authoritative inventory.
4. Ensure timeout or read failure still releases the local per-bed lock and queue slot. Keep action idempotency server-owned.
5. Add focused regression checks for server response shape and client success/timeout behavior. Preserve every existing balance field except the explicitly approved Super Mushroom 4 yield of 1 piece.

## Risk and Rollback

Risk: HIGH (PocketBase transaction, persistent reward and realtime reconciliation). No schema change. Roll back by reverting only the garden response/client reconciliation and Super Mushroom 4 reward edits. Do not touch or reset unrelated dirty workspace changes. The 1-piece reward is authorized by the owner.

## Verification

Run the focused garden tests, `npm run lint`, `node check_regressions_worker6.mjs`, `verify_repository_health.ps1` where available, and `git diff --check`. Review the exact changed file list and ensure no reward configuration or unrelated dirty work was changed. Live write/deploy checks require the existing manual deployment approval gate.

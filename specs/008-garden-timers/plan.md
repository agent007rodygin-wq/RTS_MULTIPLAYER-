# Plan: Garden Timer Reliability

1. Keep PocketBase authoritative; change only the final-garden timer guard so an elapsed `resetting` phase reaches the existing transactional reset implementation.
2. Show an estimated local deadline immediately for owned garden starts, then reconcile with the server response or a bounded read after an error.
3. Prevent the client completion loop from writing a garden deadline while an action for that bed remains in flight.
4. Verify the guard, optimistic timer, lint, regression suite, production build, both public domains, and deployed hook hashes. Never edit player rows directly.

## Rollback

Restore the backed up `garden_theft.pb.js` on Oracle and the prior frontend bundle. Remove `garden_timer_policy.cjs`; revert the focused client and test changes. No schema or data rollback is needed.

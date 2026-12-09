# Tasks: Garden Timer Reliability

- [x] Confirm the expired reset guard and historical local-first start behavior.
- [x] Allow only the valid `resetting` phase through the exact owner/deadline guard.
- [x] Add immediate local timers for garden starts with server reconciliation.
- [x] Prevent completion writes while that garden's action is pending.
- [x] Add guard and client behavior regressions.
- [x] Run focused tests, lint, common regressions, diff check, and production build.
- [x] Back up and deploy the PocketBase hook and frontend to Oracle.
- [x] Verify both URLs, API health, served bundle, and deployed hook hashes.
- [x] Observe overdue resets converge after refreshed clients reconnect; the global expired-resetting count fell from 19 to 0, with 25 base-stage idle garden rows updated in the last 10 minutes. No player rows were edited manually.

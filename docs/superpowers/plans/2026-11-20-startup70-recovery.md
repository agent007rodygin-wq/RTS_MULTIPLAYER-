# Startup 70% recovery

User authorizes narrow startup/video recovery and frontend-only deployment, retaining other updates.

Evidence: startup readiness requires a first chat snapshot, although chat is delayed behind the own-buildings phase chain. Failed own-buildings initial reads have no retry. Zone failures remain correctly not-ready but exhausted retries only log, leaving the screen silently at 70%. The video policy has no active network probe; attribution of all device failures to its connection check is unconfirmed.

Scope: black loading screen without video/network estimation; background chat no longer blocks confirmed-world entry; bounded retry of initial own-buildings reads only; critical exhausted failures display an explicit reload action. Keep own-building identity and all camera zones' actual building/resource receipt mandatory. Never force 100%, invent an empty snapshot, modify schema, or touch player data.

Verification: failing-before chat-gate reproduction; retry/transient/permanent/cancellation tests; actual React loading screen browser fixture with slow/error world states and black background; lint, world, characterization, regression, build. Inspect exact scoped diff before deploy.

Rollback: exact touched source under /tmp/startup70-final-before-20261120; production previous HTML backup before assets-first, atomic HTML-last frontend-only publication. Expected previous HTML SHA256 3c054a6bc369885c932e1ffbc8c88df8383ec217e7dbc33ef0af0c3e1a937ae3. Runtime risk HIGH (startup realtime reads), no persistent gameplay mutations.

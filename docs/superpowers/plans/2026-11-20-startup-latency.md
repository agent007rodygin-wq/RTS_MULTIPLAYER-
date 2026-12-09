# Actual startup latency correction

New user evidence: previous recovery still holds at70% for20seconds. Reproduced exact previous bundle with real built App and synthetic transport: visible sector reads300ms, offscreen sector reads8seconds => still loading at20seconds. Pool intentionally emits only after all requested ring sectors arrive. Existing startup also imposes5seconds minimum and progress animation after receipt.

Fix: use sectors intersecting current projected render viewport (same sprite margins as renderer, wrap/zoom/resize safe) for BOTH resource and building subscriptions until entry; wait for current player's profile/camera and own buildings plus all actual visible sector data. After entry existing broad ring and phased secondary systems resume in background. Remove minimum and cosmetic progress delay. Add bounded readiness-stage diagnostics. No data/schema/queue/economy changes, no fabricated empty snapshots.

Tests: missing visible data blocks; offscreen slow data does not; profile identity, intersection, sprite overhang, zoom/resize, wrapped seam; actual20second transport case before/after, slow visible reads stillwait. Lint/world/characterization/regression/build and frontend-only backed-up atomic publication after expected cf79cbf7644f9c5be1630135c85070adbece2ab7c01ebeebd08f8a198b704e0c HTML check.

Baseline /tmp/startup-latency-before-20261120 includes exact source and previousdist. Risk HIGH startup realtime orchestration; backend/player records remain unchanged.

Additional confirmed startup camera race: a profile lookup slower650ms allowed automatic provisional camera hash writes; profile receipt then treated that generated hash as an explicit bookmark instead of the saved location. Guard automatic hash writes until profile/camera confirmation. Reproduced in actual App with delayed users-list lookup and no bookmark; extracted actual hash-block regression fails before guard.

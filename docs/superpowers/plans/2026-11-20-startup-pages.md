# Real startup pagination incident

User still reports70% after viewport correction. Prior synthetic1record fixtures were insufficient; do not infer production recovery from them.

Read-only live DB evidence: affected player owns1257buildings; sector4_4 holds2586buildings, about4.1MB JSON. Existing200record pages require7+13serial round trips. Actual matching own-building GETlogs show8–19second aborted page responses. Concurrent private-history requests take13–54seconds and compete in the same5slot read queue while the loading screen is up. No auth token was minted or used; log extracts are restricted to request URL/status/duration, no credentials.

Scope: explicitly opt startup own/zone building INITIAL snapshots into complete bounded3worker pagination under existing5transport limit, with per-request timeout. Follow server totalPages to handle caps; preserve order and ALLrecord IDs; reject partial results on error. Realtime/background reads retain current policy. Defer private-history subscription/poll until world entry; preserve owner reset, silent baseline and all actual mail. Add non-secret startup diagnostics after5seconds (buildS20-P1, profile/own receipt, pending building/resource categories by sector).

Verification:1257+2586record representative fixtures (~4MB), server-clamped pages, order/IDcompleteness, failure/empty, actualadapter opt-in wiring, before/after actualbuiltApp with paginated payload and latencies. Lint/world/characterization/regression/build, guarded frontend-only atomic deployment. Do not claim user's incident resolved without a real target receipt or readable diagnostic confirmation.

Rollback /tmp/startup-pages-before-20261120; expected previousHTML4b2b4116654cfeee2e25568a23cd2cecc50329a94d382f4205497436b7363656. RiskHIGH adapterinitialreads, no schema/hooks/playerdata changes.

Confirmed additional retry classification defect: while a large initial RESTread is pending, an unavailable SSE connection invokes the same error callback and caused the initial-read wrapper to cancel/restart healthy RESThistory. Representative native fixture showed35own pages instead of7. Tag realtime-subscription errors in the canonical adapter and let existing SSEbackoff recover independently; initial-read retry ignores that transport-only error. Defer ghost-housekeeping full-history read until entry as another noncritical startup consumer.

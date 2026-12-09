# Presence clock correction

Evidence: App processPresenceDocs compares local Date.now against another
client's lastSeen. A viewer clock >2 minutes ahead hides all correctly timed
players, while the viewer is forcibly inserted into its own list. A sender
clock far ahead also occupies the top-200 query indefinitely. Server `updated`
and HTTP Date are independent of both clients' wall clocks.

Scope: use server `updated` for presence freshness and query ordering, and a
server clock anchored to HTTP Date plus monotonic elapsed time. Retain lastSeen
fallback for records without updated. Keep server updated authoritative during
JSON unwrapping. No schema, heartbeat, economy or auth changes. Existing initial
fetch/realtime/20-second fallback and failure retention remain unchanged.

Plan: pure presence clock helper and tests, PB afterSend clock observation and
unwrap preservation, App query/filter integration, TypeScript and regressions.
Rollback: restore frontend release. Risk HIGH (realtime display); no server writes.

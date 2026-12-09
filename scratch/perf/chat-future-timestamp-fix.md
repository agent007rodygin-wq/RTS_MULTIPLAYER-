# Chat future timestamps, 2026-11-17

Confirmed: arcadezc1hnt44n / arcade_cycle_1495779, sector 5-4, timestamp
1794934800000 (19:00 Kyiv), server created 2026-11-17 12:59:49Z.
Cause: client-supplied future timestamps sort last, overriding later messages.
Authorized: remove this notice and prevent recurrence. No schema changes.
Server create hook stamps receipt time in column and nested JSON; update hook
clamps future values. Covers other clients with incorrect clocks too.
Files: pb_hooks/chat_timestamp.pb.js, chat_timestamp_utils.js;
tests/world-streaming/chat-timestamp.test.mjs. HIGH risk (server hooks).
Server installed both files; one-shot bootstrap removed exact ID after checking
gameId and timestamp using $app.delete, then removed one-shot hook.
Incident: hooks hot-reload ran deletion before explicit restart; the non-idempotent
one-shot then failed bootstrap because record no longer existed. Removed it and
restarted service, API health 200. Do not reuse temporary cleanup hook.
Backup attempt occurred after hot-reload deletion and may contain no record;
original ID/text/time preserved above and in investigation output.
PASS targeted tests 2/2; full suites recorded in /tmp/chat-time-* logs.
Service active; row count for deleted ID 0. No frontend rebuild needed.
Rollback prevention: remove the two new chat_timestamp files. Existing valid
historical timestamps retained on update. Client local optimistic clocks can
briefly differ until server snapshot replaces the message.
Skills: systematic-debugging, basing-realtime-sync, pocketbase-contracts,
change-safety and verification. No unrelated data deleted.

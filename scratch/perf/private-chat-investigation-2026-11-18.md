# Published private chat investigation, 2026-11-18

Published asset checked: index-DiNI5X_D.js (pre-chat rollback client).

Confirmed code paths:
1. PrivateChatModal MD returns before hooks on closed state. Parent always renders memoized ID. Open/close changes hook execution path. Runtime consequence still needs browser reproduction.
2. Its scroll effect depends on b.length, where b is all privateMessages. It unconditionally calls scrollIntoView({behavior:'smooth'}). It does not distinguish active conversation, reading above bottom, or newly appended messages from other dialogs.
3. App private messages listener polls every 4000ms and compares message objects with !== before state update. Adapter snapshot data() returns {...data,id:finalId}, creating a new object per access (src/pocketbase.ts:958). Therefore reference guard cannot suppress identical nonempty snapshots. This is unnecessary full App state work, not proof of the entire frame delay cause.

User screenshots: ~45–47 FPS, p95 66–83ms, worst 100–116ms, 5–13 App renders/s. These establish stutter, not its CPU source.

Profiling constraints: /tmp/basingse_prod_auth.json unavailable. Existing Chromium profiler directory exists and has SingletonLock; do not remove lock or reuse an occupied profile without checking owner. No new credentials sought or printed.

No deployment or runtime source changes made during this investigation. Existing compiled rollback differs from current dirty source, so rebuilding source would restore unwanted changes. Use an isolated reproduction and a narrowly reviewed patch before publication.

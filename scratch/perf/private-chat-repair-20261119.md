# Private chat repair and chat4 reference

User: outgoing message appears, disappears, returns; requested design/features
from /home/uro/Рабочий стол/my projects/chat4 with own messages LEFT and partner
RIGHT; typing must not re-render game. The archive README warns of unrelated
changes; archived ChatModals.tsx matched starting current source. Retained its
mail/private modes, replies, reactions, emoji/stickers, expiring images,
lightbox, collapse and scroll controls. No full archive restore.

Confirmed causes:
- App.tsx optimistic send appended a message, but applyPrivateSnapshot replaced
  entire array before save appeared in server query.
- privateMessageText useState lived in App, onChange called global setter.
- input flex item had no min-width0 and long send label overflowed the dialog.

Fix boundaries (HIGH risk due optimistic/realtime path):
- App.tsx: transient pending map, server merge, old-poll revision fence and
  serialized polls, user/unmount guards, failure rollback, stable fresh send
  callback accepting draft argument. Existing DB shape, costs and modes intact.
- src/game/chat/privateMessageSync.js: authoritative server data + only pending
  outgoing entries; dedupe logical gameId/id, stable unchanged record/array refs.
- ChatModals.tsx: local composer state, immediate send lock, keep draft on
  failure and preserve newer draft on late ack; upload/compression context
  guards; current account/target metadata included in memo checks. Dialog fits
  dvh; own-left/other-right avatars and bubbles; input min-width0, short send.
- New tests private-message-sync, private-chat-composer, private-chat-poll.
- Browser fixture scratch/perf/private-chat-fixture.{html,tsx}, no real-player
  message sends. Plan docs/superpowers/plans/2026-11-19-private-chat-reconciliation.md.

Verification:
PASS lint0 errors, world46/46, characterization14/14, regressions9/9;
scoped diff --check clean, build successful with existing chunk-size warning.
Before/after tests: stale snapshot preserved pending; ack dedupes despite
changed timestamp; same polls retain reference; same text/different IDs stay
separate; typing zero parent callbacks; failure retains draft; double-send
blocked; newer draft retained; overlapping polls prevented; stale realtime/poll
and unmount fenced. Failing tests observed before fixes.
Browser actual component at1280x800,844x390,390x844,320x640: 0 parent renders
while typing per character, pending row count1 through delayed/stale snapshot,
ack count1, failure removes failed optimistic row and retains text, reply opens,
conversation switch clears draft; own-left/other-right measured, send input
width>=81px and button inside dialog. Screenshots inspected. Physical phone
and actual live-player conversation not exercised.
Fresh read-only reviewer found overlapping-poll race, reproduced with test,
serialized requests, reviewer rechecked tests and reported no blockers.
BLOCKED repository health PowerShell (pwsh absent). Existing unrelated working
changes preserved. No commits; no schema, economy, world/render-loop edits.
Skills: systematic-debugging, basing-performance, realtime-sync,
optimistic-commands, state-ownership, pocketbase-contracts, change-safety,
verification; writing-plans/executing-plans/TDD/review reception.

Deployment: index-CnE4zufY.js; build2ebe74eff838-20261119T071034.
Backup /opt/basingsecryptocity/backups/private-chat-20261119/index.html and
version.json; previous hashed assets retained. SHA256 guarded atomic index
switch after assets installed. Public hashes match built files, API healthy.
HTML8682716a444f11c7324377ac24dfe6c6204561473c1bc03592f5eacebcb5d19a
JSf2d4c371149c1ebe7caf2dfa8cb4a9c86980957b968497d7b7d1d2ea076e81c2
Rollback restore backed-up HTML/version. Local rollback only scoped hunks from
/tmp/game-App-before-private-chat.tsx and /tmp/game-ChatModals-before-private-chat.tsx.
No claim all game FPS hitches eliminated; verified keystroke isolation.

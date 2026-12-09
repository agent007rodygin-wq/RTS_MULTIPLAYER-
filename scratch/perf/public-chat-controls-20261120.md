# Public chat controls — 2026-11-20

Status: deployed and public HTTP verified. Risk HIGH (multiplayer deletion), user explicitly authorized own-message global deletion and other-message private hiding. No schema migration, bulk history cleanup, account/resource/monster changes.

## Delivered
- Players header aligned with tabs; sun opens opacity slider, outside click closes. Appearance/resize state local to ChatPanel and saved per account. Header, body and footer respond. Top-right triangular grip resizes within viewport.
- Reply arrows, persisted excerpts and jump/highlight to loaded original; shout confirmation also preserves reply. Original outside loaded history reports unavailable rather than showing unrelated content.
- Authenticated canonical public-chat action: author deletes globally; other users hide only themselves. Server JSON hiddenFor survives stale reaction writes. Native delete cannot bypass ownership. Genuine one-hour system cleanup retained with immutable system classification/time. Ordinary player loot is no longer incorrectly expired.
- Per-tab minimized unread badges and fully collapsed unique-message total; initial history/own sends quiet, live viewed shouts read in all tabs, account reset.
- Portal emoji picker stays within desktop/mobile viewport. Inline emoji32px/stickers64px, picker40px/56px. 67 animated WebP matte conversions retain original visible frames, durations/loop and interior white artwork; originals/codes retained, assets 2.29MB ->545KB.
- Compass reads fresh external draft store, appends Посмотрите сюда plus existing ТУТ coordinate link in active general/loot/clan tab; failure rolls back provisional message and restores draft only for initiating account.
- Thin rounded transparent-track scrollbars for messages, online players, picker.

## Source and rollback
Exact task baseline: /tmp/public-chat-before-20261120 (not git HEAD; workspace already dirty). Changes: App.tsx, index.html, src/components/game/ChatPanel.tsx, new usePublicChatControls.tsx, src/pocketbase.ts, chatEmojis.ts, publicChatSend.js, new publicChatUnread.js, new public_chat.pb.js/public_chat_utils.js, new assets public/Chat/transparent/*.webp, focused tests/fixtures/plan. Existing unrelated edits preserved; no commit/push.
Production backup: /opt/basingsecryptocity/backups/public-chat-controls-20261120/index.html. New hooks were absent previously; rollback removes only public_chat.pb.js/public_chat_utils.js and restores backup HTML, then restarts PocketBase. New hashed assets may remain inert. Installer /tmp/deploy-public-chat-controls.py has health-failure rollback and exact previous-HTML hash guard; assets first, HTML last atomic replacement.

## Verification
PASS npm run lint. PASS npm run test:world:170/170. PASS npm test:14 characterization scenarios. PASS check_regressions_worker6.mjs:9/9. PASS Vite frontend+fixture build with copyPublicDir:false. PASS scoped added-line whitespace; global dirty-tree whitespace findings predate this task. SKIPPED verify_repository_health.ps1 because pwsh unavailable.
PASS real local PocketBase0.36.8 empty synthetic DB: author binding, foreign native/global deletion denial, self hiding idempotence and stale PATCH protection, timestamps, genuine expired-system cleanup, fresh-system/spoof rejection, anonymous401. No production records used. Script /tmp/verify-public-chat-empty-local.py.
PASS CDP synthetic browser desktop1280x900 and mobile844x390/390x844: reply metadata+jump, delete scope both/self, outside dismissal, resize560x252->660x344, unread1+1=2/replayquiet, portal viewport bounds, emoji insertion, zero extra root renders while typing and opacity changes, zero JS exceptions. /tmp/public-chat-browser.mjs; screenshots /tmp/public-chat-desktop.png and /tmp/public-chat-mobile-844.png /tmp/public-chat-mobile-390.png. These are component smoke checks, not weak-hardware FPS benchmarks.
Independent reviewer found account-stale rollback and shout-reply omission; fixed with deferred failure/account test and actual extracted shout confirmation test. Follow-up caught live-shout unread copies; fixed and covered.
PASS live HTML exact build bytes and JS hash; emoji asset served as WebP; unauthenticated deletion endpoint401 without record mutation. Bundle index-DmOkgSFc.js, HTML SHA256 5e1b92a4ef1d259f845fee67bfd352e8aae9d483ce798fb155af042dd51b09b5.

Skills: basing navigation/change-safety/state-ownership/PocketBase contracts/content-assets/verification, Superpowers systematic-debugging/brainstorming/TDD/planning/parallel dispatch/requesting review/verification. Initial remote-test approval concern resolved by using entirely local empty DB; target subsequently verified by DNS and read-only SSH before approved staging/publication. No pending blocker.

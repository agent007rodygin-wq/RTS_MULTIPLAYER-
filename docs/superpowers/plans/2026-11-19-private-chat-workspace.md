# Private chat windows and appearance implementation plan

Goal: owner-requested transparency and local backdrop-blur sliders beside collapse, glowing contrasting receipts, compact independent minimized conversations with red unread badges. Owner selected blur only beneath the chat window. Existing draft isolation and world rendering performance must remain.

Architecture: UI-only workspace retains keyed window components, with at most one expanded conversation and any number minimized. Each mounted conversation owns its draft, scroll, expanded/minimized position, appearance and send context. Open requests get an explicit sequence so reopening the same chat restores it; account changes reset workspace. Compact default280x70-ish header and draggable screen-relative positions; expanded and compact positions retained separately. Background-only opacity (0–100% transparency) affects body/header/footer/border, never text or bubbles; local backdrop-filter0–16px, disabled when minimized, default0. Preferences local-browser per account/conversation, no server schema changes. Two transparent sun buttons reveal individually labelled sliders.

Messaging invariants: sends carry explicit recipient/mode context, preventing pending uploads or restoring old windows from using another active target. Read receipts move from global App open flag to expanded visible window callback; minimized/hidden document cannot mark incoming messages read. Existing server read writes/reactions/deletion remain canonical. Stable action refs and local draft subscribers retained; slider/typing/scroll do not cause App renders.

Tasks:
- [x] RED tests for window transitions/unread matching/appearance rules; implement bounded pure helpers.
- [x] Implement controlled-collapse modal presentation, appearance controls, compact sizing and read callback.
- [x] Add retained keyed workspace and explicit App open/send/read integration; no server fields changed.
- [x] Browser synthetic harness:3 conversations, draft restore, unread badge/no minimized read, independent drag, opacity+blur onlylocal, account reset, root render count while typing/sliding, mobile bounds; existing private chat flows.
- [x] Lint/world/characterization/worker/build, independent review and scoped diff. Deploy assets-first/index-last with backup.

Risk HIGH (read receipt lifecycle and explicit send context), no economy/auth/schema mutation. Rollback previous frontend entry/assets; old hashes kept. Applying existing project change-safety, state-ownership, realtime, performance and verification skills. Development source is dirty from prior authorized work; task-scoped snapshots above used as baseline, no broad restoration.

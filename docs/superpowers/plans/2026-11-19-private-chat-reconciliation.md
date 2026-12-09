# Private Chat Repair Implementation Plan

> **For agentic workers:** use superpowers:executing-plans inline; no commits.

**Goal:** private chat retains chat4 appearance/features without flickering outgoing messages or updating App on each keystroke; own left, other right.
**Architecture:** retain current ChatModals (identical to specified archive), move only its draft state into modal; canonical server records remain in App with a transient pending map and protected polling. No schema or economy changes.
**Tech Stack:** existing React19/TypeScript/PocketBase, Node tests, browser fixture.
**Spec:** user screenshots/request and chat4/README.txt; no full archive restore (contains unrelated changes).

## Global Constraints
- Preserve prior performance fixes, anonymous identity, mail/private separation, costs and read state.
- Keep current replies, reactions, images, lightbox, scroll controls and collapse.
- Existing dirty tree preserved; rollback copies in /tmp; no commits.
- Client pending messages never persisted as a separate authority.

## Review Focus
- Empty/stale server snapshot before persistence cannot drop pending message.
- Acknowledgement with adjusted server timestamp cannot duplicate outgoing message.
- Network failure must clear pending send and restore editable draft.
- Switching conversations during image upload must not send to the new recipient.
- Parent render count stays unchanged while typing; buttons fit mobile and desktop.

### Task 1: Pending/server reconciliation
Files: new src/game/chat/privateMessageSync.js, tests/world-streaming/private-message-sync.test.mjs; App.tsx subscription and send only.
- [x] Failing tests: preserve missing pending, dedupe ack by logical ID, unchanged snapshot preserves array identity, don't conflate two equal texts.
- [x] Implement mergePrivateMessageSnapshot(previous,incoming,pending) preserving previous refs for unchanged messages; pending removed only when confirmed by incoming; failed send removes pending and local message.
- [x] Guard poll results against server snapshots received since poll started; unsubscribe/user switch cleanup retains no previous-account pending data.
- [x] Pass tests. Keep send callback async boolean; text passed as argument, existing costs unchanged.

### Task 2: Isolated composer and layout
Files: ChatModals.tsx and App.tsx props, tests + browser fixture.
- [x] Failing component test: typing is local, own-left/other-right, footer does not overflow.
- [x] Move draft useState into modal. Async send clears only captured unchanged draft on success, retains on failure. Use ref lock for rapid duplicate clicks, recipient/session guard for uploads.
- [x] Keep latest send callback fresh despite memo. Do not add global typing state or global per-second timers.
- [x] Own message rows left, others right with corresponding avatar outside bubble. Fix flex min-width and responsive short send label; bound dialog to dvh.
- [x] Verify actual component in isolated Vite browser harness: delayed ack/stale snapshot, failure, input parent render count, responsive bounds and alignment.

### Task 3: Integration verification/review/deploy
- [x] lint, npm test, test:world, regression diagnostics, scoped diff checks; PowerShell if available.
- [x] Fresh review of final scoped diff (no global rewrites); fix relevant findings.
- [x] Build frontend, keep prior assets/index for rollback, deploy atomically, verify public hashes/API.
- [x] Report results and limits; never send test messages to actual players.

## Execution ledger
- Reference archive ChatModals.tsx equals starting current source; kept existing functions rather than overwriting game from backup.
- Reconciliation/typing tests failed before fixes and pass after.
- Reviewer found overlapping poll race; reproduced with actual extracted subscription (two concurrent polls), fixed serialization, test passes. Reviewer rechecked: no blockers.
- Browser fixture uses actual production modal and synthetic transport; no real-player test messages. Four sizes pass, zero parent rerenders while typing, pending never disappears, ack dedupes, failure retains draft, reply opens, conversation switch clears draft.
- PASS lint, world46/46, characterization14/14, regressions9/9, new scoped diff checks; PowerShell health blocked (pwsh absent).
- Ruling: keep standalone implementation in existing working tree with narrow backups; no commits and no archive-wide restore.

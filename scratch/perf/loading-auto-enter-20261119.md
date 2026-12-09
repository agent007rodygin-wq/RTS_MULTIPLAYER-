# Automatic loading completion and mobile orientation hint

Request: remove Press anywhere to begin; automatic entry at100% on all devices;
mobile loading screen recommends landscape. Source LoadingScreen.tsx had root
click-only entry and ready-state prompt. New useEffect enters once only when
user exists, critical loadingReady flag true and progress>=100. Track selection
retained, guarded against effect replay. Actual readiness remains authoritative;
displayed progress capped99 until ready, avoiding false100% while not ready.
Ready branch now continues normal progress UI until automatic unmount. Root
click handler/pointer cursor and Press anywhere text removed. Auth form intact.

Mobile hint is rendered during loader and shown only hover:none/pointer:coarse,
nonblocking fixed top notice, safe-area aware. Desktop hides it. No orientation
lock or user confirmation. Files LoadingScreen.tsx, index.html, test
loading-auto-enter.test.mjs. MEDIUM risk: client loading UI only.

Plan: reproduce missing automatic entry; exercise actual transpiled component
with controlled hooks; add one-shot effect, remove click prompt, mobile-only
style; verify rendering/state and responsive visibility; build/publish.
PASS: new tests3/3 (initial failure proved absent automatic entry); no early
entry at99/no auth/not-ready; effect replay once; rendered text has no click
prompt; premature100% hidden. World37/37, characterization14/14,
regressions9/9, lint0 errors. Scoped diff whitespace clean. Browser CSS fixture
verified desktop hint hidden, touch mobile landscape/portrait visible and in
viewport; screenshot inspected. No authenticated live-login claim.
Skills: systematic-debugging, basing-change-safety, basing-verification, TDD.
PowerShell health unavailable; build passes with existing large-chunk warning.

Published bundle index-B8HKnNyi.js; build2ebe74eff838-20261119T063512.
Previous HTML/version backed up at
/opt/basingsecryptocity/backups/loading-auto-20261119/.
Preserved older assets and all prior mobile CSS + fullscreen helper. JS/CSS
installed first, SHA256 guarded HTML switched atomically last. No backend/data
changes. Public HTML/JS fetched and hashes matched local; API healthy.
Rollback restore backup index/version referencing retained prior JS.
Local rollback LoadingScreen hunk from /tmp/LoadingScreen-before-auto-enter.tsx
and CSS hunk from /tmp/index-before-loading-hint.html, preserving other edits.
Deployment note: prior version.json was absent, so first guarded publish stopped
before changing assets/HTML; retried with optional metadata backup. Old index
was preserved; new version.json created. To rollback restore old HTML; no old
metadata file exists. Verified public hashes after successful retry:
HTMLc7548ef2b445046fd855bc688a5ab621e7f54e21f6beeb9b8f91362f5783bd8c,
JS80a1a0567d8d1c19ab797c0f95cd3beda439ba79f6a83f620f5c618fa57ae692.

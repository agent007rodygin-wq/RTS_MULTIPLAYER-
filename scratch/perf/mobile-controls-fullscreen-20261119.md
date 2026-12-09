# Mobile controls and fullscreen compatibility

Owner request: move City/Tablet closer to right edge, equal sizes and align;
fix fullscreen button. Mobile CSS final wrapper right2px, padding0, gap4;
both hitboxes52x64, both icons44x44 with same top baseline, City label12px.
Desktop layout retained. Existing home-indicator bottom inset respected.

Confirmed source bug: App.tsx fullscreen click unconditionally invokes
requestFullscreen().catch; absent Safari API throws before catch. Browser
compatibility uses feature detection, modern and webkit APIs, tolerates void
return values; denied/unsupported outcomes show explanatory dialog. Standalone
web app avoids unsupported instructions. iPhone Safari native fullscreen may
be unavailable; app cannot hide Safari chrome arbitrarily. Existing
apple-mobile-web-app-capable meta supports Home Screen launch.
Primary reference: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/

Implementation: public/game-fullscreen.js module installed by index.html,
scoped document capture handles only existing Toggle fullscreen button before
old bundled React handler. Keeps current production JS bundle unchanged;
future local builds also copy public module and preserve index include.
No unsafe minified-bundle patch or unrelated working-tree deployment.
Changed index.html, public/game-fullscreen.js, test fullscreen-control.test.mjs.
Risk MEDIUM (UI behavior only). No backend/gameplay changes. Rollback remove
script reference via backup HTML; helper file harmless when unreferenced.

PASS: lint0errors; world34/34; characterization14/14; regressions9/9.
New helper tests native entry/exit, prefixed void-return entry/exit,
unsupported/rejection, standalone. Browser fixture with actual CSS and module
verified sizes at1280x476,844x390,390x844 and unchanged desktop1920x1080;
unsupported API dialog opens, old handler not invoked, dialog closes.
Screenshot inspected. Physical Safari fullscreen not claimed. Exact new diff
reviewed, whitespace clean. PowerShell health unavailable; no full rebuild
needed for separate module + inline styles. Skills: systematic-debugging,
basing-change-safety, basing-verification, TDD.

Published with SHA256 guards, new module installed before atomic index switch.
Backup /opt/basingsecryptocity/backups/controls-fullscreen-20261119/index.html.
HTML4084cc413adcc45b1135f929996c9ab7a95bc8e51a2e6133924b1b5fe5f3a05d.
JS0acd9d6f8f897f40aa5e539f0a0072ffd02afbc70552dc3111f0d8f15f50a3df.
Public HTTPS fetched files match local hashes. No service restart required.

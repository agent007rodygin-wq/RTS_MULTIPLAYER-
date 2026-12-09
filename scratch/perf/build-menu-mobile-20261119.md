# Construction menu mobile sizing

Requested: desktop-style tablet fitting mobile screen. Cause: viewport width
and height clamped independently, causing stretched tablet/overflow on Safari.
CSS-only scoped mobile selector div:has(>.build-menu-header) fits original
960:700 tablet ratio in landscape using dvh; portrait uses available height.
Header grid prevents search/title/close overlaps. Body min-height:0 allows
independent sidebar/content scrolling. Three columns retained, desktop rules
unchanged. Other modal sizing tokens not modified.

LOW-risk reversible inline CSS, index.html only (+report). Live HTML patched
to preserve current JS references rather than ship unrelated local sources.
QA via Chromium controlled markup fixture using actual page CSS at 1280x476,
844x390,390x844,1920x1080: tablet and close-button bounds in viewport, desktop
960x700 unchanged. Landscape screenshot inspected. No physical Safari claim.
No new tests/build for stylesheet-only change. Exact diff and whitespace
reviewed. Backup /opt/basingsecryptocity/backups/build-menu-mobile-20261119/.
Live SHA256 4eace7f7f11253d5e4878e298b5183e7daefe8d6d3193e96006c1f5f5596b294.
Skills: systematic-debugging, basing-change-safety and verification.
Rollback: restore backed-up index.html. No gameplay changes.

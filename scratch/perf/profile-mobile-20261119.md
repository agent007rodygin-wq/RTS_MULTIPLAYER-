# Mobile personal-account sizing

User requested personal account tablet to fit mobile like desktop. Cause:
independent vw/vh clamps distort frame and leave lower controls outside view.
LOW risk CSS-only mobile rule scoped to wrapper with .profile-modal-header:
landscape aspect ratio960:700 fitted to dvh; portrait available height;
nonshrinking horizontally scrollable tabs; min-height0 scrollable content;
compact avatar64px and form spacing; prevent form inputs forcing overflow.
Desktop size/layout untouched. Previous mobile build menu and controls retained.

Changed index.html + this report. Skills: systematic-debugging,
basing-change-safety and verification. Exact appended CSS reviewed; scoped
diff --check clean. Chromium actual-styles markup fixture tested1280x476,
844x390,390x844,1920x1080; frame and close button fit, desktop960x700 unchanged.
Landscape fixture screenshot visually inspected. Not physical Safari/gameplay
verification. No new tests/build for reversible inline CSS; live HTML patched
to retain current bundled code instead of publishing unrelated working tree.

Backup /opt/basingsecryptocity/backups/profile-mobile-20261119/index.html.
Atomic publish with old/new SHA256 guard. Live new hash
 e416affa58327c6f4bdfbe9a00e01311be6d65ee0e09ef707a5873e3f97cb633.
Rollback: restore backup index. No gameplay, account fields or backend changes.

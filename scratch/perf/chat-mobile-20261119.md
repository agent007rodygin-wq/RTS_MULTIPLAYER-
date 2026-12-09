# Mobile chat sizing

Owner requested desktop-like mobile chat. Source evidence: existing media
rules hide .chat-players-sidebar, constrain max-height to28/30vh and shift
bottom48px; input flex item lacks min-width0, clipping last buttons.
LOW risk mobile-only CSS: restored players25% column (76..120px), flexible
messages area; 340..560px landscape width clamped to viewport, open height
180..300px; separate collapsed32px height; portrait full width above bottom
controls. Input min-width0, flex-basis0, fixed-size buttons; font16px avoids
Safari focus zoom. Preserves desktop styling and all existing chat behavior.

Changed index.html + this note. No gameplay or messages modified. Skills:
systematic-debugging, basing-change-safety and verification. Exact CSS diff
reviewed, no new whitespace issues. Chromium controlled markup fixture with
actual stylesheet verified1280x476,844x390,390x844,320x640,1920x1080: frame in
viewport, sidebar visible, input>40px, last button within chat boundary.
Landscape screenshot visually inspected. Not physical Safari verification.
No new runtime tests/build for reversible inline CSS. Live HTML patched
preserving current JS and previous mobile profile/build menu/corner fixes.

Backup /opt/basingsecryptocity/backups/chat-mobile-20261119/index.html.
SHA256-guarded atomic publish. Public HTML hash:
a01ec4939d7af28f08af6f705261132284ca8662111f0260d61b5ff38af0b8d1.
Rollback restore backup index. No backend changes.

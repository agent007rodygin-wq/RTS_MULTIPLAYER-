# Mobile bottom strip, 2026-11-19

User requested removal and immediate deployment. Cause: index.html mobile
media rule (max-width768 or max-height540) assigned full-width black gradient
and top border to .game-buttons-right. LOW risk CSS-only fix: transparent
background, border none. Buttons/layout and desktop styles preserved.
Changed index.html (two declarations). Used systematic-debugging and
basing-change-safety/verification. Exact scoped diff reviewed; new diff has
no whitespace errors. No new runtime tests for reversible styling.
Deployment patches the live HTML (two lines), preserving all CURRENT JS/CSS
bundle references; avoids shipping unrelated local code changed since Nov17.
Original live SHA256 3b2ec66daa1801a7dfded6931f8d0570a4a136aa11886b4207bf090c610405cd.
New live SHA256 52daae8fb0c4a9a8870e3b7e34811cceaa2a0abe87ff30c5c3413a8a8344e80c.
Backup /home/deploy/frontend-backups/20261119-mobile-transparent-panel/index.html.
Deploy user lost frontend write permission; used authorized Ubuntu sudo
install + atomic mv. API healthy. Browser debugger unavailable, so no live
mobile-browser visual claim. No build needed: changed only inline CSS in HTML.

Follow-up owner request: group City and Tablet in bottom-right on mobile,
matching desktop placement. Mobile wrapper left:auto, width:max-content,
right/bottom:max(8px, safe-area inset), flex-end alignment, 8px gap. Transparent
background retained. Only mobile rule changed; landscape image sizes retained.
LOW risk CSS-only; exact diff reviewed and no whitespace errors. No new tests
or build for inline CSS. Live current HTML patched, JS references preserved.
Backup /opt/basingsecryptocity/backups/mobile-corner-20261119/index.html.
Live SHA256 9ab456a56c936767347a96ee1b7530a92b2f57cdd58d73279c46d1332cbaf59c.
No physical iPhone visual check claimed. Owner explicitly requested mobile
placement, deployment authorization continues from preceding CSS request.

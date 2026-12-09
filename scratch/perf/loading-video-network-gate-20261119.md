# Loading video network gate — 2026-11-19

Implemented in LoadingScreen.tsx and src/game/ui/loadingVideoPolicy.js. Initial render is black GAME LOADING without a video element. No speed-test download. Video is allowed only with explicit saveData=false, effectiveType=4g, finite downlink >=10 Mbps and RTT <=150 ms while online. Unknown estimates fall back to black. Network downgrade, offline, error or stalled playback disables video; no late retry. Captured video cleanup pauses playback and clears src. Automatic ready/100% entry and mobile landscape hint remain.

Validation: focused tests 5/5; world tests 73/73; characterization 14 scenarios; worker regressions 9/9; TypeScript/lint and production build passed. Existing bundle-size warning remains. PowerShell repository-health check unavailable (pwsh absent).

Compiled real-component browser fixture: unsupported/unknown/slow3g/slow4g/save-data/offline each made zero MP4 requests. Fast path made one request intercepted before response body; error and downgrade removed video; restoring fast estimates did not retry. Auto-entry and media cleanup passed. Fixture and reproducible browser runner are under scratch/perf. Independent review found no blockers.

Deployment: assets installed before index, old hashed assets retained. Backup: /opt/basingsecryptocity/backups/loading-video-gate-20261119. Baseline rebuild reproduced previous live JS SHA256 ad6375675cab9af8d5bf2955572274e6defd758606c1ce69eb50435c7f612d01. Public deployed HTML SHA256 8faaf4f0813aa9baca8557d1ed9e690e65ca5f23aafcb68ef7c06d155c7938cd; JS index-Uino5--E.js SHA256 2d90b2c9f19f5c8a3633de218ebab21968dd1a1a198e585363ae56f8d53b7f10. Public API health returned 200.

Limit: connection values are browser estimates, not guaranteed throughput. Browsers without the API intentionally show the black loading screen. Existing movie asset is unchanged. No physical low-end laptop performance claim.

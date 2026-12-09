# Combo feedback / selection / build tabs — 2026-11-20

Deployed UI-only requested changes. MEDIUM risk; no balance/reward/timing/server/database change.

- Floating combo badge inner scale reduced20%, raised88CSSpx from existing anchor, clamp64px at viewport top. Other floating types unchanged; HUD unchanged.
- Mouse/touch canvas start clears native browser selection. Canvas and resource/player HUD nonselectable via scoped CSS; chat remains selectable. Normal focus/blur preserved (review rejected preventDefault; removed and browser regression verifies clicking field leaves chat input). Existing canvas drag initiation still executes.
- Build tab order: Жилье, Грядки, Дороги, Бизнес, Заводы, Декор, Буквы, Защита, Монстры, Клан, Подарки, Статуи, Спецальное, Античность. Category IDs/filters unchanged.

Files: App.tsx +4/-2; ComboJuiceOverlay.tsx +2/-2; BuildMenuModal.tsx +5/-5; ResourceBar.module.css +2/-0. Baseline /tmp/combo-menu-selection-before-20261120. Rollback production HTML /opt/basingsecryptocity/backups/combo-menu-20261120/index.html; retained previous hashed assets. No commit/push.

PASS tsc/lint,194 world tests,14 characterization scenarios,9/9 regression script,Vite build,scoped added-line whitespace. PASS native browser fixture: actual extracted canvas mouse/touch handlers clear selected text, click blurs focused draft and starts drag; resourcebar userSelectnone; chat selection available. Actual combo component anchor312 vs clickedY400, scale1.16 vs old1.45, rendered badge bottom349 above clickedY400. Actual build menu DOM first8 order verified. Zero JS errors. Screenshots /tmp/combo-feedback-above.png and /tmp/build-tabs-reordered.png. Script /tmp/combo-menu-browser.mjs. No redundant unit tests for cosmetic constants.

Live HTML and both JS/CSS exactly match final build: index-CYbDR3x0.js and index-CiivbYFO.css, HTML SHA3c054a6bc369885c932e1ffbc8c88df8383ec217e7dbc33ef0af0c3e1a937ae3. Frontend-only assets-first HTML-last atomic publication; no PB restart. Global dirty whitespace predates scope; PowerShell health check unavailable/not required for medium UI patch. Skills: change-safety, state ownership/performance, verification; existing systematic debug/brainstorm/planning/review workflow. No blockers.

# Pedestrian demo V0.1

Acceptance: opt-in browser demo, one local actor with four 2:1 dimetric views and
30 fps skeletal idle/walk sprite loops. Find a short route on the loaded map
using contiguous unobstructed pavements. Show controls only with
`?pedestrian-demo=1`. Store no state on the server.

Current renderer: `src/world.js` defines 256×128 tiles. `App.tsx` projects
`(x-y, x+y)` with half-tile dimensions, draws ground first and sorts standing
objects by depth. The spatial indices account for occupied tiles, including
airports. Use these indices and the standing object draw pass.

Implementation order: bake and inspect the CC0 rig, add the local route and
animation controller, integrate at the existing depth threshold, then check
the real game renderer in Chromium with map data and collect a screenshot.
Rollback: discard the demo module/assets and its optional canvas hook.

## Запуск

Запустить обычный локальный клиент (`npm run dev`) и открыть его с
`?pedestrian-demo=1`. Подвести камеру к свободным соседним тротуарам.
Панель появится справа внизу. Если рядом есть квадрат 2×2, житель обходит
его. При наличии только пары подходящих клеток ходит туда и обратно.
Пауза в каждой вершине составляет 2–4 секунды.

## Модель и экспорт

Источник обеих сцен — одна модель Sam от Innerscene, CC0, на основе
MakeHuman/MPFB. Использованы оригинальные сетка, скелет из 56 костей и две
скелетные анимации. В Blender адаптированы материалы волос, одежды и обуви,
добавлены три площадных источника света и ортографическая камера с углом
возвышения 30°. Азимуты камеры разнесены на 90°, дают четыре ракурса
с отношением проекции 2:1 и вертикальной осью без наклона.

- [Sam WALK](https://www.innerscene.com/tools/library/3d-parts/relaxed-walk-sam-3d-person-animated-732f1206)
- [Sam IDLE](https://www.innerscene.com/tools/library/3d-parts/idle-standing-sam-3d-person-animated-1f9f1217)

Для повторного экспорта сохранить исходные GLB как `walk.glb` и
`idle.glb` в каталог `PED_SOURCE`, задать путь `PED_FRAMES` и запустить
`blender -b --factory-startup --python specs/pedestrian-demo/render.py`.
Затем запустить `python3 specs/pedestrian-demo/pack.py /path/to/frames public/pedestrian-demo`.

IDLE — 180 кадров за 6 секунд. WALK — 60 кадров за 2 секунды.
Обе последовательности по 30 кадров/с в каждом направлении.
Позиция привязки — проекция точки на земле между ногами.
При базовом зуме высота силуэта около 40 px. Скорость маршрута
около 1,3 м/с в масштабе модели. Кости стоп в IDLE неподвижны.
Выборка положения опорной стопы WALK по 30 кадрам/с совпадает с
компенсацией 1,3 м/с с точностью до 0,001 м. Дискретность кадров
и переход между IDLE и WALK могут быть заметны при увеличении.

## Проверки и ограничения

В локальном Chromium игра отрисовала копию существующего квартала
с 289 записями объектов вокруг (936, 993). Проверены обе анимации,
четыре направления, переключатель видимости, маршрут и точка привязки,
а также визуальный масштаб на двух уровнях зума. Глубина обрабатывается
тем же отсортированным проходом Canvas, что и здания. Тест не охватывает
все варианты нависания сложных спрайтов. Поиск пути допускает только
свободные тротуары с прямыми соседями.

После прогрева p95 интервалов requestAnimationFrame за 150 кадров
составил 16,7–16,8 мс в выборках с включённым и выключенным персонажем.
До прогрева одна выборка дала 50 мс. Отправка drawImage заняла
до 0,1 мс на p95 в измерении JavaScript, это не время работы GPU.
Оба WebP вместе около 835 КиБ, развернутые RGBA около 22,5 МиБ.
Измерение относится к одному Chromium и одному кварталу.

TypeScript, девять регрессионных проверок и diff check прошли. Правила проекта:
basing-project-navigation, basing-change-safety, basing-content-and-assets,
basing-verification. Риск средний: дополнительный проход для одного спрайта
включается только параметром URL. Откат — убрать подключение демо в App.tsx.

## Production integration plan (owner approved)
One decorative resident belongs to the completed own town hall. Route searches
near that building, never follows the viewport. Missing/removed hall hides actor.
Reuse car camera-follow target and manual-pan cancellation. Click actor toggles
follow; hide preference cancels it. Store visibility locally per account only,
without extending server saves. Debug panel remains query-only.
Steps: controller lifecycle/hit area, town-hall anchor, profile toggle, browser
checks for click/pan/hide/reload, isolated build and atomic frontend deployment.
Risk MEDIUM; no economy, building data, backend or new dependencies. Rollback
by restoring previous frontend index; retain old hashed assets.

### Production result — 2026-12-07
PASS: normal launch (no demo query), IDLE/WALK, click-to-follow, drag cancellation,
settings toggle, local per-account persistence after reload. Chromium uses a local
copy of an existing map and a fixture town hall; no player data is written.
Reload interception produced two cancelled CDP request IDs, not app exceptions.
PASS: TypeScript; 9/9 worker regressions; diff check; isolated Vite build.
Existing oversized main-bundle warning remains. HIGH-only PowerShell health test
skipped: MEDIUM client-only change. No backend/schema/balance modifications.

Changed production files: App.tsx, src/components/game/ProfileModal.tsx,
src/game/pedestrian/demo.ts, public/pedestrian-demo/idle.webp and walk.webp.
Supporting files: this README, render.py, pack.py. Relative to previous deployed
snapshot: App integration 169 diff lines, profile 12 added lines; separate actor
module and two atlases. Existing unrelated worktree changes excluded from build.
Skills: basing-project-navigation, basing-change-safety, basing-state-ownership,
basing-content-and-assets, basing-performance, basing-verification.

Deployed bundle index-KxVBtlvI.js. Both public domains returned exact HTML/bundle/
atlas SHA256 matches and healthy API. Backup:
/opt/basingsecryptocity/releases/20261207T204243Z-resident/index.html.
Owner approved implementation/build/deploy in the current request; no blockers.

Limits: one decorative local resident for the own completed town hall. Searches
up to 8 tiles away for connected free pavements; no eligible pair means no
resident until pavement becomes available. Does not animate an exit through the
hall door. No economy or population simulation. Visibility is saved on this
browser per account, not synchronized across devices. Hit area is a small
rectangle; overhanging foliage can visually cover it. Debug controls remain
available only via ?pedestrian-demo=1. Main interface gains only the requested
settings toggle. Performance measurements above refer to the earlier atlas demo.

## Connected walks — 2026-12-08
Approved: replace small closed loop with varied destinations on connected loaded
pavements; return to original spawn near hall every fourth trip. Bounded BFS
(up to 4096 reachable cells), no server writes, no road crossing. Replan at current
cell if next edge blocked; never reset to spawn due to distant obstacle. Retain
follow/settings/rendering. Verify graph reachability, detours, disconnected
islands, return home, controller movement and browser follow; isolated build
and frontend-only release with index rollback.

Connected walks verification: PASS TypeScript, 9/9 regressions, diff check,
`node tests/pedestrian/routes.mjs` (wall detour, isolated cell, bounded graph,
long connected path, continuous controller movement, periodic home return).
PASS Chromium map inspection and click-follow, drag cancellation, visibility
switch and reload persistence. Existing fixture CDP cancellation notices only.
Build PASS with existing large-bundle warning. Risk MEDIUM; HIGH-only health
script not required. Skills: change-safety and verification (navigation and
rendering context retained). Files for this pass: demo.ts, routes.mjs, README.md;
only controller code changes the deployed bundle. No backend/economy changes.
Release index-CK-cKG2t.js; backup 20261208T074731Z-resident-routes.
Remaining limit: disconnected pavement islands are not joined; BFS inspects up
to 4096 reachable loaded pavement cells. No road crossings or building visits.

## Sidewalks and destinations — 2026-12-08
User requests curb-side movement, junction crossings and taxi-like resident HUD
with origin/destination/purpose. Plan: four corner nodes per traversable tile;
straight-road edges follow street axis, T/X junctions allow crossings; existing
spatial occupancy blocks buildings. Use actual reachable owned-building approach
nodes as destinations, fall back to a named walk if none. HUD is informational;
no harvest/reward/population writes. Retain follow and visibility preference.
MEDIUM risk. Test graph crossing restrictions, controller and browser HUD, build
from previous release source, back up index and deploy only frontend changes.

Sidewalks delivery: confirmed source cause was tile-centre routing and exclusion
of road cells. Inspected supplied video frames at 5s and 30s. New network uses
four inset curb points per tile; straight-road traversals follow the road axis,
T/X junctions connect sides. Building approach goals include only actual owned
completed residential/business/farm/factory/storage/town-centre buildings.
Resident HUD reports task, origin, destination and status; closing stops follow.
Tasks are decorative visits, never harvesting or economy writes.

PASS: fresh TypeScript, 9/9 regressions, diff check, pedestrian tests (including
curb geometry, prohibited straight-road crossings, junction connectivity, real
wheat destination), isolated Vite build. Browser fixture confirmed wheat task,
click-follow, drag release, visibility and reload persistence. Visually inspected
curb position and HUD. The fixture blocks CDN Tailwind; screenshot applies HUD
position/colours inline only for visual inspection. Production uses existing
TaxiRideHud classes. CDP reload cancellation notices are fixture-only.

Changed: App.tsx integration/goals, demo.ts controller, new network.ts and
ResidentHud.tsx, tests/pedestrian/routes.mjs and this report. Skills used:
basing-change-safety, basing-verification and verification-before-completion;
MEDIUM risk. No backend changes; HIGH-only PowerShell check not applicable.
Existing Vite large-main-bundle warning retained. Owner continuation authorized
release. Bundle index-DLsdEaPn.js, rollback index saved in
/opt/basingsecryptocity/releases/20261208T080513Z-resident-curbs.

Known limits: visits end beside buildings, no entry/work animation; no vehicle
right-of-way or traffic-light logic, no bridge routes, no networked population.
Corner geometry is tile-based, not a pixel-perfect navigation mesh for every
custom artwork. Bounded search is 4096 corner nodes; distant unloaded areas
cannot be routed. Disconnected areas retain fallback walks. No additional
characters, economy or map changes were introduced.

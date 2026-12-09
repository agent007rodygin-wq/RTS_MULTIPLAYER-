# ПЛАН: Безопасность Basingse MMO — аудит + поэтапное внедрение

**Используемые навыки (по маршрутизатору AGENTS.md):** `basing-debug-investigation` (аудит), `basing-pocketbase-contracts`, `basing-state-ownership`, `basing-realtime-sync`, `basing-change-safety`, `basing-content-and-assets`, `basing-verification`. Файлы скиллов в `.zcode/` отсутствуют — применяю их доменные правила напрямую. Конституция прочитана: совместимость контрактов сохраняется, баланс не меняется, изменения поэтапные.

## Контекст (итог аудита, все находки верифицированы по исходникам)

**Критические:**
1. Бэкдор `GET /api/dev-token` — `pb_hooks/main.pb.js:1304` возвращает auth-токен ЛЮБОГО игрока без аутентификации.
2. Суперпользователь `admin@basingse.game / BaSingSe2024` захардкожен в 40+ трекаемых скриптах; в `docs/DEPLOY_ORACLE.md:42-45` сказано, что на Oracle пароль тот же.
3. `vite.config.ts:95` `sourcemap: true` — прод-сборка публикует полный исходный код (7.5 МБ .map с sourcesContent); `define` (строки 84-87) в-lined бы `GEMINI_API_KEY` в бандл (в src не используется — путь мёртв, но стоячая дыра).
4. Telegram-маршруты `/api/basingse/telegram-link`, `/claim-daily-reward`, `/complete-referral-tutorial` — без аутентификации, принимают `userId` из тела (IDOR/фрод ежедневных наград); `scripts/telegram_bot.mjs:2` — живой токен бота в репо.
5. Клиент пишет свою экономику напрямую (gold/rubies/energy/inventory через `updatePlayerResources`, App.tsx:8816) — сервер не пересчитывает; это структурная дыра, закрываемая только миграцией экономики на сервер (в roadmap, по образцу уже работающего tree-hit).
6. `npm test`-инфраструктура есть; `verify_repository_health.ps1` существует, но `pwsh` в системе нет — проверка будет помечена пропущенной с причиной.

**Уже хорошо:** рубка деревьев/сундуки/подарки — серверно-авторитетны; лес 50×50 — статическая маска 3.4 КБ (только раскладка), деревья виртуальные, полный дамп мира НЕ передаётся, респаун — серверный cron. Писать поверх этого не нужно — только задокументировать.

**Принято (после нереплики на вопросы):** dev-token удаляю полностью (обратимо через git); правила — скрипт с dry-run, живое применение только к локальному PB при его доступности; `npm run build` включён в верификацию (пишет только локальный `dist/`).

## Этапы

**Этап 0 — Гигиена секретов (MEDIUM).**
- 40+ корневых `*.mjs/*.cjs`: убрать дефолты `admin@basingse.game / BaSingSe2024` → `process.env.PB_ADMIN_EMAIL/PB_ADMIN_PASSWORD`, fail-fast с понятной ошибкой. Механическая правка, поведение скриптов не меняется.
- `scripts/telegram_bot.mjs`: токен только из `process.env.TELEGRAM_BOT_TOKEN`.
- `docs/DEPLOY_ORACLE.md`: пароли/пути ключей → ссылки на env/credentials-файл.
- Создать `.env.example` (PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD, PB_URL, TELEGRAM_BOT_TOKEN, VITE_PB_URL, VITE_DEBUG).
- `.gitignore`: добавить `data.db.backup*` (текущий шаблон не ловит бэкап 11.8 МБ с secrets SQLite).
- Проверка: `grep -r "BaSingSe2024" --tracked` → 0; `git diff --check`.

**Этап 1 — pb_hooks: критические серверные фиксы (HIGH).**
- Удалить `/api/dev-token` (main.pb.js:1304-1313).
- `pb_hooks/telegram_server_utils.js` (новый): чистый JS HMAC-SHA256 (goja не имеет Node crypto) + `validateTelegramInitData(initData, botToken, maxAge)` — HMAC-подпись, свежесть auth_date ≤24ч, извлечение user.id. Тестируется RFC 4231 векторами.
- Маршруты: `telegram-link` — требует Bearer-токен И (валидный initData ИЛИ заголовок `X-Internal-Secret` из env — совместимость с ботом, которому владелец задаст тот же env); `claim-daily-reward` — убрать fallback на body userId; `complete-referral-tutorial` — требовать auth; claim-daily обернуть в `$app.runInTransaction` (гонка двойной выдачи).
- `onRecordCreate('users')`: стартовая экономика фиксируется сервером (gold:100, rubies:10, energy:500 — те же текущие легитимные значения, баланс не меняется).
- Лёгкий in-memory per-token/IP throttle для дорогих маршрутов + `$app.logger()` логирование отклонённых запросов (без новых коллекций).
- Проверки: `npm run lint`; `node check_regressions_worker6.mjs`; `npm test`; `node tests/security/hmac_vectors_test.mjs` (новый); если локальный PB запущен — smoke: `/api/dev-token` → 404, unauth `telegram-link` → 401 (только негативные проверки, никаких записей).

**Этап 2 — Vite: сборка без исходников (MEDIUM).**
- `vite.config.ts`: `build.sourcemap: false`; удалить мёртвый `define`-блок с GEMINI_API_KEY; `esbuild: { drop: ['debugger'], pure: ['console.log','console.info','console.debug'] }` (error/warn остаются; build-time, на FPS не влияет).
- Обфускация: НЕ добавляю — минифицированный бандл без sourcemaps уже не раскрывает исходники; обфускаторы раздуют бандл и время парсинга (риск загрузки/FPS) без реальной защиты. Обоснование — в отчёте.
- Проверки: `npm run lint`; `npm run build`; аудит dist: отсутствие `*.map` и `*.ts`, grep dist на `BaSingSe2024`/токен бота/`AIza`/`initData`-секретов → 0; сравнение размера бандла.

**Этап 3 — PocketBase: правила и rate limits (HIGH, изменение схемы — мандат из задачи).**
- `scripts/secure_api_rules.mjs` (новый): читает живые правила через superuser API → сохраняет timestamped JSON-бэкап → показывает diff (dry-run по умолчанию) → `--apply`. Правила (совместимость сохранена):
  - все игровые коллекции: `list/view` → `'@request.auth.id != ""'` (анонимный мир/профили закрыт), `create/update/delete` → auth-only (клиентские deleteDoc работают); `users.create` остаётся публичным (регистрация), `users.delete` → null (только superuser); `tree_respawns` — null везде (сегодня null = superuser-only, фиксируем явно); `private_messages` — текущее правило не трогаем.
  - коллекционные данные не переименовываются, поля не меняются.
- Тот же скрипт: включение встроенных PB rate limits (умеренные лимиты collections API и auth).
- Применение: только к локальному PB при его доступности (после авто-бэкапа правил). Oracle — документированный шаг владельца после `pb_data` бэкапа.

**Этап 4 — Telegram Mini App (MEDIUM-HIGH).**
- Серверная валидация initData уже в Этапе 1. Клиент: `src/telegram/telegramWebApp.ts` (новый) — безопасное чтение `window.Telegram?.WebApp?.initData` (типизация, no-op вне Telegram); передача initData в claim/link вызовах (`DailyRewardModal.tsx:235` и точка вызова в App.tsx:9759).
- Проверки: `npm run lint`; вне Telegram — поведение идентично (no-op).

**Этап 5 — SECURITY_AUDIT_REPORT.md + итог (LOW).**
- Корень репо: обнаруженные уязвимости (с severity), что исправлено, что перенесено на сервер, что осталось доступным браузеру, как защищена БД и операции, сравнение архитектур леса (текущая маска-подход vs серверные чанки: текущая быстрее и уже не передаёт дамп — менять не нужно), защита ассетов (Caddy/Cloudflare рекомендации: dir listing off, hotlink-защита, rate-limit; без шифрования изображений — ключ всё равно в браузере; без водяных знаков), а также:
  - **Roadmap переноса экономики** (приоритет 1): производство/сбор дохода, рынок (серверная транзакция вместо клиентской), строительство/апгрейды (серверные таймстампы), монстры/урон — по образцу tree-hit + генерируемый `pb_hooks/building_economy_data.js` из data/buildings.ts (паттерн уже есть: `scripts/generate_gift_ruby_prices.py` → `gift_server_utils.js`).
  - **Действия владельца** (технически не могу выполнить): ротация superuser-пароля, токена бота, Firebase-ключа; проверка старых серверов 185.126.114.231/89.127.214.182; HTTPS на Oracle; бэкап pb_data перед применением правил на Oracle.
  - **Неустранимые риски**: клиент всегда видит отрисованные данные; XSS → localStorage-токен (14 дней); Tailwind с CDN; статические PNG скачиваемы.
- Финальное сообщение — по форме Completion Report (AGENTS.md).

## Верификация по этапам
Каждый этап: `npm run lint` + `git diff --check`. HIGH-этапы дополнительно: `node check_regressions_worker6.mjs`, `npm test`, для Этапа 2 — `npm run build` + аудит dist, для Этапа 3 — dry-run diff перед apply + сохранённый JSON-бэкап правил. `verify_repository_health.ps1` — пропущен (pwsh отсутствует в системе), фиксирую в отчёте. Коммитов и push нет.

## Не входит в этот проход (roadmap, требует отдельных проходов по конституции)
Миграция сбор дохода/рынка/строительства/боёв на сервер (приоритет 1 в отчёте, включая обновление `KNOWN_BUGS.md`/`PROJECT_DECISIONS.md` при реализации); Tailwind CDN → локальная сборка; поле `data` JSON на users (поле-харден); привязка модераторских прав ban/curse к роли.

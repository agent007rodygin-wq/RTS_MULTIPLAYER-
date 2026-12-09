routerAdd('POST', '/api/basingse/incident-events', function(e) {
    const security = require(__hooks + '/security_utils.js');
    if (!security.checkRateLimit('incident:' + e.auth.id, 6)) return e.json(429, { ok: false });

    const stages = {
        startup: ['boot', 'auth', 'profile', 'own_buildings', 'zone', 'ready', 'waiting', 'retry', 'error'],
        chat: ['delivery', 'recovery', 'read_receipt'],
        tree: ['hit'],
        garden: ['collect_paint', 'start_paint', 'action'],
        upgrade: ['write'],
        production: ['start_write'],
        explosion: ['start'],
        theft: ['energy', 'reward', 'target'],
        map: ['long_frame', 'pan_window', 'building_merge'],
        client: ['script', 'asset', 'unhandled'],
    };
    const outcomes = ['start', 'ok', 'failed', 'slow', 'timeout', 'recovered'];
    const events = (e.requestInfo().body || {}).events;
    if (!Array.isArray(events) || events.length < 1 || events.length > 24) return e.json(400, { ok: false });
    const receivedAt = Date.now();
    const rows = [];
    for (const event of events) {
        if (!event || typeof event.area !== 'string' || !Object.prototype.hasOwnProperty.call(stages, event.area) ||
            stages[event.area].indexOf(event.stage) < 0 || outcomes.indexOf(event.outcome) < 0 ||
            typeof event.session !== 'string' || !/^[a-z0-9-]{1,36}$/.test(event.session) ||
            !Number.isFinite(event.at) || Math.abs(receivedAt - event.at) > 86400000) continue;
        const row = { session: event.session, at: event.at, area: event.area, stage: event.stage, outcome: event.outcome };
        if (event.area === 'map' && event.stage === 'pan_window') {
            const pan = event.pan;
            if (event.outcome !== 'ok' || !pan || typeof pan.build !== 'string' ||
                !/^index-[A-Za-z0-9_-]{1,64}$/.test(pan.build) ||
                (pan.mode !== 'keyboard' && pan.mode !== 'drag') ||
                !Number.isInteger(pan.elapsedMs) || pan.elapsedMs < 6000 || pan.elapsedMs > 8000 ||
                !Number.isInteger(pan.frames) || pan.frames < 3 || pan.frames > 4000 ||
                !Number.isInteger(pan.delayedFrames) || pan.delayedFrames < 0 || pan.delayedFrames > pan.frames ||
                !Number.isInteger(pan.p95Ms) || pan.p95Ms < 0 ||
                !Number.isInteger(pan.maxMs) || pan.maxMs < pan.p95Ms || pan.maxMs > 2000) continue;
            row.pan = {
                build: pan.build, mode: pan.mode, elapsedMs: pan.elapsedMs, frames: pan.frames,
                delayedFrames: pan.delayedFrames, p95Ms: pan.p95Ms, maxMs: pan.maxMs,
            };
        }
        if (event.area === 'map' && event.stage === 'long_frame' && event.frame) {
            const frame = event.frame;
            const within = (value, maximum) => Number.isInteger(value) && value >= 0 && value <= maximum;
            if (within(frame.logicMs, 10000) && within(frame.canvasMs, 10000) &&
                within(frame.entities, 100000) && within(frame.animations, 100000)) {
                row.frame = {
                    logicMs: frame.logicMs, canvasMs: frame.canvasMs,
                    entities: frame.entities, animations: frame.animations,
                };
            }
        }
        if (event.area === 'garden' && event.stage === 'action' &&
            typeof event.traceId === 'string' && /^[0-9a-f-]{36}$/.test(event.traceId) &&
            Number.isInteger(event.queueMs) && event.queueMs >= 0 && event.queueMs <= 300000) {
            row.traceId = event.traceId;
            row.queueMs = event.queueMs;
        }
        if (Number.isFinite(event.ms)) row.ms = Math.max(0, Math.min(300000, Math.round(event.ms)));
        if (Number.isInteger(event.status) && event.status >= 100 && event.status <= 599) row.status = event.status;
        rows.push(row);
    }
    if (rows.length) console.log('[GameIncident] ' + JSON.stringify({ player: e.auth.id, receivedAt, events: rows }));
    return e.json(200, { ok: true });
}, $apis.requireAuth('users'), $apis.bodyLimit(8192));

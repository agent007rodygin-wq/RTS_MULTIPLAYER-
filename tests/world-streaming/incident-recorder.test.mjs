import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { createIncidentRecorder } from '../../src/game/diagnostics/incidentRecorder.js';
import { createMapPanSampler } from '../../src/game/diagnostics/mapPanSampler.js';

test('network failure retains technical events across reload and only the same account can send them', async () => {
    const values = new Map();
    const storage = { setItem: (key, value) => values.set(key, value), getItem: key => values.get(key) };
    const sent = [];
    const recorder = createIncidentRecorder({ storage });
    recorder.bind('alice');
    recorder.record('startup', 'profile', 'failed', 25000, 503);
    recorder.record('garden', 'action', 'timeout', 35000, 408);
    recorder.record('chat', 'private message text', 'failed');
    await recorder.flush(async () => { throw new Error('offline'); });
    const restored = createIncidentRecorder({ storage });
    restored.bind('alice');
    await restored.flush(async events => sent.push(...events));
    await restored.flush(async () => assert.fail('already acknowledged'));
    assert.equal(sent.length, 2);
    assert.equal(sent[0].status, 503);
    assert.equal(sent[0].ms, 25000);
    assert.equal(sent[1].stage, 'action');
    assert.equal(sent[1].outcome, 'timeout');
    assert.equal(sent[1].status, 408);
    assert.equal(sent[1].ms, 35000);
    recorder.bind('bob');
    await recorder.flush(async () => assert.fail('previous account events must not be uploaded'));
});

test('server emits only allowlisted fields and identifies the player from auth', () => {
    const source = readFileSync(new URL('../../pb_hooks/incident_recorder.pb.js', import.meta.url), 'utf8');
    let route;
    const lines = [];
    vm.runInNewContext(source, {
        routerAdd: (_, __, handler) => { route = handler; },
        $apis: { requireAuth() {}, bodyLimit() {} }, __hooks: '/fixture',
        require: () => ({ checkRateLimit: () => true }), console: { log: line => lines.push(line) },
    });
    const response = route({
        auth: { id: 'real-player' },
        requestInfo: () => ({ body: { events: [
            { session: 'test-1', at: Date.now(), area: 'chat', stage: 'delivery', outcome: 'slow', ms: 3570, message: 'PRIVATE_TEXT', player: 'forged' },
            { session: 'test-1', at: Date.now(), area: 'startup', stage: 'secret value', outcome: 'failed' },
            { session: 'test-1', at: Date.now(), area: 'map', stage: 'pan_window', outcome: 'ok',
                pan: { build: 'index-fps-example', mode: 'keyboard', elapsedMs: 6000, frames: 240,
                    delayedFrames: 120, p95Ms: 34, maxMs: 50, x: 'PRIVATE_COORDINATE' } },
            { session: 'test-1', at: Date.now(), area: 'map', stage: 'long_frame', outcome: 'slow', ms: 173,
                frame: { logicMs: 130, canvasMs: 19, entities: 180, animations: 90, note: 'PRIVATE_FRAME_VALUE' } },
            { session: 'test-1', at: Date.now(), area: 'garden', stage: 'action', outcome: 'timeout', ms: 35000, status: 408 },
            { session: 'test-1', at: Date.now(), area: 'upgrade', stage: 'write', outcome: 'recovered', ms: 12000 },
            { session: 'test-1', at: Date.now(), area: 'map', stage: 'pan_window', outcome: 'ok',
                pan: { build: 'https://invalid.example/private', mode: 'drag', elapsedMs: 6000,
                    frames: 240, delayedFrames: 350, p95Ms: 34, maxMs: 50 } },
        ] } }),
        json: (code, data) => ({ code, data }),
    });
    assert.equal(response.code, 200);
    assert.equal(lines.length, 1);
    const written = JSON.parse(lines[0].slice('[GameIncident] '.length));
    assert.equal(written.player, 'real-player');
    assert.equal(written.events.length, 5);
    assert.equal(written.events[0].ms, 3570);
    assert.deepEqual(written.events[1].pan, {
        build: 'index-fps-example', mode: 'keyboard', elapsedMs: 6000, frames: 240,
        delayedFrames: 120, p95Ms: 34, maxMs: 50,
    });
    assert.deepEqual(written.events[2].frame, { logicMs: 130, canvasMs: 19, entities: 180, animations: 90 });
    assert.deepEqual(written.events[3], {
        session: 'test-1', at: written.events[3].at, area: 'garden', stage: 'action',
        outcome: 'timeout', ms: 35000, status: 408,
    });
    assert.deepEqual(written.events[4], {
        session: 'test-1', at: written.events[4].at, area: 'upgrade', stage: 'write',
        outcome: 'recovered', ms: 12000,
    });
    assert.ok(!lines[0].includes('PRIVATE_FRAME_VALUE'));
    assert.ok(!lines[0].includes('PRIVATE_COORDINATE') && !lines[0].includes('invalid.example'));
    assert.ok(!lines[0].includes('PRIVATE_TEXT') && !lines[0].includes('forged'));
});

test('movement sampling records one tagged window per minute and resets on movement changes', async () => {
    const recorder = createIncidentRecorder();
    recorder.bind('render-fixture');
    const sample = createMapPanSampler('https://example.test/assets/index-fps-example.js', pan => {
        recorder.record('map', 'pan_window', 'ok', undefined, undefined, pan);
    });
    let now = 0;
    const run = (pairs, mode) => {
        for (let i = 0; i < pairs; i++) {
            sample(now += 16, mode);
            sample(now += 34, mode);
        }
    };
    sample(now, 'drag');
    run(90, 'drag');
    sample(now, null);
    sample(now, 'keyboard');
    run(90, 'keyboard');
    const received = [];
    const flush = () => recorder.flush(async events => received.push(...events));
    await flush();
    assert.equal(received.length, 0);

    run(30, 'keyboard');
    run(120, 'keyboard');
    await flush();
    assert.equal(received.length, 1);
    assert.deepEqual(received[0].pan, {
        build: 'index-fps-example', mode: 'keyboard', elapsedMs: 6000,
        frames: 240, delayedFrames: 120, p95Ms: 34, maxMs: 34,
    });

    now += 60000;
    sample(now, 'drag');
    run(120, 'drag');
    await flush();
    assert.equal(received.length, 2);
    assert.equal(received[1].pan.mode, 'drag');
});

test('does not report a production timing window for an unversioned development module', () => {
    const sample = createMapPanSampler('http://localhost:3000/App.tsx', () => assert.fail('unversioned'));
    for (let now = 0; now < 9000; now += 25) sample(now, 'drag');
});

test('slow building merges and slow frames have separate rate limits', async () => {
    let now = 100_000;
    const recorder = createIncidentRecorder({ now: () => now });
    recorder.bind('fixture');
    recorder.record('map', 'long_frame', 'slow', 150);
    recorder.record('map', 'building_merge', 'slow', 82);
    now += 1000;
    recorder.record('map', 'building_merge', 'slow', 91);
    now += 4000;
    recorder.record('map', 'building_merge', 'slow', 63);
    const received = [];
    await recorder.flush(async events => received.push(...events));
    assert.deepEqual(received.map(({stage, ms}) => [stage, ms]), [
        ['long_frame', 150], ['building_merge', 82], ['building_merge', 63],
    ]);
});

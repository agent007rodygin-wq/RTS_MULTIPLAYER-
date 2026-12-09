import assert from 'node:assert/strict';
import { test } from 'node:test';
import PocketBase from 'pocketbase';
import { createReadQueue } from '../../src/game/realtime/readQueue.js';
import { measureStartupPage, trackStartupWork } from '../../src/game/diagnostics/startupPageTimings.js';

test('PocketBase page timings separate queue, headers, transfer and JSON parsing', async () => {
    let now = 0;
    const samples = [];
    const pb = new PocketBase('https://startup-fixture.invalid');
    const queue = createReadQueue(1, 1000);
    let release;
    const blocked = queue.run(() => new Promise(resolve => { release = resolve; }), 'blocker');
    await Promise.resolve();
    const page = measureStartupPage(
        read => queue.run(read, 'startup buildings'),
        (signal, fetch) => pb.collection('buildings').getList(2, 500, { signal, fetch }),
        { scope: 'visible-buildings', page: 2, pageSize: 500 },
        sample => samples.push(sample),
        () => now,
        async () => {
            now += 9;
            return {
                ok: true, status: 200, url: 'https://startup-fixture.invalid',
                async text() { now += 21; return '{"items":[{"id":"fixture"}]}'; },
            };
        },
    );
    now = 30;
    release();
    await blocked;
    assert.equal((await page).items[0].id, 'fixture');
    assert.deepEqual(samples, [{
        scope: 'visible-buildings', page: 2, pageSize: 500,
        queueMs: 30, headersMs: 9, transferMs: 21, parseMs: 0, totalMs: 60,
        status: 200, records: 1, outcome: 'ok',
    }]);
});

test('a rejected or unstarted page still reports a failure without request data', async () => {
    let now = 0;
    const samples = [];
    const unavailable = new Error('sensitive request details');
    await assert.rejects(measureStartupPage(
        async () => { now = 30; throw unavailable; },
        () => assert.fail('an expired queued request must not start'),
        { scope: 'owned-buildings', page: 1, pageSize: 500 },
        sample => samples.push(sample),
        () => now,
    ), unavailable);
    assert.equal(samples[0].queueMs, 30);
    assert.equal(samples[0].outcome, 'failed');
    assert.equal(JSON.stringify(samples).includes('sensitive'), false);
});

test('startup work reports actual synchronous execution and preserves the updater result', () => {
    let now = 20;
    const samples = [];
    const buildings = [{ id: 'building' }];
    const apply = trackStartupWork('merge-buildings', value => {
        now += 8;
        return value;
    }, sample => samples.push(sample), () => now);
    assert.equal(apply(buildings), buildings);
    assert.deepEqual(samples, [{ scope: 'merge-buildings', startedAt: 20, totalMs: 8, outcome: 'ok' }]);
});

test('critical startup pages pass pending background reads in FIFO order', async () => {
    const queue = createReadQueue(1, 1000);
    const order = [];
    let release;
    const active = queue.run(() => new Promise(resolve => { release = resolve; }), 'active background');
    const enqueue = (label, priority = false) => queue.run(() => order.push(label), label, undefined, priority);
    const pending = [enqueue('background 1'), enqueue('startup 1', true), enqueue('startup 2', true), enqueue('background 2')];
    await Promise.resolve();
    assert.deepEqual(order, []);
    release();
    await Promise.all([active, ...pending]);
    assert.deepEqual(order, ['startup 1', 'startup 2', 'background 1', 'background 2']);
});

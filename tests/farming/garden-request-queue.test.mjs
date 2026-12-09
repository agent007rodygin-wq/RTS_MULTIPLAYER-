import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGardenRequestQueue } from '../../src/game/farming/gardenRequestQueue.js';

test('garden request queue limits concurrent writes and continues after a failure', async () => {
    const queue = createGardenRequestQueue(2);
    const releases = [];
    let active = 0;
    let maxActive = 0;
    const jobs = Array.from({ length: 4 }, (_, index) => queue.enqueue(() => new Promise((resolve, reject) => {
        active++;
        maxActive = Math.max(maxActive, active);
        releases.push(() => { active--; index === 0 ? reject(new Error('failed')) : resolve(index); });
    })));
    const settled = Promise.allSettled(jobs);
    await Promise.resolve();
    assert.equal(releases.length, 2);
    for (let completed = 0; completed < jobs.length; completed++) {
        while (!releases.length) await new Promise(resolve => setImmediate(resolve));
        releases.shift()();
    }
    assert.equal(maxActive, 2);
    const results = await settled;
    assert.equal(results[0].status, 'rejected');
    assert.deepEqual(results.slice(1).map(result => result.value), [1, 2, 3]);
});

test('garden requests waiting behind a stuck write time out and are never sent later', async () => {
    const queue = createGardenRequestQueue(1, 10);
    let releaseFirst;
    let laterRequestSent = false;
    const first = queue.enqueue(() => new Promise(resolve => { releaseFirst = resolve; }));
    const waiting = queue.enqueue(() => { laterRequestSent = true; });

    await assert.rejects(waiting, /GARDEN_QUEUE_WAIT_TIMEOUT/);
    releaseFirst();
    await first;
    await new Promise(resolve => setImmediate(resolve));

    assert.equal(laterRequestSent, false);
});

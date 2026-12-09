import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enqueueTreeHit } from '../../src/game/world/treeHitQueue.js';

test('a slow tree accepts at most one set of hits up to the remaining health', async () => {
    const pending = new Map();
    const replies = [];
    const healthByHit = [];
    const run = remainingHp => new Promise(resolve => {
        healthByHit.push(remainingHp);
        replies.push(resolve);
    });
    assert.equal(enqueueTreeHit(pending, 'tree', 3, run), true);
    assert.equal(enqueueTreeHit(pending, 'tree', 3, run), true);
    assert.equal(enqueueTreeHit(pending, 'tree', 3, run), true);
    assert.equal(enqueueTreeHit(pending, 'tree', 3, run), false);
    assert.equal(replies.length, 1);
    replies[0](2);
    await Promise.resolve();
    assert.equal(replies.length, 2);
    replies[1](1);
    await Promise.resolve();
    assert.deepEqual(healthByHit, [undefined, 2, 1]);
    replies[2](false);
    await Promise.resolve();
    assert.equal(pending.size, 0);
});

test('a failed or depleted hit discards queued clicks for that tree', async () => {
    const pending = new Map();
    let finish;
    enqueueTreeHit(pending, 'tree', 3, () => new Promise(resolve => { finish = resolve; }));
    enqueueTreeHit(pending, 'tree', 3, () => assert.fail('queued hit must be discarded'));
    finish(false);
    await Promise.resolve();
    assert.equal(pending.size, 0);
});

test('the third rapid click predicts depletion before the first server response', async () => {
    const pending = new Map();
    const predictions = [];
    let reply;
    const run = () => new Promise(resolve => { reply = resolve; });
    const predict = value => predictions.push(value);

    for (let i = 0; i < 3; i++) assert.equal(enqueueTreeHit(pending, 'tree', 3, run, predict), true);
    assert.deepEqual(predictions, [false, false, true]);

    reply(0);
    await Promise.resolve();
    assert.deepEqual(predictions, [false, false, true, false]);
    assert.equal(pending.size, 0);
});

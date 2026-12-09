import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLootWriteQueue} from '../../src/game/loot/lootWriteQueue.js';

test('loot writes use two slots, continue after rejection and check snapshots at dispatch', async () => {
    const enqueue = createLootWriteQueue(2);
    const started = [];
    let release;
    let reject;
    let known = false;
    const first = enqueue(() => new Promise(resolve => {started.push(1); release = resolve;}));
    const second = enqueue(() => new Promise((_, fail) => {started.push(2); reject = fail;}));
    const third = enqueue(() => {if (!known) started.push(3);});
    const fourth = enqueue(() => {started.push(4);});
    const failed = assert.rejects(second, /offline/);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(started, [1,2]);
    known = true;
    reject(Error('offline'));
    await Promise.all([failed,third,fourth]);
    assert.deepEqual(started, [1,2,4]);
    release();
    await first;
});

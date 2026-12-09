import assert from 'node:assert/strict';
import test from 'node:test';
import { retryLootWrite } from '../../src/game/loot/retryLootWrite.js';

test('destruction loot write retries transient failures and returns the successful result', async () => {
    let calls = 0;
    const result = await retryLootWrite(async () => {
        calls++;
        if (calls < 3) throw new Error('temporary network failure');
        return 'saved';
    }, { delayMs: 0 });

    assert.equal(calls, 3);
    assert.equal(result, 'saved');
});

test('destruction loot write does not retry an ambiguous or duplicate result', async () => {
    let calls = 0;
    await assert.rejects(retryLootWrite(async () => {
        calls++;
        throw new Error('do not retry');
    }, { delayMs: 0, shouldRetry: () => false }));
    assert.equal(calls, 1);
});

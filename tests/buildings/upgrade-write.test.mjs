import assert from 'node:assert/strict';
import { test } from 'node:test';
import { persistUpgradeWrite } from '../../src/game/buildings/upgradeWrite.js';

test('upgrade write confirms a committed update after its response is lost', async () => {
    let writes = 0;
    const result = await persistUpgradeWrite({
        write: async () => { writes++; throw new Error('network timeout'); },
        read: async () => ({ buildingId: 219, isConstructing: true, constructionEndTime: 12345 }),
        isApplied: current => current.buildingId === 219 && current.isConstructing && current.constructionEndTime === 12345,
        wait: async () => assert.fail('a confirmed write must not be retried'),
    });
    assert.equal(result.status, 'reconciled');
    assert.equal(writes, 1);
});

test('upgrade write retries an unchanged building after a transient failure', async () => {
    let writes = 0;
    const result = await persistUpgradeWrite({
        write: async () => { if (++writes === 1) throw new Error('network timeout'); },
        read: async () => ({ buildingId: 28, isConstructing: false }),
        isApplied: current => current.buildingId === 219 && current.isConstructing,
        wait: async () => {},
    });
    assert.equal(result.status, 'saved');
    assert.equal(writes, 2);
});

test('upgrade write does not retry a definitive permission rejection', async () => {
    let writes = 0;
    await assert.rejects(persistUpgradeWrite({
        write: async () => { writes++; throw Object.assign(new Error('forbidden'), { status: 403 }); },
        read: async () => ({ buildingId: 28, isConstructing: false }),
        isApplied: () => false,
        wait: async () => {},
    }), /forbidden/);
    assert.equal(writes, 1);
});

test('upgrade write refuses to replay over a newer server building state', async () => {
    let writes = 0;
    await assert.rejects(persistUpgradeWrite({
        write: async () => { writes++; throw new Error('network timeout'); },
        read: async () => ({ buildingId: 220, isConstructing: true }),
        isApplied: () => false,
        canRetry: current => current.buildingId === 28 && !current.isConstructing,
        wait: async () => {},
    }), /network timeout/);
    assert.equal(writes, 1);
});

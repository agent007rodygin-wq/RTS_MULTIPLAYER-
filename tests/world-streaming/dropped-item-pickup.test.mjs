import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
const source = readFileSync(new URL('../../pb_hooks/dropped_item_pickup.pb.js', import.meta.url), 'utf8');
function fixture(itemId, amount, failure = false) {
    const drop = { itemId, data: JSON.stringify({ amount }) };
    const player = { gold: 10, inventory: '{}', data: '{}' };
    const record = state => ({
        get: key => state[key],
        getString: key => String(state[key] ?? ''),
        set: (key, value) => { state[key] = typeof value === 'object' ? JSON.stringify(value) : value; },
        collection: () => ({ deleteRule: '' }),
    });
    let route;
    vm.runInNewContext(source, {
        routerAdd: (_, __, handler) => { route = handler; }, cronAdd() {},
        $apis: { requireAuth() {}, bodyLimit() {} }, __hooks: '',
        require: () => ({ saveAccount(tx, row) { tx.save(row); } }),
    });
    const app = { runInTransaction(run) {
        const before = [{ ...drop }, { ...player }];
        try {
            const dropRecord = record(drop);
            run({ findRecordById: name => name === 'users' ? record(player) : dropRecord,
                canAccessRecord: () => true, save: row => { if (failure && row === dropRecord) throw Error('save failed'); } });
        } catch (error) {
            Object.assign(drop, before[0]);
            Object.assign(player, before[1]);
            throw error;
        }
    } };
    return { drop, player, pickup: () => route({
        app, auth: { id: 'player' }, requestInfo: () => ({ body: { id: 'loot' } }), json: (_, body) => body,
    }) };
}
test('two pickup attempts award the single drop once and leave a tombstone', () => {
    const f = fixture(999, 20);
    assert.equal(f.pickup().collected, true);
    assert.equal(f.pickup().gone, true);
    assert.equal(f.player.gold, 30);
    assert.equal(JSON.parse(f.drop.data).amount, 0);
    assert.ok(JSON.parse(f.drop.data).collectedAt);
});
test('failed removal rolls back the loot reward', () => {
    const f = fixture(10004, 2, true);
    assert.throws(f.pickup, /save failed/);
    assert.equal(f.player.inventory, '{}');
    assert.equal(JSON.parse(f.drop.data).amount, 2);
});

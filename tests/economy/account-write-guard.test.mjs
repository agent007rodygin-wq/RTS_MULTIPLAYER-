import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const context = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL('../../pb_hooks/economy_guard.js', import.meta.url), 'utf8'), context);
const { guard } = context.module.exports;

function record(overrides = {}) {
    const fields = {
        gold: 720, rubies: 734, energy: 990, level: 3, glory: 123,
        reputation: 55, inventory: { wood: 10, flour: 20 }, data: {}, ...overrides
    };
    return {
        get: key => fields[key],
        getString: key => JSON.stringify(fields[key]),
        set: (key, value) => { fields[key] = key === 'inventory' || key === 'data' ? JSON.parse(value) : value; }
    };
}
function patch(live, incoming, body, admin = false) {
    return guard(live, incoming, body, admin, (key, reason) => { throw Error(key + ':' + reason); });
}

test('profile update from old tab cannot replace columns or mirrors with a stale snapshot', () => {
    const stale = { gold: 100, rubies: 10, level: 1, inventory: {}, glory: 0 };
    const incoming = record({ ...stale, data: { ...stale, color: 'blue' } });
    assert.equal(patch(record(), incoming, { data: { ...stale, color: 'blue' } }), false);
    for (const key of Object.keys(stale)) {
        assert.deepEqual(incoming.get(key), record().get(key));
        assert.deepEqual(incoming.get('data')[key], record().get(key));
    }
    assert.equal(incoming.get('data').color, 'blue');
});
test('legacy destructive changes fail even below the previous 50000 gold threshold', () => {
    for (const [key, value] of Object.entries({ rubies: 10, gold: 10, energy: 0, inventory: {}, reputation: 0, glory: 0, level: 1 })) {
        assert.throws(() => patch(record(), record({ [key]: value }), { [key]: value }), /missing_precondition/);
    }
});
test('checked purchase may land at 10, but a starter reset or stale duplicate cannot', () => {
    const body = { rubies: 10, _economyBefore: { rubies: 734 } };
    assert.throws(() => patch(record(), record(body), body), /starter_reset/);
    body._economyDelta = { rubies: -724 };
    assert.equal(patch(record(), record(body), body), true);
    assert.throws(() => patch(record({rubies:10}), record(body), body), /stale_balance/);
});
test('inventory compare checks quantities across all keys regardless of order', () => {
    const update = { inventory: { wood: 12, flour: 20 }, _economyBefore: { inventory: { flour: 20, wood: 10 } } };
    assert.equal(patch(record(), record(update), update), true);
    assert.throws(() => patch(record({ inventory: { wood: 10, flour: 21 } }), record(update), update), /stale_balance/);
});
test('legacy player with null inventory column retains their saved JSON inventory', () => {
    const live = record({ inventory: null, data: { inventory: { stone: 23 } } });
    const incoming = record({ inventory: null, data: {} });
    patch(live, incoming, { data: {} });
    assert.deepEqual(incoming.get('inventory'), { stone: 23 });
});
test('server does not allow ordinary clients to downgrade levels even on matching version', () => {
    assert.throws(() => patch(record(), record({level:1}), {level:1, _economyBefore:{level:3}}), /level_downgrade/);
});

test('matching snapshots cannot introduce negative balances or item counts', () => {
    const live = record();
    for (const [field, value] of [['gold', -1], ['energy', -1], ['inventory', { wood: -1, flour: 20 }]]) {
        const update = { [field]: value, _economyBefore: { [field]: live.get(field) } };
        assert.throws(() => patch(live, record(update), update), /invalid_value/);
    }
});

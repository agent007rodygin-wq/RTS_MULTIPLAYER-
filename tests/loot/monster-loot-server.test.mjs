import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const {buildMonsterRewards, deterministicDropId, isLethalMonsterDelete} = require('../../pb_hooks/monster_loot_utils.cjs');

test('lethal hut and gorynych deletions qualify, living monsters and ordinary buildings do not', () => {
    assert.equal(isLethalMonsterDelete({buildingId: 70001, hp: 0}), true);
    assert.equal(isLethalMonsterDelete({buildingId: 70003, hp: 40, pendingDamage: 40, isDestroying: true}), true);
    assert.equal(isLethalMonsterDelete({buildingId: 70003, hp: 40, pendingDamage: 39, isDestroying: true}), false);
    assert.equal(isLethalMonsterDelete({buildingId: 70003, hp: 0, isDestroying: false}), true);
    assert.equal(isLethalMonsterDelete({buildingId: 123, hp: 0}), false);
});

test('all ten configured monsters give their full coin reward and at least one full resource stack', () => {
    const guaranteed = [
        [70001, 10001, 20, 303],
        [70002, 10002, 22, 659],
        [70003, 10017, 2, 2035],
        [70004, 10035, 5, 3788],
        [70005, 10035, 8, 5839],
        [70006, 10026, 250, 816502],
        [70007, 10026, 22, 13538],
        [70008, 10026, 5, 13538],
        [70009, 10035, 4, 3260],
        [70010, 10044, 16, 13538],
    ];
    for (const [monsterId, resourceId, amount, coins] of guaranteed) {
        const rewards = buildMonsterRewards(monsterId, () => 0.99);
        assert.deepEqual(rewards, [
            {itemId: resourceId, amount},
            {itemId: 999, amount: coins},
        ], `monster ${monsterId}`);
    }
});

test('successful rolls use the requested resource IDs and stack sizes', () => {
    const expected = new Map([
        [70001, [[10001,20],[10008,10],[10009,5],[10041,4],[999,303]]],
        [70002, [[10002,22],[10013,8],[10010,3],[10004,2],[999,659]]],
        [70003, [[10017,2],[10003,2],[10024,4],[10044,3],[999,2035]]],
        [70004, [[10035,5],[10018,2],[10004,4],[10040,4],[999,3788]]],
        [70005, [[10035,8],[10027,2],[10004,7],[10044,14],[999,5839]]],
        [70006, [[10026,250],[10045,132],[10040,230],[10034,579],[999,816502]]],
        [70007, [[10026,22],[10045,12],[10040,21],[10043,8],[999,13538]]],
        [70008, [[10026,5],[10022,61],[10023,12],[10034,13],[999,13538]]],
        [70009, [[10035,4],[10011,2],[10003,6],[10045,2],[999,3260]]],
        [70010, [[10044,16],[10036,5],[10040,7],[10036,37],[999,13538]]],
    ]);
    for (const [monsterId, drops] of expected) {
        assert.deepEqual(buildMonsterRewards(monsterId, () => 0).map(({itemId,amount}) => [itemId,amount]), [...drops, [10051, 1]], `monster ${monsterId}`);
    }
});

test('frequent and rare resource rolls respect the chosen 75% and 15% thresholds', () => {
    const frequentOnly = buildMonsterRewards(70001, () => 0.74);
    assert.deepEqual(frequentOnly.map(drop => drop.itemId), [10001, 10008, 10009, 999]);
    const rareToo = buildMonsterRewards(70001, () => 0.149);
    assert.ok(rareToo.some(drop => drop.itemId === 10041));
    const rareMisses = buildMonsterRewards(70001, () => 0.15);
    assert.ok(!rareMisses.some(drop => drop.itemId === 10041));
});

test('a rare reward alone still includes one frequent resource', () => {
    const rolls = [0.99, 0.99, 0.99, 0.01];
    assert.deepEqual(buildMonsterRewards(70001, () => rolls.shift()), [
        {itemId: 10041, amount: 4},
        {itemId: 10001, amount: 20},
        {itemId: 999, amount: 303},
    ]);
});

test('all twelve monsters roll one bone independently at a 50% threshold', () => {
    for (let monsterId = 70001; monsterId <= 70012; monsterId++) {
        const hit = buildMonsterRewards(monsterId, () => 0.499);
        const miss = buildMonsterRewards(monsterId, () => 0.5);
        assert.deepEqual(hit.filter(drop => drop.itemId === 10051), [{itemId: 10051, amount: 1}], `hit ${monsterId}`);
        assert.deepEqual(miss.filter(drop => drop.itemId === 10051), [], `miss ${monsterId}`);
    }
});

test('server drop ids are deterministic PocketBase ids', () => {
    const first = deterministicDropId('death-1', 10017, 0);
    assert.match(first, /^[a-z0-9]{15}$/);
    assert.equal(deterministicDropId('death-1', 10017, 0), first);
    assert.notEqual(deterministicDropId('death-1', 10017, 0), deterministicDropId('death-2', 10017, 0));
});

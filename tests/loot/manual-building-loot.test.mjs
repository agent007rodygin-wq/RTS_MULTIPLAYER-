import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const catalog = require('../../pb_hooks/building_loot_catalog.cjs');

test('name-matched buildings use reference loot even when game and manual IDs differ', () => {
    assert.equal(catalog[397].coins, 13538); // Лесопилка 9; manual ID 404
    assert.deepEqual(catalog[397].frequent.map(({itemId, amount}) => [itemId, amount]), [[10026, 15], [10045, 8]]);
    assert.deepEqual(catalog[397].rare.map(({itemId, amount}) => [itemId, amount]), [[10044, 482]]);

    assert.equal(catalog[13701].coins, 13538); // Маленький снеговик; manual ID 137
    assert.deepEqual(catalog[13701].frequent.map(({itemId, amount}) => [itemId, amount]), [[10044, 21], [10036, 6]]);
    assert.deepEqual(catalog[13701].rare.map(({itemId, amount}) => [itemId, amount]), [[10036, 84]]);
});

test('every destructible non-monster has an explosion reward', () => {
    const withoutLoot = Object.entries(catalog)
        .filter(([, entry]) => !entry.coins && !entry.frequent.length && !entry.rare.length)
        .map(([id]) => Number(id));
    assert.deepEqual(withoutLoot, [50005]); // Natural, unbuildable mountain.
});

test('game-only letters, bridges, and airport receive conservative fallbacks', () => {
    assert.deepEqual(catalog[20045].frequent.map(({itemId, amount}) => [itemId, amount]), [[10001, 1]]);
    assert.deepEqual(catalog[500091].frequent.map(({itemId, amount}) => [itemId, amount]), [[10002, 5]]);
    assert.equal(catalog[7980051].coins, 1500000);
    assert.deepEqual(catalog[7980051].frequent.map(({itemId, amount}) => [itemId, amount]), [[10002, 20]]);
});

test('same-name manual variants are identified by durability or source image', () => {
    assert.deepEqual(catalog[401].rare.map(({itemId, amount}) => [itemId, amount]), [[10013, 2]]);
    assert.equal(catalog[801].coins, 3788);
    assert.deepEqual(catalog[801].frequent.map(({itemId, amount}) => [itemId, amount]), [[10035, 5], [10011, 2]]);
    assert.deepEqual(catalog[26401].frequent.map(({itemId, amount}) => [itemId, amount]), [[10026, 40], [10023, 96]]);
    assert.deepEqual(catalog[26501].frequent.map(({itemId, amount}) => [itemId, amount]), [[10026, 66], [10045, 35]]);
    assert.deepEqual(catalog[34101].frequent.map(({itemId, amount}) => [itemId, amount]), [[10044, 30], [10036, 8]]);
    assert.deepEqual(catalog[34201].frequent.map(({itemId, amount}) => [itemId, amount]), [[10022, 328], [10023, 62]]);
});

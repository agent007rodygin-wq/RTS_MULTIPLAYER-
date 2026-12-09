import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadBatch, consumeRecipe } from '../../src/game/railway/railCargo.js';

const oil = {10008: 300};
const quarry = {10005: 250, 10022: 3};
const petrol = {10009: 5};
const crusher = [{id: 10005, amount: 11}, {id: 10009, amount: 1}];

test('each batch takes a separate wagon, including two oil rigs', () => {
    const first = loadBatch([null, null, null], oil);
    const second = loadBatch(first, oil);
    assert.deepEqual(second, [oil, oil, null]);
    assert.notEqual(second[0], second[1]);
    assert.deepEqual(loadBatch(second, quarry), [oil, oil, quarry]);
    assert.equal(loadBatch([oil], quarry), null);
});

test('a missing catalyst leaves all cargo untouched', () => {
    const wagons = [quarry, null];
    assert.equal(consumeRecipe(wagons, crusher), null);
    assert.deepEqual(wagons, [{10005: 250, 10022: 3}, null]);
});

test('stone crusher consumes the petrol and stone but leaves other cargo aboard', () => {
    assert.deepEqual(consumeRecipe([quarry, petrol], crusher), [{10005: 239, 10022: 3}, {10009: 4}]);
});

test('recipe can draw from multiple wagons and frees emptied wagons', () => {
    const oilRecipe = [{id: 10008, amount: 11}];
    assert.deepEqual(consumeRecipe([{10008: 6}, {10008: 7}], oilRecipe), [null, {10008: 2}]);
});

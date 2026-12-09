import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPopulationHud } from '../../src/game/economy/populationHud.js';

test('house construction changes occupied workers, completion increases housing capacity', () => {
    const before = formatPopulationHud(1294, 4148);
    const constructing = formatPopulationHud(1317, 4148);
    const finished = formatPopulationHud(1294, 4163);

    assert.equal(before.housing, '4148 мест');
    assert.equal(constructing.housing, before.housing);
    assert.equal(constructing.occupied, '1317 занято');
    assert.equal(finished.housing, '4163 мест');
    assert.equal(finished.occupied, '1294 занято');
});

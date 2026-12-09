import assert from 'node:assert/strict';
import test from 'node:test';
import { createHousingCapacityLookup } from '../../src/game/economy/housingCapacity.js';
import { resolveLocalUpgradeTransformation } from '../../src/game/buildings/resolveLocalUpgradeTransformation.js';
import { resolveLocalConstructionCompletion } from '../../src/game/buildings/resolveLocalConstructionCompletion.js';

const oldHouse = { id: 219, upgradesTo: 220, stats: { populationBonus: 26 } };
const newHouse = {
    id: 220,
    stats: { populationBonus: 28, constructionTimeSeconds: 59049, durability: 9208 },
};
const definitions = new Map([[219, oldHouse], [220, newHouse]]);
const housingCapacity = createHousingCapacityLookup(definitions);

test('the same two houses keep 52 places during a saved upgrade and provide 56 after completion', () => {
    const now = 1796614702324;
    const residents = [1, 2].map(id => resolveLocalUpgradeTransformation({
        building: { id: String(id), buildingId: 219, isConstructing: false },
        sourceBuildingInfo: oldHouse,
        targetBuildingInfo: newHouse,
        now,
    }).projectedBuilding);
    const loaded = JSON.parse(JSON.stringify(residents));
    loaded[0].buildingId = '220';
    assert.equal(loaded.reduce((sum, building) => sum + housingCapacity(building), 0), 52);

    const completed = loaded.map(building => resolveLocalConstructionCompletion({
        building, now: building.constructionEndTime,
    }).completedBuilding);
    assert.equal(completed.reduce((sum, building) => sum + housingCapacity(building), 0), 56);
});

test('new construction and ambiguous predecessors do not provide interim housing', () => {
    const now = 1796614702324;
    const constructionEndTime = now + 59049 * 1000;
    assert.equal(housingCapacity({ buildingId: 220, isConstructing: true, constructionEndTime }), 0);
    const ambiguousCatalog = new Map([...definitions, [218, { ...oldHouse, id: 218 }]]);
    const ambiguousCapacity = createHousingCapacityLookup(ambiguousCatalog);
    assert.equal(ambiguousCapacity({
        buildingId: 220, isConstructing: true, constructionEndTime, lastAttackTime: now,
    }), 0);
});

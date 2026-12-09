import { strict as assert } from 'node:assert';
import test from 'node:test';
import { calculateGoldCapacity, BASE_GOLD_CAPACITY, QUEEN_EXTRA_CAPACITY } from '../../src/game/economy/coinStorageCapacity.js';

// Mock building definition lookup mimicking data/buildings.ts
const MOCK_BUILDINGS_DATA = new Map([
    [27, { id: 27, name: 'Хранилище монет', stats: { increasesGoldCapacity: 5500 } }],
    [41, { id: 41, name: 'Хранилище монет 2', stats: { increasesGoldCapacity: 8000 } }],
    [42, { id: 42, name: 'Хранилище монет 3 уровня', stats: { increasesGoldCapacity: 13000 } }],
    [44, { id: 44, name: 'Хранилище монет 4', stats: { increasesGoldCapacity: 23000 } }],
    [45, { id: 45, name: 'Хранилище монет 5', stats: { increasesGoldCapacity: 43000 } }],
    [46, { id: 46, name: 'Хранилище монет 6', stats: { increasesGoldCapacity: 83000 } }],
    [47, { id: 47, name: 'Хранилище монет 7', stats: { increasesGoldCapacity: 163000 } }],
    [48, { id: 48, name: 'Хранилище монет 8', stats: { increasesGoldCapacity: 323000 } }],
    [68, { id: 68, name: 'Хранилище монет 9', stats: { increasesGoldCapacity: 643000 } }],
    [69, { id: 69, name: 'Хранилище монет 10', stats: { increasesGoldCapacity: 1283000 } }],
    [75, { id: 75, name: 'Хранилище монет 11', stats: { increasesGoldCapacity: 2563000 } }],
    [97, { id: 97, name: 'Хранилище монет 12', stats: { increasesGoldCapacity: 5123000 } }],
    [152, { id: 152, name: 'Хранилище монет 13', stats: { increasesGoldCapacity: 10243000 } }],
    [176, { id: 176, name: 'Хранилище монет 14', stats: { increasesGoldCapacity: 20483000 } }],
    [250, { id: 250, name: 'Хранилище монет 15', stats: { increasesGoldCapacity: 40963000 } }],
    [301, { id: 301, name: 'Ратуша', stats: { durability: 500 } }], // No increasesGoldCapacity
]);

const getBuildingById = (id) => MOCK_BUILDINGS_DATA.get(Number(id));

test('Player with no storages gets default base limit of 1000', () => {
    const capacity = calculateGoldCapacity({
        buildings: [],
        getBuildingById,
    });
    assert.equal(capacity, 1000);
});

test('Player with one Level 1 storage gets 1000 + 5500 = 6500 limit', () => {
    const capacity = calculateGoldCapacity({
        buildings: [
            { id: 'b1', buildingId: 27, hp: 598 }
        ],
        getBuildingById,
    });
    assert.equal(capacity, 6500);
});

test('Player with string buildingId "27" correctly resolves and adds capacity', () => {
    const capacity = calculateGoldCapacity({
        buildings: [
            { id: 'b1', buildingId: '27', hp: 598 }
        ],
        getBuildingById,
    });
    assert.equal(capacity, 6500);
});

test('Player with Level 2 storage (id 41) gets 1000 + 8000 = 9000 limit', () => {
    const capacity = calculateGoldCapacity({
        buildings: [
            { id: 'b1', buildingId: 41, hp: 647 }
        ],
        getBuildingById,
    });
    assert.equal(capacity, 9000);
});

test('Multiple storages stack their capacities based on quantity and level', () => {
    const capacity = calculateGoldCapacity({
        buildings: [
            { id: 'b1', buildingId: 27, hp: 598 },  // +5500
            { id: 'b2', buildingId: 41, hp: 647 },  // +8000
            { id: 'b3', buildingId: 42, hp: 713 },  // +13000
        ],
        getBuildingById,
    });
    // 1000 + 5500 + 8000 + 13000 = 27500
    assert.equal(capacity, 27500);
});

test('Dead, tombstoned, or deleting storages do not contribute to capacity', () => {
    const capacity = calculateGoldCapacity({
        buildings: [
            { id: 'b1', buildingId: 27, hp: 598 },  // Alive (+5500)
            { id: 'b2', buildingId: 41, hp: 0 },    // Dead (0)
            { id: 'b3', buildingId: 42, hp: 713 },  // Tombstoned
            { id: 'b4', buildingId: 44, hp: 815 },  // Deleting
        ],
        getBuildingById,
        isBuildingAlive: (b) => (b.hp ?? 0) > 0,
        isBuildingTombstoned: (id) => id === 'b3',
        isBuildingDeleting: (id) => id === 'b4',
    });
    assert.equal(capacity, 6500);
});

test('Deduplication prevents double-counting if a building is in both local and snapshot maps', () => {
    const capacity = calculateGoldCapacity({
        buildings: [
            { id: 'b1', buildingId: 27, hp: 598 },
            { id: 'b1', buildingId: 27, hp: 598 }, // Duplicate
        ],
        getBuildingById,
    });
    assert.equal(capacity, 6500);
});

test('Queen gets royal capacity bonus', () => {
    const capacity = calculateGoldCapacity({
        buildings: [{ id: 'b1', buildingId: 27, hp: 598 }],
        getBuildingById,
        isQueen: true,
    });
    assert.equal(capacity, 6500 + QUEEN_EXTRA_CAPACITY);
});

test('Non-storage buildings (e.g. Town Hall) do not affect coin capacity', () => {
    const capacity = calculateGoldCapacity({
        buildings: [{ id: 'th', buildingId: 301, hp: 500 }],
        getBuildingById,
    });
    assert.equal(capacity, 1000);
});

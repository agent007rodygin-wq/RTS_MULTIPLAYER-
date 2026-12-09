import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMonsterRuntimeSnapshot } from '../../src/game/monsters/monsterRuntimeSnapshot.js';

const snapshot = (buildings) => buildMonsterRuntimeSnapshot({
    now: 1000, buildings, buildingData: [], monsterLastAction: new Map(),
    monsterAttackTime: new Map(), isMonsterHost: () => false,
    isWorldWrapped: false, pendingDestroyedIds: new Set(), maxMovesPerBatch: 6,
});

test('unchanged world reuses the tile index and position changes invalidate it', () => {
    const first = { id: 'road', buildingId: 1, x: 1, y: 2 };
    const second = { id: 'house', buildingId: 2, x: 1, y: 2 };
    const buildings = [first, second];
    const initial = snapshot(buildings).buildingsByTile;
    assert.deepEqual(initial.get('1,2'), buildings);
    assert.equal(snapshot(buildings).buildingsByTile, initial);

    second.x = 3;
    const moved = snapshot(buildings).buildingsByTile;
    assert.notEqual(moved, initial);
    assert.deepEqual(moved.get('1,2'), [first]);
    assert.deepEqual(moved.get('3,2'), [second]);

    buildings[1] = { ...second };
    const replaced = snapshot(buildings).buildingsByTile;
    assert.notEqual(replaced, moved);
    assert.equal(replaced.get('3,2')[0], buildings[1]);

    buildings.push({ id: 'third', buildingId: 3, x: 5, y: 6 });
    assert.deepEqual(snapshot(buildings).buildingsByTile.get('5,6'), [buildings[2]]);

    buildings.push({ id: 'excluded', buildingId: 50005, x: 8, y: 9 });
    const withExcluded = snapshot(buildings).buildingsByTile;
    assert.equal(withExcluded.has('8,9'), false);
    assert.equal(snapshot(buildings).buildingsByTile, withExcluded);
});

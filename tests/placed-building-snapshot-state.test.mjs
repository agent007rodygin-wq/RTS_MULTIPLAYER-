import assert from 'node:assert/strict';
import { mergePlacedBuildingSnapshotState } from '../src/game/buildings/mergePlacedBuildingSnapshotState.js';

const townHallIds = new Set([1, 2]);
const deletingIds = new Set();
const isBuildingDeleting = (id) => deletingIds.has(id);
const merge = (previous, nextBuildings, processedIds = new Set(nextBuildings.map((b) => String(b.id)))) =>
  mergePlacedBuildingSnapshotState({
    previous,
    nextBuildings,
    processedIds,
    isBuildingDeleting,
    deletingBuildingIds: deletingIds,
    townHallIds,
    currentUserId: 'me',
  });

assert.deepEqual(
  merge([{ id: 'old', buildingId: 20 }, { id: 'new', buildingId: 21 }], [{ id: 'old', buildingId: 20 }]),
  [{ id: 'old', buildingId: 20 }, { id: 'new', buildingId: 21 }],
  'keeps alive local additions missing from the server snapshot',
);

assert.deepEqual(
  merge([{ id: 'town-hall', buildingId: 1, ownerId: 'me' }], [{ id: 'other', buildingId: 20 }]),
  [
    { id: 'other', buildingId: 20 },
    { id: 'town-hall', buildingId: 1, ownerId: 'me' },
  ],
  'recovers an owned town hall during a temporary server snapshot gap',
);

deletingIds.add('deleting');
assert.deepEqual(
  merge([{ id: 'dead', buildingId: 20, hp: 0 }, { id: 'deleting', buildingId: 20 }], []),
  [],
  'does not preserve dead or deleting local entries',
);
deletingIds.delete('deleting');

assert.deepEqual(
  merge(
    [{ id: 'town-hall', buildingId: 1, ownerId: 'me' }],
    [{ id: 'town-hall', buildingId: 1, ownerId: 'me' }],
  ),
  [{ id: 'town-hall', buildingId: 1, ownerId: 'me' }],
  'does not duplicate a town hall already present in the server snapshot',
);

assert.deepEqual(
  merge(
    [{ id: 'destroying-town-hall', buildingId: 1, ownerId: 'me', isDestroying: true }],
    [],
  ),
  [{ id: 'destroying-town-hall', buildingId: 1, ownerId: 'me', isDestroying: true }],
  'keeps an existing destroying town hall through the normal local-building preservation path',
);

const previous = Array.from({ length: 16_000 }, (_, i) => ({ id: `b${i}`, buildingId: 20 }));
const nextBuildings = previous.slice();
const processedIds = new Set(nextBuildings.map((building) => String(building.id)));
const startedAt = performance.now();
const result = mergePlacedBuildingSnapshotState({
  previous,
  nextBuildings,
  processedIds,
  isBuildingDeleting: () => false,
  deletingBuildingIds: new Set(),
  townHallIds,
  currentUserId: 'me',
});
const elapsedMs = performance.now() - startedAt;
assert.equal(result.length, 16_000, 'large snapshot keeps its full size');
assert.ok(elapsedMs < 100, `16k state merge should finish under 100 ms on test host (got ${elapsedMs.toFixed(1)} ms)`);
console.log(`placed-building snapshot state tests passed; 16k merge ${elapsedMs.toFixed(1)} ms`);

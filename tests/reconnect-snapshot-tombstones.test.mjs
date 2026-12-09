import assert from 'node:assert/strict';
import { filterReconnectSnapshotBuildingsByTombstones } from '../src/game/buildings/filterReconnectSnapshotBuildingsByTombstones.js';

const buildings = [
  { id: 'visible-a' },
  { id: 'deleting' },
  { id: 'confirmed' },
  { id: '' },
  { id: 'visible-b' },
];

const fromSets = filterReconnectSnapshotBuildingsByTombstones({
  reconnectBuildings: buildings.values(),
  activeDeletingBuildingIds: new Set(['deleting']),
  activeConfirmedDeletedBuildingIds: new Set(['confirmed']),
});
assert.deepEqual(fromSets.visibleBuildings, [buildings[0], buildings[3], buildings[4]]);
assert.deepEqual(fromSets.suppressedBuildingIds, ['deleting', 'confirmed']);
assert.equal(fromSets.decision, 'suppress_tombstoned_buildings');

const fromIterables = filterReconnectSnapshotBuildingsByTombstones({
  reconnectBuildings: (function* () { yield* buildings; })(),
  activeDeletingBuildingIds: ['deleting'],
  activeConfirmedDeletedBuildingIds: ['confirmed'],
});
assert.deepEqual(fromIterables, fromSets, 'iterables and Sets have identical filtering behavior');

const largeSnapshot = Array.from({ length: 18_000 }, (_, i) => ({ id: `building-${i}` }));
const startedAt = performance.now();
const largeResult = filterReconnectSnapshotBuildingsByTombstones({
  reconnectBuildings: largeSnapshot.values(),
  activeDeletingBuildingIds: new Set(['building-9']),
  activeConfirmedDeletedBuildingIds: new Set(['building-17999']),
});
const elapsedMs = performance.now() - startedAt;
assert.equal(largeResult.visibleBuildings.length, 17_998);
assert.deepEqual(largeResult.suppressedBuildingIds, ['building-9', 'building-17999']);
assert.ok(elapsedMs < 100, `18k reconnect filter should finish under 100 ms (got ${elapsedMs.toFixed(1)} ms)`);
console.log(`reconnect snapshot tombstone tests passed; 18k filter ${elapsedMs.toFixed(1)} ms`);

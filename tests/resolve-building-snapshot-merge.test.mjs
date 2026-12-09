import assert from 'node:assert/strict';
import { isOlderBuildingSnapshot, resolvePlacedBuildingSnapshotMerge } from '../src/game/buildings/resolveBuildingSnapshotMerge.js';

const base = {
  currentUserId: 'me',
  now: 100_000,
  lastInteractionAt: 0,
  lastMoveAt: 0,
  localIsProtectedByCombat: false,
  stickyInteractionMs: 1_500,
  deletionProtectionMs: 20_000,
};

const unchangedServerBuilding = {
  id: 'ordinary', buildingId: 20, ownerId: 'other', x: 10, y: 12,
  lastAttackTime: 10, lastMoveTime: 20,
};
const unchanged = resolvePlacedBuildingSnapshotMerge({
  ...base,
  serverBuilding: unchangedServerBuilding,
  localBuilding: { ...unchangedServerBuilding },
});
assert.equal(unchanged.mergedBuilding, unchangedServerBuilding,
  'returns the server object directly when no local overlay or special preservation applies');
assert.equal(unchanged.decision, 'accept_server_update');

const timestampOverlay = resolvePlacedBuildingSnapshotMerge({
  ...base,
  serverBuilding: { ...unchangedServerBuilding, id: 'timestamp', lastAttackTime: 10 },
  localBuilding: { ...unchangedServerBuilding, id: 'timestamp', lastAttackTime: 40 },
});
assert.equal(timestampOverlay.mergedBuilding.lastAttackTime, 40,
  'keeps a newer local attack timestamp');

const townHallOverlay = resolvePlacedBuildingSnapshotMerge({
  ...base,
  serverBuilding: { id: 'town-hall', buildingId: 301, ownerId: 'me', hp: 100 },
  localBuilding: { id: 'town-hall', buildingId: 361, ownerId: 'me', hp: 200 },
});
assert.equal(townHallOverlay.mergedBuilding.buildingId, 361,
  'preserves a higher local Town Hall tier');

const trebuchetOverlay = resolvePlacedBuildingSnapshotMerge({
  ...base,
  serverBuilding: { id: 'trebuchet', buildingId: 703, ownerId: 'other', trebuchetFacing: 'east' },
  localBuilding: { id: 'trebuchet', buildingId: 703, ownerId: 'me', trebuchetFacing: 'west' },
});
assert.equal(trebuchetOverlay.mergedBuilding.trebuchetFacing, 'west',
  'keeps local defense state out of the fast path');

const latestProduction = {
  id: 'factory', buildingId: 676, ownerId: 'me', x: 10, y: 12,
  workState: 'finished', updated: '2026-12-02 12:00:02.000Z',
};
const olderProduction = {
  ...latestProduction, workState: 'working', workEndTime: 100_000,
  updated: '2026-12-02 12:00:01.000Z',
};
assert.equal(isOlderBuildingSnapshot(olderProduction, latestProduction), true);
assert.equal(isOlderBuildingSnapshot(latestProduction, olderProduction), false);
const staleProduction = resolvePlacedBuildingSnapshotMerge({
  ...base, now: 110_000,
  serverBuilding: olderProduction,
  localBuilding: latestProduction,
});
assert.equal(staleProduction.mergedBuilding, latestProduction,
  'a delayed working snapshot must not restore 20 workers after production finished');
assert.equal(resolvePlacedBuildingSnapshotMerge({
  ...base, now: 110_000,
  serverBuilding: { ...latestProduction, workState: 'working', workEndTime: 200_000,
    updated: '2026-12-02 12:00:03.000Z' },
  localBuilding: latestProduction,
}).mergedBuilding.workState, 'working',
  'a genuinely newer production cycle is accepted');

const largeSnapshot = Array.from({ length: 16_000 }, (_, i) => ({
  id: `b${i}`, buildingId: 20, ownerId: 'other', x: i, y: 0,
  lastAttackTime: 10, lastMoveTime: 20,
}));
const startedAt = performance.now();
for (const serverBuilding of largeSnapshot) {
  const result = resolvePlacedBuildingSnapshotMerge({
    ...base,
    serverBuilding,
    localBuilding: serverBuilding,
  });
  assert.equal(result.mergedBuilding, serverBuilding);
}
const elapsedMs = performance.now() - startedAt;
assert.ok(elapsedMs < 100, `16k ordinary snapshot records should resolve under 100 ms (got ${elapsedMs.toFixed(1)} ms)`);
console.log(`building snapshot resolver tests passed; 16k ordinary records ${elapsedMs.toFixed(1)} ms`);

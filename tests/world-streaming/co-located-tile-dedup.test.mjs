import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('            const tileDedup = new Map<string, PlacedBuilding>();');
const end = app.indexOf('            markMergePhase(\'deduplicate-by-id-and-tile\');', start);
assert.ok(start >= 0 && end > start);
const source = ts.transpileModule(`${app.slice(start, end)}\nglobalThis.result = dedupedBuildings;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

const kinds = new Map([[1, 'river'], [2, 'road'], [3, 'pavement'], [4, 'rail'], [5, 'bridge']]);
const tile = (id, buildingId, hp = 100) => ({ id, buildingId, x: 10, y: 20, hp, ownerId: 'player' });

function mergeTiles(newBuildings) {
  const context = {
    newBuildings,
    BONE_STEWARD_ID: 79999,
    getBuildingById: () => ({ stats: { isMonster: false } }),
    recentMoveInteractionRef: { current: new Map() },
    nowMs: 10000,
    STICKY_INTERACTION_MS: 1500,
    isRiverBuilding: id => kinds.get(id) === 'river',
    isRoadBuilding: id => kinds.get(id) === 'road',
    isPavementBuilding: id => kinds.get(id) === 'pavement',
    isRailBuilding: id => kinds.get(id) === 'rail',
    isGroundTileId: id => kinds.has(id) && id !== 5,
    bridgeAxis: id => kinds.get(id) === 'bridge',
  };
  vm.runInNewContext(source, context);
  return context.result;
}

test('server merge retains each legitimate layer at one map cell', () => {
  const buildings = [tile('river', 1), tile('road', 2), tile('pavement', 3),
    tile('rail', 4), tile('bridge', 5), tile('house', 6), tile('unit', 70001)];
  const result = mergeTiles(buildings);
  assert.deepEqual(Array.from(result, building => building.id), buildings.map(building => building.id));
});

test('server merge still deduplicates conflicts within a layer', () => {
  const result = mergeTiles([tile('road-dead', 2, 0), tile('road-live', 2),
    tile('house-dead', 6, 0), tile('house-live', 7)]);
  assert.deepEqual(Array.from(result, building => building.id), ['road-live', 'house-live']);
});

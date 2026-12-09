import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('            const appendReconnectSnapshotBuildings = (reconnectBuildings: Iterable<PlacedBuilding>) => {');
const end = app.indexOf('            appendReconnectSnapshotBuildings(serverZoneBuildingsRef.current.values());', start);
assert.ok(start >= 0 && end > start);
const source = ts.transpileModule(`${app.slice(start, end)}\nglobalThis.append = appendReconnectSnapshotBuildings;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function makeCase(building, localBuilding = building, attackTime = 0) {
  const normalized = [];
  const deleted = [];
  const merged = new Map();
  const context = {
    activeDeletingBuildingIds: new Set(),
    activeConfirmedDeletedBuildingIds: new Set(),
    localById: new Map([[String(localBuilding.id), localBuilding]]),
    merged,
    monsterAttackTimeRef: { current: new Map(attackTime ? [[String(building.id), attackTime]] : []) },
    monsterLastMoveTimeRef: { current: new Map() },
    findLocalMatchForServerBuilding: () => localBuilding,
    normalizePlacedBuildingHealth: candidate => { normalized.push(candidate); return candidate; },
    isOlderBuildingSnapshot: () => false,
    getBuildingById: () => ({ stats: { isMonster: true } }),
    spawnLootForBuilding: candidate => deleted.push(candidate.id),
    userRef: { current: null },
    isAuthReadyRef: { current: false },
  };
  vm.runInNewContext(source, context);
  context.append([building]);
  return { normalized, deleted, merged };
}

test('unchanged live record reuses its prior normalization', () => {
  const building = { id: 'static', buildingId: 100, x: 2, y: 3, hp: 100 };
  const result = makeCase(building);
  assert.equal(result.normalized.length, 0);
  assert.equal(result.merged.get('static'), building);
});

test('new revision and newer attack state still take the full merge path', () => {
  const prior = { id: 'static', buildingId: 100, x: 2, y: 3, hp: 100 };
  const revision = { ...prior, hp: 90 };
  assert.equal(makeCase(revision, prior).normalized.length, 1);
  assert.equal(makeCase(prior, prior, 10).normalized.length, 1);
});

test('dead record still runs destruction processing', () => {
  const dead = { id: 'dead', buildingId: 100, x: 2, y: 3, hp: 0 };
  const result = makeCase(dead);
  assert.deepEqual(result.deleted, ['dead']);
  assert.equal(result.merged.size, 0);
});

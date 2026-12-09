import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('            let serverTraceIds: Set<string> | undefined;');
const end = app.indexOf('            // FIX: Clear workState for cannons', start);
assert.ok(start >= 0 && end > start);
const source = ts.transpileModule(`${app.slice(start, end)}\nglobalThis.result = localOnlyBuildings;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function run(previous, serverBuildings, traceReads) {
  const merged = new Map(serverBuildings.map(building => [String(building.id), building]));
  const originalValues = merged.values.bind(merged);
  merged.values = () => { traceReads.count++; return originalValues(); };
  const context = {
    prev: previous,
    merged,
    optimisticBuildDocIdByTempIdRef: { current: new Map() },
    isBuildingTombstoned: () => false,
    TOWN_HALL_IDS: [100],
    currentUserId: 'owner',
    isMyBuilding: building => building.ownerId === 'owner',
    user: { uid: 'owner' },
    GUEST_ID: 'guest',
    lastServerSyncRef: { current: new Map() },
    nowMs: 10000,
  };
  vm.runInNewContext(source, context);
  return Array.from(context.result, building => building.id);
}

test('unchanged server buildings skip the trace scan and are not duplicated', () => {
  const building = { id: 'one', buildingId: 1, ownerId: 'owner', hp: 100 };
  const reads = { count: 0 };
  assert.deepEqual(run([building], [building], reads), []);
  assert.equal(reads.count, 0);
});

test('new local placement survives until server acknowledgement', () => {
  const local = { id: 'temp', tempId: 'trace-1', buildingId: 1, ownerId: 'owner', hp: 100, isLocal: true };
  const reads = { count: 0 };
  assert.deepEqual(run([local], [], reads), ['temp']);
  assert.equal(reads.count, 1);
  assert.deepEqual(run([local], [{ id: 'saved', clientBuildTraceId: 'trace-1' }], { count: 0 }), []);
});

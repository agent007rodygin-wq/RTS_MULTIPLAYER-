import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf("} else if (updatedB.workState === 'working' && updatedB.workEndTime && now >= updatedB.workEndTime)");
const end = source.indexOf('} else if (Number(updatedB.buildingId) === TREBUCHET_ID', start);
const block = ts.transpileModule('if (false) {\n' + source.slice(start, end) + '}', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function simulateResetTick(startPending) {
    const building = { id: 'pond', ownerId: 'player', workState: 'working', workEndTime: 1000, gardenHarvestPhase: 'resetting' };
    const worldBuilding = { ...building };
    const writes = [];
    const tick = new Function('updatedB', 'b', 'updateBuildingDocSafe', 'startPending', `
        const now = 1001, RUNTIME_AUDIT_ENABLED = false;
        let stateChanged = false, structuralStateChanged = false;
        const isAuthReadyRef = {current: true}, userRef = {current: {uid: 'player'}};
        const optimisticBuildDocIdByTempIdRef = {current: new Map()};
        const gardenActionsInFlight = {current: new Set(startPending ? ['player:pond'] : [])};
        const reserveWorkCompletion = () => true;
        const deleteField = () => null;
        ${block}
    `);
    tick(building, worldBuilding, (...args) => writes.push(args), startPending);
    return { building, worldBuilding, writes };
}

test('expired garden reset keeps its timer until the server confirms level one', () => {
    const { building, worldBuilding, writes } = simulateResetTick(false);
    assert.equal(writes.length, 1);
    assert.equal(writes[0][1]._workCompletionDeadline, 1000);
    for (const current of [building, worldBuilding]) {
        assert.equal(current.workState, 'working');
        assert.equal(current.workEndTime, 1000);
    }
});

test('reset completion waits for the start response even if realtime arrives first', () => {
    const { writes } = simulateResetTick(true);
    assert.equal(writes.length, 0);
});

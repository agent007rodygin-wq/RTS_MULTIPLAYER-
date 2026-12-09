import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const modal = readFileSync(new URL('../../src/components/game/SelectedBuildingModal.tsx', import.meta.url), 'utf8');
const start = app.indexOf('    const handleRepair =');
const end = app.indexOf('    const handleRepairAllBuildings', start);
const costStart = modal.indexOf('export const calculateRepairCost');
const costEnd = modal.indexOf('const ProductionStatus', costStart);
const code = ts.transpileModule(modal.slice(costStart, costEnd).replace('export ', '') + app.slice(start, end) +
    '\nglobalThis.repair = handleRepair;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
test('repair of a damaged pumpkin bed uses the live HP and advertises the action by name', () => {
    const building = {id: 'pumpkin', buildingId: 911, hp: 88, maxHp: 176};
    const info = {price: 300, stats: {durability: 176}};
    let gold = 1000;
    let placed = [building];
    const c = {
        selectedBuilding: {building: {...building, hp: 176}, info},
        placedBuildingsRef: {current: placed}, getBuildingById: () => info,
        isBuildingAlive: () => true, isBuildingDeleting: () => false,
        canRepairBuilding: () => true, mortarBuffUntil: 0,
        playerGold: gold, setPlayerGold: update => { gold = update(gold); },
        addHistoryLog() {}, lastInteractionRef: {current: new Map()},
        setPlacedBuildings: update => { placed = update(placed); }, setSelectedBuilding() {}, isAuthReady: false,
    };
    vm.runInNewContext(code,c);
    c.repair();
    assert.equal(gold,912);
    assert.equal(placed[0].hp,176);
    assert.match(modal,/\{t\("Починить"\)\} · \{repairCost\}/);
});

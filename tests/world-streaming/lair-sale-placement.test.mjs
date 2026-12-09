import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const sale = source.slice(source.indexOf('    const handleSell = async'), source.indexOf('    const handleApplyProtection'));
const preview = source.slice(source.indexOf('    const getPlacementPreviewState ='), source.indexOf('    const validatePlacementTarget'));
const script = ts.transpileModule(sale + preview + '\nglobalThis.sell = handleSell; globalThis.preview = getPlacementPreviewState;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function fixture() {
    let resolveDelete, rejectDelete, deletes = 0, refund = 0;
    const lair = { id: 'lair', buildingId: 6000, ownerId: 'self', x: 4, y: 4 };
    const placedBuildingsRef = { current: [lair] };
    const alerts = [];
    const context = {
        pendingBuildingSalesRef: { current: new Set() }, useCallback: callback => callback,
        selectedBuilding: { building: lair, info: { id: 6000, price: 9000, constructionRequirements: {} } },
        user: { uid: 'self' }, userRef: { current: { uid: 'self' } }, isAuthReady: true, isAuthReadyRef: { current: true },
        placedBuildingsRef, isMyBuilding: () => true,
        serverMyBuildingsRef: { current: new Map() }, serverZoneBuildingsRef: { current: new Map() }, serverClanBuildingsRef: { current: new Map() },
        deletingBuildingsRef: { current: new Map() }, lastInteractionRef: { current: new Map() }, removeBuildingFromSnapshotCaches() {},
        updatePlayerResources: amount => { refund += amount; }, addHistoryLog() {}, setPlacedBuildings() {}, setSelectedBuilding() {},
        TOWN_HALL_IDS: [], BANDIT_CASTLE_IDS: new Set(), doc() {}, db: {},
        deleteDoc: () => { deletes++; return new Promise((yes, no) => { resolveDelete = yes; rejectDelete = no; }); },
        getSpatialBuildingAt: () => placedBuildingsRef.current[0], getSpatialResourceAt: () => undefined,
        isZoneReadyForPlacement: () => true, getZoneId: () => '0_0', canPlaceOnOwnedRoad: () => false,
        alert: text => alerts.push(text), noticeText: text => text, handleFirestoreError() {}, OperationType: { DELETE: 'delete' },
    };
    vm.runInNewContext(script, context);
    return { sell: context.sell, preview: () => context.preview(4, 4), resolve: () => resolveDelete(), reject: () => rejectDelete(Error('offline')),
        get refund() { return refund; }, get deletes() { return deletes; }, alerts };
}

test('selling a lair frees its tile and refunds once, after the confirmed deletion', async () => {
    const f = fixture();
    const selling = f.sell();
    await f.sell();
    assert.equal(f.deletes, 1);
    assert.equal(f.preview(), 'occupied');
    assert.equal(f.refund, 0);
    f.resolve();
    await selling;
    assert.equal(f.preview(), 'free');
    assert.equal(f.refund, 4500);
});

test('a rejected lair sale keeps the building and gives no refund', async () => {
    const f = fixture();
    const selling = f.sell();
    f.reject();
    await selling;
    assert.equal(f.preview(), 'occupied');
    assert.equal(f.refund, 0);
    assert.equal(f.alerts.length, 1);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf('    const performProductionTheft');
const end = source.indexOf('    const handleSetTax', start);
const code = ts.transpileModule(source.slice(start, end) + '\nglobalThis.steal = performProductionTheft;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function theftHarness(writeReward) {
    const events = [];
    const user = { uid: 'thief' };
    const building = { id: 'garden', buildingId: 94, ownerId: 'victim', x: 3, y: 4 };
    const info = { id: 94, name: 'Garden', stats: { produces: [{ id: 42, amount: 2 }] } };
    const context = {
        isBanned: () => false, isMyBuilding: () => true, isBuildingReadyForCollection: () => true,
        placedBuildings: [{ buildingId: 6000 }], selectedBuilding: { building, info }, buildingData: [info],
        playerLevel: 2, playerName: 'Thief', playerEnergyRef: { current: 100 }, isAuthReady: true,
        incidentRecorder: { record() {} }, user, userRef: { current: user }, energyActionOwnerRef: { current: null },
        pb: { send: async () => ({ energy: 20 }) }, applyConfirmedEnergy() {},
        calculateBuildingBaseGoldYield: () => 4000, ZONE_SIZE: 20, isWatchtowerId: () => false,
        increment: value => ({ increment: value }), db: {}, doc: (_, collection, id) => ({ collection, id }),
        async updateDoc(ref, data, options) {
            if (options?.economyOperation === 'theft.reward') {
                events.push(['reward', data, options]);
                await writeReward();
            } else if (ref.collection === 'buildings') {
                events.push(['target', data]);
            }
        },
        handleFirestoreError: () => events.push(['error']), OperationType: { UPDATE: 'update' },
        noticeText: text => text, alert: text => events.push(['alert', text]),
        updatePlayerResources: () => assert.fail('authenticated theft must not queue an optimistic reward'),
        playerGloryRef: { current: 100 }, setPlayerGlory() {}, setAllUsers() {},
        playerLeaderboardStatsRef: { current: {} }, setPlayerLeaderboardStats() {},
        sheriffId: null, deputies: [], addHistoryLog: text => events.push(['history', text]),
        playNotificationEventSoundRef: { current: () => {} },
        triggerGatherJuice: data => events.push(['visual', data.gold]), juiceStore: { addItems() {} },
        getGardenBedBaseStage: () => null, deleteField() {}, lastInteractionRef: { current: new Map() },
        FINAL_GARDEN_STAGES: new Set(), runGardenAction() {}, isGardenBedMaxStage: () => true, addClanContribution() {},
        playerClanIdRef: { current: null },
        setDoc: async () => {}, GUEST_ID: 'guest', setPlacedBuildings() {}, setSelectedBuilding() {},
        placedBuildingsRef: { current: [building] }, serverMyBuildingsRef: { current: new Map() },
        serverZoneBuildingsRef: { current: new Map() }, serverClanBuildingsRef: { current: new Map() },
    };
    vm.runInNewContext(code, context);
    return { events, steal: context.steal };
}

test('theft shows gold and consumes production only after the exact reward is saved', async () => {
    let confirm;
    const h = theftHarness(() => new Promise(resolve => { confirm = resolve; }));
    const action = h.steal();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(h.events.map(([type]) => type), ['reward']);
    assert.equal(h.events[0][1].gold.increment, 4000);
    assert.equal(h.events[0][1]['inventory.42'].increment, 2);
    assert.equal(h.events[0][2].requireWrite, true);
    confirm();
    await action;
    assert.deepEqual(h.events.map(([type]) => type), ['reward', 'history', 'visual', 'target']);
    assert.match(h.events[1][1], /\+4000 монет/);
});

test('a rejected reward shows an error and leaves the target production in place', async () => {
    const h = theftHarness(async () => { throw new Error('write rejected'); });
    await h.steal();
    assert.deepEqual(h.events.map(([type]) => type), ['reward', 'error', 'alert']);
});

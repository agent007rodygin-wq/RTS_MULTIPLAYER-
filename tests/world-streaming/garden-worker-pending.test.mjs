import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const revisionStart = app.indexOf('function gardenRecordIsOlder(');
const revisionEnd = app.indexOf('const TREE_SERVER_HIT_ENERGY_COST', revisionStart);
const start = app.indexOf('    const runGardenAction =');
const end = app.indexOf('    const buyGardenSkill =', start);
const code = ts.transpileModule(app.slice(revisionStart, revisionEnd) + app.slice(start, end) + '\nrunGardenAction;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

for (const [action, lostReply, committed = true] of [['start', false], ['start', true], ['start', true, false], ['prepare', false], ['help', false]]) {
    test(`garden ${action} reconciles its deadline (lost response: ${lostReply}, committed: ${committed})`, async () => {
        const building = { id: 'bed', ownerId: 'me', buildingId: 70, workState: 'idle' };
        const workEndTime = Date.now() + 60000;
        const confirmed = committed ? { ...building, workState: 'working', gardenWorkerId: 'me', workEndTime } : building;
        const outcomes = [];
        let reads = 0;
        const placedBuildingsRef = { current: [building] };
        let sounds = 0;
        let confirm, fail;
        const send = new Promise((resolve, reject) => { confirm = resolve; fail = reject; });
        const run = vm.runInNewContext(code, {
            userRef: { current: { uid: 'me' } },
            performance,
            incidentRecorder: { record(_area, _stage, outcome) { outcomes.push(outcome); } },
            gardenErrorText: {}, alert() {}, noticeText: value => value,
            placedBuildingsRef,
            pb: { send: () => send }, AbortSignal,
            gardenRequestQueueRef: { current: { enqueue: task => task() } },
            db: {}, doc: () => ({}),
            getDoc: async () => { reads++; return { exists: () => true, data: () => confirmed }; },
            getGardenBedBaseStage: id => id === 70 ? 70 : null,
            gardenActionsInFlight: { current: new Set() },
            gardenTransitionGateRef: { current: { queueStart: () => false } },
            gardenClickPaintsRef: { current: new Map() }, trackGardenClickPaint() {},
            gardenCollectsInFlight: { current: new Map() },
            pendingProductionSyncMapRef: { current: new Map() },
            lastInteractionRef: { current: new Map() },
            isMyBuilding: b => b.ownerId === 'me',
            FINAL_GARDEN_STAGES: new Set(), BUILDING_DATA_BY_ID: new Map(),
            playerResearchesRef: { current: {} }, isQueen: false,
            checkHasProductionObelisk: () => 0,
            getEffectiveBuildingWorkTimeSeconds: () => 60,
            serverMyBuildingsRef: { current: new Map() },
            serverZoneBuildingsRef: { current: new Map() },
            serverClanBuildingsRef: { current: new Map() },
            buildingsByIdMapRef: { current: new Map() },
            isBuildingDeleting: () => false,
            isBuildingTombstoned: () => false,
            invalidateDocMetadataCache() {},
            updateSpatialAndChunkBuilding() {},
            schedulePlacedBuildingsFlush() {},
            setSelectedBuilding() {},
            addHistoryLog() {},
            gameSoundsVolume: 0.5,
            playHammerSound() { sounds++; },
        });
        assert.equal(run(action, building), true);
        assert.equal(run(action, building), false, 'pending request remains deduplicated');
        assert.equal(placedBuildingsRef.current[0].workState, action === 'start' ? 'working' : 'idle');
        if (action === 'start') assert.ok(placedBuildingsRef.current[0].workEndTime > Date.now());
        assert.equal(sounds, 0);
        if (lostReply) fail(Object.assign(new Error('timed out'), { status: 408 }));
        else confirm({ building: confirmed });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(reads, lostReply ? 1 : 0);
        assert.equal(placedBuildingsRef.current[0].workEndTime, committed ? workEndTime : undefined);
        assert.equal(placedBuildingsRef.current[0].workState, committed ? 'working' : 'idle');
        assert.equal(sounds, action === 'start' && committed ? 1 : 0);
        assert.deepEqual(outcomes, [lostReply ? (committed ? 'recovered' : 'timeout') : 'ok']);
    });
}

for (const lostReply of [false, true]) {
    test(`a queued start uses the confirmed stage once (lost harvest response: ${lostReply})`, async () => {
        const building = { id: 'bed', ownerId: 'me', buildingId: 318, workState: 'finished',
            updated: '2026-12-01 13:00:00.000Z' };
        // A later local snapshot timestamp can otherwise reject the harvest
        // response and hide its new idle stage from the queued second click.
        const placedBuildingsRef = { current: [{ ...building, updated: '2026-12-01 13:00:02.000Z' }] };
        const starts = [];
        let confirm, fail;
        const send = new Promise((resolve, reject) => { confirm = resolve; fail = reject; });
        const confirmedBuilding = {
            id: 'bed', ownerId: 'me', buildingId: 313, workState: 'idle', updated: '2026-12-01 13:00:01.000Z',
        };
        let reads = 0;
        const coinFlights = [];
        const history = [];
        let juice = 0;
        const run = vm.runInNewContext(code, {
            userRef: { current: { uid: 'me' } },
            performance,
            incidentRecorder: { record() {} },
            placedBuildingsRef,
            pb: { send: () => send },
            gardenRequestQueueRef: { current: { enqueue: task => task() } },
            db: {}, doc: () => ({}), AbortSignal,
            getDoc: async () => { reads++; return { exists: () => true, data: () => confirmedBuilding }; },
            getGardenBedBaseStage: id => [313, 318].includes(id) ? 313 : null,
            gardenActionsInFlight: { current: new Set() },
            gardenTransitionGateRef: { current: { queueStart: () => false } },
            gardenClickPaintsRef: { current: new Map() }, trackGardenClickPaint() {},
            gardenCollectsInFlight: { current: new Map() },
            pendingProductionSyncMapRef: { current: new Map() },
            lastInteractionRef: { current: new Map() },
            serverMyBuildingsRef: { current: new Map() },
            serverZoneBuildingsRef: { current: new Map() },
            serverClanBuildingsRef: { current: new Map() },
            buildingsByIdMapRef: { current: new Map() },
            BUILDING_DATA_BY_ID: new Map([[313, { id: 313 }], [318, { id: 318 }]]),
            calculateBuildingBaseGoldYield: id => id === 318 ? 30000 : 0,
            isBuildingDeleting: () => false,
            isBuildingTombstoned: () => false,
            isMyBuilding: b => b.ownerId === 'me',
            isBuildingProductionIdle: b => b.workState === 'idle',
            handleStartProductionFromWorld: (bed, info) => starts.push([bed.buildingId, info.id]),
            invalidateDocMetadataCache() {},
            updateSpatialAndChunkBuilding() {},
            schedulePlacedBuildingsFlush() {},
            setSelectedBuilding() {},
            playCollectedCoinFlight: (bed, amount) => coinFlights.push([bed.id, amount]),
            triggerGatherJuice() { juice++; },
            addHistoryLog: message => history.push(message),
        });
        assert.equal(run('collect', building), true);
        assert.equal(run('start', building), true);
        assert.equal(run('start', building), true);
        assert.deepEqual(starts, []);
        if (lostReply) fail(Object.assign(new Error('timed out'), { status: 408 }));
        else confirm({ building: confirmedBuilding, gold: 30000, items: {} });
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(starts, [[313, 313]]);
        assert.equal(reads, lostReply ? 1 : 0);
        assert.deepEqual(coinFlights, [['bed', 30000]], 'a confirmed harvest animates exactly once');
        assert.equal(juice, 1);
        assert.deepEqual(history, ['Сбор: +30000 монет']);
    });
}

test('a click on the old mushroom coin queues the next start before road handling', () => {
    const start = app.indexOf('                const gardenOwner =');
    const end = app.indexOf('                if (buildingAtTile.isDestroying)', start);
    const click = vm.runInNewContext(`(buildingAtTile) => {${app.slice(start, end)}}`, {
        userRef: { current: { uid: 'me' } },
        gardenCollectsInFlight: { current: new Map([['me:mushroom', false]]) },
        gardenActionsInFlight: { current: new Set(['me:pending']) },
        runGardenAction: (action, bed) => actions.push([action, bed.id]),
        roadWorkerStartRef: { current: bed => actions.push(['road', bed.id]) },
    });
    const actions = [];
    click({ id: 'mushroom', buildingId: 73, workState: 'finished' });
    click({ id: 'pending', workState: 'idle' });
    click({ id: 'wheat', workState: 'finished' });
    assert.deepEqual(actions, [['start', 'mushroom'], ['road', 'wheat']]);
});

test('a stale local worker count does not block a server-validated crop start', () => {
    const start = app.indexOf('    const handleStartProductionFromWorld =');
    const end = app.indexOf('        if (info.stats.consumes)', start);
    const snippet = ts.transpileModule(app.slice(start, end) + '\n};\nhandleStartProductionFromWorld;', {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const dispatched = [];
    const run = vm.runInNewContext(snippet, {
        isBanditCastleBuildingId: () => false,
        isAuthReady: true, user: { uid: 'me' },
        isSupportedGarden: id => id === 72,
        currentPopulation: 99, maxPopulation: 99,
        alert: () => assert.fail('the local count is stale'),
        runGardenAction: (action, bed) => { dispatched.push([action, bed.id]); return true; },
    });
    assert.equal(run({ id: 'mushroom', buildingId: 72 }, { stats: { takesPopulation: 2 } }), true);
    assert.deepEqual(dispatched, [['start', 'mushroom']]);
});

test('a manual ready garden click harvests just that bed even with the road worker enabled', () => {
    const start = app.indexOf('    roadWorkerStartRef.current = (building)');
    const end = app.indexOf('    roadWorkerTickRef.current =', start);
    const snippet = ts.transpileModule(app.slice(start, end), {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const clicks = [];
    const routes = [];
    const run = vm.runInNewContext(snippet + '\nroadWorkerStartRef.current', {
        roadWorkerStartRef: { current: null },
        routeCanService: () => true,
        isBuildingReadyForCollection: b => b.ready,
        getGardenBedBaseStage: id => [70, 73, 318, 623].includes(id) ? 70 : null,
        BUILDING_DATA_BY_ID: new Map([[931, { category: 'Грядки' }]]),
        hasScienceResearch: () => true,
        playerResearchesRef: { current: {} },
        roadWorkerModeRef: { current: 'free' },
        routeNeighbours: () => [{ x: 1, y: 0 }],
        getSpatialBuildingAt: () => ({ id: 'road' }),
        routeIsRoad: () => true,
        handleCollectProductionFromWorld: b => { clicks.push(b.id); return true; },
        roadWorkerRouteRef: { current: null },
        createRoadWorkerRoute: source => { routes.push(source.id); return source; },
    });
    const top = { id: 'upper', buildingId: 318, ready: true };
    const bottom = { id: 'lower', buildingId: 73, ready: true };

    assert.equal(run(top), true);
    assert.deepEqual(clicks, ['upper']);
    assert.deepEqual(routes, []);
    assert.equal(run(bottom), true);
    assert.deepEqual(clicks, ['upper', 'lower']);
    assert.deepEqual(routes, []);
    assert.equal(run({ id: 'growing', buildingId: 70, ready: false }), false);
    assert.equal(run({ id: 'enhanced', buildingId: 931, ready: true }), true);
    assert.deepEqual(clicks, ['upper', 'lower', 'enhanced']);
    assert.deepEqual(routes, []);
    assert.equal(run({ id: 'factory', buildingId: 55, ready: true }), true);
    assert.deepEqual(routes, ['factory']);
});

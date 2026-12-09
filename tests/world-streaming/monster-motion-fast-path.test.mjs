import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { isPureMonsterMotionChange } from '../../src/game/realtime/monsterMotionFastPath.js';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('    useEffect(() => {', app.indexOf('    // Sync Zone Buildings from PocketBase'));
const endMarker = '    }, [currentBuildingZones, isAuthReady, user, updatePlacedBuildingsFromServer, isBuildingTombstoned, clearZoneSyncRetry, markZoneStatuses, zoneBuildingsRetryNonce, logBuildTiming, schedulePlacedBuildingsFlush]);';
const end = app.indexOf(endMarker, start) + endMarker.length;
assert.ok(start > 0 && end > start, 'zone effect source was found');
const code = ts.transpileModule(app.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

test('one or several pure monster moves skip the full merge, a mixed batch does not', () => {
    let receive;
    let merges = 0;
    let flushes = 0;
    let iteratedDocs = 0;
    const fillerDocs = Array.from({ length: 18000 }, (_, index) => {
        const building = { id: `house-${index}`, buildingId: 1, ownerId: 'player', x: index + 10,
            y: 1, zoneId: '0_0', hp: 100 };
        return { id: building.id, data: () => building };
    });
    const zone = new Map();
    const displayed = { current: [] };
    const layout = { current: 0 };
    const lastFull = { current: 0 };
    const statuses = new Map();
    const context = {
        useEffect: fn => fn(), isAuthReady: true, user: { uid: 'player' },
        currentBuildingZones: ['0_0'], currentBuildingZonesRef: { current: ['0_0'] },
        isLoadingScreenRef: { current: false }, activeZoneBuildingsRequestRef: { current: 0 },
        collection: () => ({}), query: () => ({}), where: () => ({}), db: {},
        onSnapshot: (_, callback) => { receive = callback; return () => {}; },
        clearZoneSyncRetry() {},
        markZoneStatuses: zones => zones.forEach(zone => statuses.set(zone, { buildingsLoaded: true })),
        zonePlacementStatusRef: { current: statuses }, zoneBuildingsRetryNonce: 0,
        zoneSyncRetryCountsRef: { current: new Map() }, zoneSyncRetryTimeoutsRef: { current: new Map() },
        userRef: { current: { uid: 'player' } }, startupSnapshotOwnersRef: { current: {} },
        incidentRecorder: { record() {} },
        perfDiagnostics: { enabled: false, recordPhase() {} }, performance,
        serverZoneBuildingsRef: { current: zone }, serverZoneBuildingsByZoneRef: { current: new Map() },
        zoneDocPlacedReuseRef: { current: new Map() },
        buildTimingTracesRef: { current: new Map() }, logBuildTiming() {},
        isBuildingTombstoned: () => false, isZoneAdjacentToAny: () => false,
        getZoneId: () => '0_0', getBuildingById: () => ({ stats: { isMonster: true } }),
        normalizePlacedBuildingHealth: building => building, isPureMonsterMotionChange,
        serverMyBuildingsRef: { current: new Map() }, serverInitiatedBuildingsRef: { current: new Map() },
        serverClanBuildingsRef: { current: new Map() },
        lastInteractionRef: { current: new Map() }, recentMoveInteractionRef: { current: new Map() },
        lastUpdatePlacedBuildingsAtRef: lastFull, placedBuildingsRef: displayed,
        monsterDirectionRef: { current: new Map() }, monsterPrevPosRef: { current: new Map() },
        monsterLastMoveTimeRef: { current: new Map() }, worldLayoutVersionRef: layout,
        monsterCacheLastSeenAtRef: { current: new Map() },
        schedulePlacedBuildingsFlush: () => { flushes++; },
        updatePlacedBuildingsFromServer: () => {
            merges++;
            displayed.current = Array.from(context.serverZoneBuildingsRef.current.values());
            lastFull.current = Date.now();
        },
        BONE_STEWARD_ID: 70020, trackStartupWork: (_, fn) => fn,
        handleFirestoreError() {}, OperationType: { GET: 'get' },
        setZoneBuildingsRetryNonce() {}, setStartupError() {},
        ZONE_SYNC_MAX_RETRIES: 3, ZONE_SYNC_RETRY_DELAY_MS: 1000,
        console, Date, Map, Set, String, Number,
    };
    vm.runInNewContext(code, context);
    const first = { id: 'monster', buildingId: 70001, ownerId: 'monster',
        x: 1, y: 1, zoneId: '0_0', hp: 100, lastMoveTime: 1 };
    const second = { ...first, id: 'monster-two', y: 2 };
    const send = (records, type, changed = records) => {
        const entityDocs = records.map(building => ({ id: building.id, data: () => building }));
        const docs = [...entityDocs, ...fillerDocs];
        receive({ __auditSource: 'realtime-event', __loadedZones: new Set(['0_0']),
            docChanges: () => type === 'added'
                ? docs.map(doc => ({ type, doc }))
                : entityDocs.filter(doc => changed.some(record => record.id === doc.id)).map(doc => ({ type, doc })),
            forEach: callback => { for (const item of docs) { iteratedDocs++; callback(item); } } });
    };
    send([first, second], 'added');
    assert.equal(merges, 1);
    assert.equal(iteratedDocs, 36004, 'initial snapshot builds both zone and reuse caches');

    const movedFirst = { ...first, x: 2, lastMoveTime: 2 };
    const movedSecond = { ...second, x: 2, lastMoveTime: 2 };
    send([movedFirst, second], 'modified', [movedFirst]);
    assert.equal(merges, 1);
    assert.equal(layout.current, 1);
    assert.equal(flushes, 1);

    const movedAgain = { ...movedFirst, x: 3, lastMoveTime: 3 };
    send([movedAgain, movedSecond], 'modified');
    assert.equal(merges, 1);
    assert.equal(iteratedDocs, 36004, 'coalesced motion avoids visiting unchanged zone records');
    assert.equal(displayed.current[0].x, 3);
    assert.equal(displayed.current[1].x, 2);
    assert.equal(layout.current, 3);
    assert.equal(flushes, 2, 'both moves cause just one additional state flush');

    const damaged = { ...movedSecond, x: 3, hp: 50, lastMoveTime: 3 };
    const movedForMixedBatch = { ...movedAgain, x: 4, lastMoveTime: 4 };
    send([movedForMixedBatch, damaged], 'modified');
    assert.equal(merges, 2, 'combat state must use the full reconciliation');
    assert.equal(iteratedDocs, 72008, 'health change must rebuild the authoritative snapshot');
    assert.equal(flushes, 2, 'no part of a rejected batch is published through the motion path');
    assert.equal(displayed.current[0].x, 4);
    assert.equal(displayed.current[1].hp, 50);

    lastFull.current = Date.now() - 3000;
    send([{ ...movedForMixedBatch, x: 5, lastMoveTime: 5 }, damaged], 'modified');
    assert.equal(merges, 3, 'periodic full reconciliation must still run during continuous motion');
});

test('motion guard rejects changes that affect gameplay', () => {
    const before = { id: 'm', buildingId: 70001, x: 1, y: 1, hp: 100,
        ownerId: 'monster', lastAttackTime: 1, workState: 'idle' };
    assert.equal(isPureMonsterMotionChange(before, { ...before, x: 2, lastMoveTime: 2 }), true);
    for (const update of [
        { hp: 99 }, { lastAttackTime: 2 }, { ownerId: 'player' },
        { isDestroying: true }, { isConstructing: true }, { workState: 'working' },
    ]) {
        assert.equal(isPureMonsterMotionChange(before, { ...before, x: 2, ...update }), false);
    }
});

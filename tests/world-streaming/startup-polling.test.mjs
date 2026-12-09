import { areStartupSnapshotsReady } from '../../src/game/realtime/startupReadiness.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const appSource = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const startupEffect = appSource.match(/useEffect\(\(\) => \{\n        setLoadingReady\(false\);[\s\S]*?\n    \}, \[user\?\.uid, isAuthReady, startupRetryNonce\]\);/)[0];

function runFirstTick(user, { readyZones = ['center'], visibleZones = ['center'], elapsed = 0 } = {}) {
    let ready;
    let poll;
    let stopped = false;
    const uid = 'test-user';
    const environment = {
        user,
        areStartupSnapshotsReady,
        isAuthReady: true,
        startupRetryNonce: 0,
        startupSnapshotOwnersRef: { current: { profile: uid, myBuildings: uid, zoneBuildings: uid } },
        loadPhaseRef: { current: 1 },
        currentBuildingZonesRef: { current: visibleZones },
        centerZoneRef: { current: 'center' },
        zonePlacementStatusRef: { current: new Map(readyZones.map(zone => [zone, { buildingsLoaded: true, resourcesLoaded: true }])) },
        Date: { now: () => now },
        setLoadingReady: value => { ready = value; },
        setStartupError: () => {},
        setLoadingProgress: () => {},
        useEffect: effect => effect(),
        setInterval: callback => { poll = callback; return 1; },
        clearInterval: () => { stopped = true; },
    };

    let now = 0;
    new Function(...Object.keys(environment), startupEffect)(...Object.values(environment));
    now = elapsed;
    poll();
    return { ready, stopped };
}

test('startup polling tolerates a missing user even with snapshots still in memory', () => {
    assert.deepEqual(runFirstTick(null), { ready: false, stopped: false });
});

test('startup polling completes once an authenticated player has the required snapshots', () => {
    assert.deepEqual(runFirstTick({ uid: 'test-user' }), { ready: true, stopped: true });
});

test('startup waits for each visible sector, even after the former center fallback deadline', () => {
    const user = { uid: 'test-user' };
    const options = { visibleZones: ['center', 'neighbor'], elapsed: 2600 };
    assert.deepEqual(runFirstTick(user, options), { ready: false, stopped: false });
    assert.deepEqual(runFirstTick(user, { ...options, elapsed: 2400 }), { ready: false, stopped: false });
    assert.deepEqual(runFirstTick(user, { ...options, readyZones: ['neighbor'] }), { ready: false, stopped: false });
    assert.deepEqual(runFirstTick(user, { ...options, readyZones: ['center', 'neighbor'] }), { ready: true, stopped: true });
});

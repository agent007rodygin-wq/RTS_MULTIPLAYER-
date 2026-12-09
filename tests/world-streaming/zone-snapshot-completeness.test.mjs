// Execute the actual adapter subscription with controlled transport and clock.
// A partial snapshot must never erase terrain while crossing a zone boundary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const start = source.indexOf('const zoneSubscriptionPool =');
const end = source.indexOf('/**\n * Subscribe to a single document', start);
const code = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function harness() {
    let now = 0;
    const timers = [];
    const pending = new Map();
    let reconcile;
    let onEvent;
    const context = vm.createContext({
        performance: { now: () => now }, Date: { now: () => now }, Map, Set, console,
        setTimeout: (fn) => timers.push(fn), queueMicrotask,
        WARM_IDLE_ZONE_TTL_MS: 60000, MAX_WARM_IDLE_ZONES_PER_COL: 6, ZONE_SIZE: 200,
        setInterval: (fn) => { reconcile=fn; return 1; },
        pb: { collection: () => ({ subscribe: async (_, handler) => { onEvent=handler; return ()=>{}; } }) },
        unwrapData: record => record,
        createDocSnapshot: record => ({ ...record, id: record.gameId || record.id }),
        collection: (_, col) => ({ col }),
        where: (field, op, value) => ({ whereValue: value }),
        query: (col, clause) => ({ ...col, ...clause }),
        toDocSnapshot: (record) => record.gameId ? { ...record, id: record.gameId } : record,
        fetchQueryRecords: (desc) => new Promise((resolve, reject) => {
            pending.set(desc.whereValue[0], { resolve, reject });
        }),
    });
    vm.runInContext(code, context);
    const settleRead = () => new Promise(resolve => setImmediate(resolve));
    return {
        subscribe: (callback, error, zoneIds=['4_4', '3_4'], progressive=false) => context.subscribeZonePartitionedQuery(
            { col: 'buildings', whereValue: zoneIds, __progressiveStartupZones: progressive }, callback, error),
        async resolve(zone, docs) { pending.get(zone).resolve(docs); await settleRead(); },
        async reject(zone) { pending.get(zone).reject(new Error('offline')); await settleRead(); },
        flush(time) { now = time; while (timers.length) timers.shift()(); },
        event(action, record) { onEvent({ action, record }); },
        reconcile(time) { now = time; reconcile(); },
        pool: vm.runInContext('zoneSubscriptionPool', context),
    };
}

test('slow neighbouring zone never publishes an incomplete replacement after 350ms', async () => {
    const h = harness();
    const snapshots = [];
    h.subscribe((snap) => snapshots.push(snap.docs.map((d) => d.id)));
    await h.resolve('4_4', [{ id: 'house' }]);
    h.flush(1000);
    assert.equal(snapshots.length, 0, 'keep the previous world while the river zone is pending');
    await h.resolve('3_4', [{ id: 'river' }]);
    h.flush(2000);
    assert.deepEqual(Array.from(snapshots[0]), ['house', 'river']);
});

test('a failed zone reports the error without publishing a misleading empty zone', async () => {
    const h = harness();
    const snapshots = [], errors = [];
    h.subscribe((snap) => snapshots.push(snap), (err) => errors.push(err));
    await h.resolve('4_4', [{ id: 'house' }]);
    h.flush(1000);
    await h.reject('3_4');
    h.flush(2000);
    assert.equal(errors.length, 1);
    assert.equal(snapshots.length, 0);
});

test('confirmed empty zones still remove old records and cleanup suppresses late delivery', async () => {
    const h = harness();
    const snapshots = [];
    const stop = h.subscribe((snap) => snapshots.push(snap));
    await h.resolve('4_4', []);
    await h.resolve('3_4', []);
    h.flush(1000);
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].size, 0);
    for (const entry of h.pool.values()) for (const notify of entry.listeners) notify();
    stop();
    h.flush(2000);
    assert.equal(snapshots.length, 1);
    for (const entry of h.pool.values()) assert.equal(entry.refCount, 0);
});

// Reproduce the real resource consumer, not just the readiness predicate.
const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const resourceStart = app.indexOf('    useEffect(', app.indexOf('    // Sync Map Resources'));
const resourceEnd = app.indexOf('    }, [isAuthReady, user, currentZones, clearZoneSyncRetry, markZoneStatuses, zoneResourcesRetryNonce]);', resourceStart) + '    }, [isAuthReady, user, currentZones, clearZoneSyncRetry, markZoneStatuses, zoneResourcesRetryNonce]);'.length;
const resourceCode = ts.transpileModule(app.slice(resourceStart, resourceEnd), {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText;
test('real resource callback settles startup after a second pooled snapshot', async () => {
    const h = harness();let receive;let settled=0;
    vm.runInNewContext(resourceCode, {
        useEffect:fn=>fn(),isAuthReady:true,isLoadingScreenRef:{current:true},user:{uid:'self'},currentZones:['4_4','3_4'],
        activeZoneResourcesRequestRef:{current:0},clearZoneSyncRetry(){},collection(){},query(){},where(){},db:{},
        onSnapshot:(_,cb)=>{receive=cb;return()=>{};},recentlyDepletedTreesRef:{current:new Map()},
        setMapResources(){},initialResourcesLoaded:{current:false},placedBuildingsRef:{current:[]},
        markZoneStatuses:()=>settled++,zoneResourcesRetryNonce:0,
    });
    h.subscribe(snap=>receive(snap));
    await h.resolve('4_4',[]);await h.resolve('3_4',[]);h.flush(1000);
    assert.equal(settled,1);
    for(const entry of h.pool.values())for(const notify of entry.listeners)notify();
    assert.doesNotThrow(()=>h.flush(2000),'pooled snapshot must satisfy docChanges contract used by resources');
    assert.equal(settled,2,'resource readiness must survive subsequent snapshot/zone expansion');
});

test('pooled snapshots expose added, modified and removed changes without unchanged churn',async()=>{
    const h=harness();const snapshots=[];const house={id:'house'},river={id:'river'};
    h.subscribe(s=>snapshots.push(s));await h.resolve('4_4',[house]);await h.resolve('3_4',[river]);h.flush(1000);
    assert.deepEqual(Array.from(snapshots.at(-1).docChanges(),c=>c.type+':'+c.doc.id),['added:house','added:river']);
    const first=h.pool.get('buildings:4_4'),second=h.pool.get('buildings:3_4');
    first.docs=[{id:'house'},{id:'tree'}];second.docs=[];
    for(const notify of first.listeners)notify();h.flush(2000);
    assert.deepEqual(Array.from(snapshots.at(-1).docChanges(),c=>c.type+':'+c.doc.id),['modified:house','added:tree','removed:river']);
    for(const notify of first.listeners)notify();h.flush(3000);
    assert.equal(snapshots.at(-1).docChanges().length,0);
});

test('empty pooled query still implements docChanges',async()=>{const h=harness();const snapshots=[];h.subscribe(s=>snapshots.push(s),undefined,[]);await Promise.resolve();assert.equal(snapshots.length,1);assert.equal(snapshots[0].docChanges().length,0);});

test('a new building and cross-zone monster movement during startup survive late zone reads', async () => {
    const h = harness();
    const snapshots = [];
    h.subscribe(snap => snapshots.push(snap));
    await h.resolve('4_4', []);
    h.event('create', { id: 'new', zoneId: '3_4' });
    h.event('update', { id: 'pb-monster', gameId: 'monster', zoneId: '4_4', x: 803, updated: '2026-11-30 10:00:02Z' });
    await h.resolve('3_4', [{ id: 'pb-monster', gameId: 'monster', zoneId: '3_4', x: 799, updated: '2026-11-30 10:00:01Z' }]);
    h.flush(1000);
    assert.deepEqual(Array.from(snapshots.at(-1).docs, doc => [doc.id, doc.zoneId]),
        [['monster', '4_4'], ['new', '3_4']]);
});

test('watchdog response preserves a deletion and monster movement received during its read', async () => {
    const h = harness();
    const snapshots = [];
    h.subscribe(snap => snapshots.push(snap), undefined, ['4_4']);
    const house = { id: 'house', zoneId: '4_4' };
    const monster = { id: 'monster', zoneId: '4_4', x: 800, updated: '2026-11-30 10:00:01Z' };
    await h.resolve('4_4', [house, monster]);
    h.flush(1000);
    h.reconcile(120000);
    h.event('delete', house);
    h.event('update', { ...monster, x: 801, updated: '2026-11-30 10:00:02Z' });
    await h.resolve('4_4', [house, monster]);
    h.flush(121000);
    assert.deepEqual(Array.from(snapshots.at(-1).docs, doc => [doc.id, doc.x]), [['monster', 801]]);
});

test('a delayed realtime update cannot replace a strictly newer record returned by the zone read', async () => {
    const h = harness();
    const snapshots = [];
    h.subscribe(snap => snapshots.push(snap), undefined, ['4_4']);
    const monster = { id: 'monster', zoneId: '4_4', x: 800, updated: '2026-11-30 10:00:01Z' };
    h.event('update', monster);
    await h.resolve('4_4', [{ ...monster, x: 801, updated: '2026-11-30 10:00:02Z' }]);
    h.flush(1000);
    assert.equal(snapshots.at(-1).docs[0].x, 801);
});

test('startup publishes a complete center sector while a neighbour is pending or fails', async () => {
    const h = harness();
    const snapshots = [], errors = [];
    h.subscribe(snap => snapshots.push(snap), err => errors.push(err), ['4_4', '3_4'], true);
    await h.resolve('4_4', [{ id: 'house' }]);
    h.flush(3000);
    assert.equal(snapshots.length, 1);
    assert.deepEqual(Array.from(snapshots[0].__loadedZones), ['4_4']);
    assert.deepEqual(Array.from(snapshots[0].docs, doc => doc.id), ['house']);
    await h.reject('3_4');
    h.flush(4000);
    assert.equal(errors.length, 1);
    assert.deepEqual(Array.from(snapshots.at(-1).__loadedZones), ['4_4']);
    assert.deepEqual(Array.from(snapshots.at(-1).docs, doc => doc.id), ['house']);
});

test('a confirmed empty neighbor is identified separately from a pending sector', async () => {
    const h = harness();
    const snapshots = [];
    h.subscribe(snap => snapshots.push(snap), undefined, ['4_4', '3_4'], true);
    await h.resolve('4_4', []);
    h.flush(1000);
    await h.resolve('3_4', []);
    h.flush(4000);
    assert.deepEqual(snapshots.map(snap => Array.from(snap.__loadedZones)), [['4_4'], ['4_4', '3_4']]);
});

test('simultaneous resource failures consume one retry and only restart resources', () => {
    const timeouts = new Map();
    const counts = new Map();
    const timers = [];
    let fail;
    let restarts = 0;
    vm.runInNewContext(resourceCode, {
        useEffect: fn => fn(), isAuthReady: true, isLoadingScreenRef: { current: true },
        user: { uid: 'self' }, currentZones: ['4_4', '3_4'],
        activeZoneResourcesRequestRef: { current: 0 },
        zoneSyncRetryTimeoutsRef: { current: timeouts }, zoneSyncRetryCountsRef: { current: counts },
        clearZoneSyncRetry(key) { timeouts.delete(key); counts.delete(key); },
        collection() {}, query() {}, where() {}, db: {},
        onSnapshot: (_, callback, onError) => { fail = onError; return () => {}; },
        markZoneStatuses() {}, zoneResourcesRetryNonce: 0,
        handleFirestoreError() {}, OperationType: { GET: 'GET' },
        ZONE_SYNC_MAX_RETRIES: 3, ZONE_SYNC_RETRY_DELAY_MS: 100,
        setTimeout(fn) { timers.push(fn); return timers.length; },
        setZoneResourcesRetryNonce(update) { restarts = update(restarts); },
    });
    for (let i = 0; i < 5; i++) fail(new Error('offline'));
    assert.deepEqual([...counts.values()], [1]);
    assert.equal(timers.length, 1);
    timers[0]();
    assert.equal(restarts, 1);
});

test('the in-game building consumer enables safe partial reception and retries a failed sector after entry', async () => {
    const appStart = app.indexOf('    useEffect(', app.indexOf('    // Sync Zone Buildings from PocketBase'));
    const appEnd = app.indexOf('    const marketFetchVersion', appStart);
    const effect = ts.transpileModule(app.slice(appStart, appEnd), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const retries = [];
    let subscribeError;
    let progressive;
    let restarted = 0;
    vm.runInNewContext(effect, {
        useEffect: fn => fn(), isLoadingScreenRef: { current: false }, isAuthReady: true, user: { uid:'u' },
        currentBuildingZones: ['4_4', '3_4'], activeZoneBuildingsRequestRef: { current: 0 },
        collection() {}, query() {}, where() {}, db: {},
        onSnapshot(query, callback, onError) { progressive = query.__progressiveStartupZones; subscribeError = onError; return () => {}; },
        updatePlacedBuildingsFromServer() {}, isBuildingTombstoned() {}, clearZoneSyncRetry() {},
        markZoneStatuses() {}, zoneBuildingsRetryNonce: 0, logBuildTiming() {}, schedulePlacedBuildingsFlush() {},
        zoneSyncRetryTimeoutsRef: { current: new Map() },
        zoneSyncRetryCountsRef: { current: new Map([['buildings:3_4|4_4', 3]]) },
        zonePlacementStatusRef: { current: new Map() },
        ZONE_SYNC_MAX_RETRIES: 3, incidentRecorder: { record() {} },
        handleFirestoreError() {}, OperationType: { GET: 'get' },
        setTimeout(fn, ms) { retries.push({ fn, ms }); return retries.length; },
        setZoneBuildingsRetryNonce(fn) { restarted = fn(restarted); }, console: { warn() {} },
    });
    assert.equal(progressive, true);
    subscribeError(new Error('offline'));
    assert.equal(retries.length, 1);
    assert.equal(retries[0].ms, 8000);
    retries[0].fn();
    assert.equal(restarted, 1);
});

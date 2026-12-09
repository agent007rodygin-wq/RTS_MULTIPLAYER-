import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('    const getProductionIndicatorTarget =');
const end = app.indexOf('    const droppedItemHitsRef', start);
const branch = ts.transpileModule(app.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function targetAt(x, y, buildings, hits) {
    const target = new Function('hits', 'buildings', `
        const useCallback = callback => callback;
        const cameraOffsetRef = { current: { x: 0, y: 0 } };
        const productionIndicatorHitsRef = { current: { zoom: 1, hits } };
        const getSpatialBuildingAt = tile => buildings[tile];
        const isBuildingAlive = () => true;
        const isBuildingDeleting = () => false;
        const isMyBuilding = () => true;
        const isBuildingReadyForCollection = () => true;
        const userRef = { current: { uid: 'me' } };
        const gardenCollectsInFlight = { current: new Map(buildings.filter(b => b.pendingCollect).map(b => ['me:' + b.id, false])) };
        ${branch}
        return getProductionIndicatorTarget;
    `)(hits, buildings);
    return target(x, y, 1)?.id;
}

const hits = [
    { id: 'a', tileX: 0, x: 0, y: 0, halfSize: 10 },
    { id: 'b', tileX: 1, x: 9, y: 0, halfSize: 10 },
];
const buildings = [{ id: 'a' }, { id: 'b' }];

test('overlapping production indicators target the closest visible center', () => {
    assert.equal(targetAt(2, 0, buildings, hits), 'a');
    assert.equal(targetAt(8, 0, buildings, hits), 'b');
    assert.equal(targetAt(0, 9, buildings, [hits[1]]), undefined);
});

test('a stale hit cannot target a constructing or destroyed bed', () => {
    assert.equal(targetAt(0, 0, [{ id: 'a', isConstructing: true }], [hits[0]]), undefined);
    assert.equal(targetAt(0, 0, [{ id: 'a', isDestroying: true }], [hits[0]]), undefined);
});

test('the wild quarry uses the same map production interaction as the sawmill', () => {
    const declaration = app.match(/const WILD_QUARRY_ID = \d+;/)?.[0];
    const list = app.match(/const DIRECT_INTERACTION_FACTORIES = \[[\s\S]*?\];/)?.[0];
    assert.ok(declaration && list);
    const directFactories = new Function('CHAN_VAT_BUILDING_ID', declaration + list + 'return DIRECT_INTERACTION_FACTORIES;')(910);
    assert.ok(directFactories.includes(55));
    assert.ok(directFactories.includes(610));
    assert.equal(targetAt(0, 0, [{ id: 'a', buildingId: 610, workState: 'idle' }], [hits[0]]), 'a');
    assert.equal(targetAt(0, 0, [{ id: 'a', buildingId: 610, workState: 'finished' }], [{ ...hits[0], finished: true }]), 'a');
});

test('hover uses the grid tile while clicks can still target production icons', () => {
    assert.doesNotMatch(app.slice(app.indexOf('    const handleMouseMove'), app.indexOf('    const handleTouchMove')), /getProductionIndicatorTarget\(event/);
    assert.doesNotMatch(app.slice(app.indexOf('    const draw = useCallback'), app.indexOf('    const drawRef =')), /getProductionIndicatorTarget\(pointer/);
    assert.match(app, /buildingAtTile = getProductionIndicatorTarget\(clientX, clientY, zoom\) \?\? buildingAtTile/);
});

test('visitors see a ready crop without the owner-only collect hit', () => {
    const start = app.indexOf('} else if (pendingCollect === undefined && isBuildingReadyForCollection(entity, now) &&\n');
    const end = app.indexOf('} else if (!entity.isConstructing', start);
    assert.ok(start !== -1 && end > start);
    const source = app.slice(start + '} else '.length, end) + '}';
    const run = new Function('entity', 'owned', 'ready', 'coins', 'hits', `
        const pendingCollect = undefined;
        const now = 100, zoom = 1, productionOverlayScale = 1, screenX = 40, drawY = 50;
        const isBuildingReadyForCollection = () => ready, isMyBuilding = () => owned;
        const isForeignPlayerBuilding = !owned, showForeignProductionCoins = true;
        const isGardenBed = id => id === 313;
        const CANNON_IDS_SET = new Set(), NO_COIN_BUILDINGS_SET = new Set(), BANDIT_CASTLE_IDS = new Set();
        const buildingInfo = { id: entity.buildingId, stats: { workYieldGold: 70 } };
        const indicatorFrame = { hits }, context = null, mapAnimationTime = 100, loadedImageElementsRef = {};
        const IDLE_BUILDER_INDICATOR_IDS_SET = new Set(), DIRECT_INTERACTION_FACTORIES = [];
        const isSupportedGarden = () => false, queenId = undefined;
        const drawAnimatedCoin = (...args) => coins.push(args.slice(4, 6));
        ${source}
    `);
    const bed = { id: 'bed', buildingId: 313 };
    const coins = [], hits = [];
    run(bed, false, true, coins, hits);
    run(bed, false, false, coins, hits);
    run({ id: 'factory', buildingId: 610 }, false, true, coins, hits);
    assert.deepEqual(coins, [[100, 70]]);
    assert.deepEqual(hits, []);
    run(bed, true, true, coins, hits);
    assert.deepEqual(coins[1], [100, 70]);
    assert.equal(hits[0].id, 'bed');
});


test('the worker can receive a click before the server finishes collecting the coin', () => {
    const bed = { id: 'a', workState: 'finished', pendingCollect: true };
    assert.equal(targetAt(0, 0, [bed], [hits[0]]), 'a');
});

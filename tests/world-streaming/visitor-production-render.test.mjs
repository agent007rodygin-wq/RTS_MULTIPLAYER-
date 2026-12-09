import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const coinStart = app.indexOf('if (pendingCollect === undefined && isBuildingReadyForCollection(entity, now) &&');
const coinEnd = app.indexOf(' else if (!entity.isConstructing', coinStart);
const coin = app.slice(coinStart, coinEnd);

test('a visitor sees a rotating level-nine lily pond coin and its payout', () => {
    const draws = [];
    const hits = [];
    vm.runInNewContext(coin, {
        isBuildingReadyForCollection: () => true, isMyBuilding: () => false,
        isForeignPlayerBuilding: true, showForeignProductionCoins: true,
        isGardenBed: id => id === 585, isSupportedGarden: () => false,
        entity: { id: 'pond', buildingId: 585, ownerId: 'other', x: 1, y: 2 },
        buildingInfo: { id: 585, stats: { workYieldGold: 270 } },
        CANNON_IDS_SET: new Set(), NO_COIN_BUILDINGS_SET: new Set(), BANDIT_CASTLE_IDS: new Set(),
        productionOverlayScale: 1, zoom: 1, screenX: 40, drawY: 50,
        indicatorFrame: { hits }, IDLE_BUILDER_INDICATOR_IDS_SET: new Set(),
        DIRECT_INTERACTION_FACTORIES: [], BUILDING_BASE_GOLD_BY_ID: new Map(),
        queenId: null, productionTaxTowers: new Map(), getZoneId: () => '0_0',
        pendingCollect: undefined, now: 12345, mapAnimationTime: 12345, context: {}, loadedImageElementsRef: { current: {} },
        drawAnimatedCoin: (...args) => draws.push(args),
    });
    assert.equal(draws.length, 1);
    assert.deepEqual(draws[0].slice(4, 6), [12345, 270]);
    assert.deepEqual(hits, []);
});

test('an expired visitor pond timer selects idle frames immediately', () => {
    const start = app.indexOf('const pondWorking =');
    const end = app.indexOf('if (frames && frames.length', start);
    const idle = ['idle'];
    const working = ['working'];
    const deadline = 500;
    const run = now => vm.runInNewContext(`${app.slice(start, end)}frames;`, {
        isWorking: deadline, now, entity: { workEndTime: deadline },
        isBuildingReadyForCollection: (entity, time) => time >= entity.workEndTime,
        groupInfo: { folder: '582' }, lilyPondWorkingFrames: { 582: working },
        lilyPondIdleFrames: { 582: idle },
    });
    assert.equal(run(499), working);
    assert.equal(run(500), idle);
});

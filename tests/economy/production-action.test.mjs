import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const utils = require('../../pb_hooks/production_action_utils.cjs');

function createFixture({
    buildingId = '412',
    ownerId = 'alice',
    workState = 'idle',
    workEndTime = 0,
    inventory = { 10005: 100, 10009: 100 },
    gold = 1000,
    populationBonus = 30,
} = {}) {
    const buildingFields = {
        id: 'crusher-1',
        ownerId,
        buildingId: String(buildingId),
        zoneId: '0_0',
        workState,
        workEndTime,
        hp: 1000,
        maxHp: 1000,
        type: 'factory',
        updated: '2026-12-10 10:00:00.000Z',
        data: JSON.stringify({
            zoneId: '0_0',
            workState,
            ...(workEndTime ? { workEndTime } : {}),
            hp: 1000,
            maxHp: 1000,
            buildingId: String(buildingId),
        }),
    };
    const houseFields = {
        id: 'house-1',
        ownerId,
        buildingId: '5',
        zoneId: '0_0',
        hp: 100,
        maxHp: 100,
        data: JSON.stringify({ hp: 100, maxHp: 100, buildingId: '5' }),
    };
    const playerFields = {
        id: ownerId,
        gold,
        glory: 0,
        energy: 100,
        banEndTime: 0,
        updated: '2026-12-10 10:00:00.000Z',
        inventory: JSON.stringify(inventory),
        data: JSON.stringify({ gold, inventory, glory: 0, energy: 100 }),
    };

    const wrapRecord = (store, isHouse = false) => ({
        id: store.id,
        get: key => store[key],
        getString: key => String(store[key] ?? ''),
        set: (key, value) => {
            store[key] = (key === 'data' || key === 'inventory') && typeof value !== 'string'
                ? JSON.stringify(value)
                : value;
        },
        _raw: store,
        _isHouse: isHouse,
    });

    const buildingRec = wrapRecord(buildingFields);
    const houseRec = wrapRecord(houseFields, true);
    const playerRec = wrapRecord(playerFields);
    const saves = [];

    const tx = {
        findCollectionByNameOrId: () => ({ fields: { getByName: () => ({ name: 'hp' }) } }),
        findRecordById: (col, id) => {
            if (col === 'buildings' && id === buildingRec.id) return buildingRec;
            if (col === 'users' && id === playerRec.id) return playerRec;
            throw new Error(`not found ${col}:${id}`);
        },
        findRecordsByFilter: (col, filter) => {
            if (col === 'buildings' && filter.includes('ownerId = {:owner}')) {
                return populationBonus > 0 ? [houseRec, houseRec, houseRec, houseRec, buildingRec] : [buildingRec];
            }
            return [];
        },
        save: rec => saves.push(rec.id),
    };

    return {
        tx,
        playerRec,
        buildingFields,
        playerFields,
        saves,
        getData: () => JSON.parse(buildingFields.data),
        getPlayerData: () => JSON.parse(playerFields.data),
    };
}

test('production-action start deducts resources and sets working atomically, idempotent on double-click', () => {
    const f = createFixture({ buildingId: '412', workState: 'idle', inventory: { 10005: 40, 10009: 30 } });
    globalThis.BadRequestError = Error;
    globalThis.ForbiddenError = Error;
    const hooks = `${process.cwd()}/pb_hooks`;
    const now = 1_000_000;
    const deps = {
        isQueen: () => false,
        saveAccount: (_tx, player, values, changes) => {
            if (changes.gold) {
                const nextGold = (Number(player.get('gold')) || 0) + changes.gold;
                player.set('gold', nextGold);
                values.gold = nextGold;
            }
            if (changes.items) {
                const inv = JSON.parse(player.getString('inventory') || '{}') || {};
                for (const id of Object.keys(changes.items)) inv[id] = (Number(inv[id]) || 0) + changes.items[id];
                values.inventory = inv;
                player.set('inventory', inv);
            }
            player.set('data', values);
        },
    };

    const first = utils.action(
        f.tx,
        f.playerRec,
        f.getPlayerData(),
        { action: 'start', targetId: 'crusher-1' },
        now,
        () => 0.99,
        hooks,
        deps
    );
    assert.equal(first.started, true);
    assert.equal(first.building.workState, 'working');
    assert.ok(first.building.workEndTime > now);
    assert.equal(first.inventory[10005], 5); // 40 - 35 stones
    assert.equal(first.inventory[10009], 5); // 30 - 25 petrol

    const second = utils.action(
        f.tx,
        f.playerRec,
        f.getPlayerData(),
        { action: 'start', targetId: 'crusher-1' },
        now + 100,
        () => 0.99,
        hooks,
        deps
    );
    assert.equal(second.started, false);
    assert.equal(second.alreadyWorking, true);
    assert.equal(second.inventory[10005], 5);
});

test('production-action start fails cleanly when workers or resources are insufficient', () => {
    globalThis.BadRequestError = Error;
    globalThis.ForbiddenError = Error;
    const hooks = `${process.cwd()}/pb_hooks`;
    const deps = { isQueen: () => false, saveAccount: () => {} };

    const noRes = createFixture({ buildingId: '412', inventory: { 10005: 1, 10009: 100 } });
    assert.throws(
        () => utils.action(noRes.tx, noRes.playerRec, noRes.getPlayerData(), { action: 'start', targetId: 'crusher-1' }, 1000, () => 0.5, hooks, deps),
        /PRODUCTION_MISSING_RESOURCE/
    );
    assert.equal(noRes.getData().workState, 'idle');

    const noPop = createFixture({ buildingId: '412', populationBonus: 0 });
    assert.throws(
        () => utils.action(noPop.tx, noPop.playerRec, noPop.getPlayerData(), { action: 'start', targetId: 'crusher-1' }, 1000, () => 0.5, hooks, deps),
        /PRODUCTION_NO_WORKERS/
    );
    assert.equal(noPop.getData().workState, 'idle');
});

test('production-action collect credits gold + items, resets building to idle, and is idempotent on repeat click', () => {
    const f = createFixture({ buildingId: '412', workState: 'finished', workEndTime: 0, gold: 5000, inventory: { 10006: 10 } });
    globalThis.BadRequestError = Error;
    globalThis.ForbiddenError = Error;
    const hooks = `${process.cwd()}/pb_hooks`;
    const deps = {
        isQueen: () => false,
        saveAccount: (_tx, player, values, changes) => {
            if (changes.gold) {
                const nextGold = (Number(player.get('gold')) || 0) + changes.gold;
                player.set('gold', nextGold);
                values.gold = nextGold;
            }
            if (changes.items) {
                const inv = JSON.parse(player.getString('inventory') || '{}') || {};
                for (const id of Object.keys(changes.items)) inv[id] = (Number(inv[id]) || 0) + changes.items[id];
                values.inventory = inv;
                player.set('inventory', inv);
            }
            player.set('data', values);
        },
    };

    const res = utils.action(
        f.tx,
        f.playerRec,
        f.getPlayerData(),
        { action: 'collect', targetId: 'crusher-1' },
        2_000_000,
        () => 0.99,
        hooks,
        deps
    );
    assert.equal(res.collected, true);
    assert.equal(res.gold, 13538);
    assert.equal(res.userGold, 18538);
    assert.equal(res.items[10006], 21);
    assert.equal(res.inventory[10006], 31);
    assert.equal(res.building.workState, 'idle');
    assert.equal(res.building.workEndTime, null);
    assert.equal(f.getData().workState, 'idle');

    const repeat = utils.action(
        f.tx,
        f.playerRec,
        f.getPlayerData(),
        { action: 'collect', targetId: 'crusher-1' },
        2_000_100,
        () => 0.99,
        hooks,
        deps
    );
    assert.equal(repeat.collected, false);
    assert.equal(repeat.alreadyCollected, true);
    assert.equal(repeat.userGold, 18538);
});

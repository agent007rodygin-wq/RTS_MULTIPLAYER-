import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const domain = require('../../pb_hooks/garden_theft_domain.cjs');
const hooks = fileURLToPath(new URL('../../pb_hooks', import.meta.url));
function loadHookModule(name, loadDependency) {
    const module = { exports: {} };
    runInNewContext(readFileSync(`${hooks}/${name}`, 'utf8'), {
        module, require: loadDependency, BadRequestError: Error, ForbiddenError: Error,
    });
    return module.exports;
}
const royal = loadHookModule('royal_server_utils.js', require);
const economyAudit = { saveAccount(tx, player) { tx.save(player); } };
const clanContribution = { addCoins() {} };
const garden = loadHookModule('garden_theft_utils.cjs', name =>
    name.endsWith('/royal_server_utils.js') ? royal :
        name.endsWith('/economy_audit.js') ? economyAudit :
            name.endsWith('/clan_contribution.cjs') ? clanContribution : domain
);

function record(id, data) {
    return {
        id,
        get: key => data[key],
        getString: key => typeof data[key] === 'object' ? JSON.stringify(data[key]) : String(data[key] ?? ''),
        set: (key, value) => { data[key] = value; },
    };
}

function loadGardenUpdateHook() {
    let updateHook;
    class TestApiError extends Error {
        constructor(status, message) { super(message); this.status = status; }
    }
    runInNewContext(readFileSync(`${hooks}/garden_theft.pb.js`, 'utf8'), {
        routerAdd() {},
        $apis: { requireAuth() {}, bodyLimit() {} },
        onRecordUpdateRequest(handler) { updateHook = handler; },
        __hooks: hooks,
        require: name => name.endsWith('/garden_timer_policy.cjs')
            ? require('../../pb_hooks/garden_timer_policy.cjs') : domain,
        ApiError: TestApiError,
    });
    return updateHook;
}

function loadWorkCompletionHook() {
    let completionHook;
    runInNewContext(readFileSync(`${hooks}/work_completion.pb.js`, 'utf8'), {
        onRecordUpdateRequest(handler) { completionHook = handler; },
        __hooks: hooks,
        require: () => garden,
        ForbiddenError: Error,
        ApiError: class TestApiError extends Error { constructor(status, message) { super(message); this.status = status; } },
    });
    return completionHook;
}

function submitGardenUpdate(updateHook, current, body, incomingData) {
    const incoming = record(current.id, {
        ownerId: current.getString('ownerId'),
        buildingId: current.getString('buildingId'),
        workState: incomingData.workState,
        workEndTime: incomingData.workEndTime || 0,
        data: incomingData,
    });
    let nextCalls = 0;
    const tx = { findRecordById: () => current };
    updateHook({
        app: { runInTransaction: callback => callback(tx) },
        record: incoming,
        auth: { id: current.getString('ownerId') },
        requestInfo: () => ({ body }),
        next() { nextCalls++; },
    });
    return { incoming, nextCalls };
}

test('eleven freshly built ponds retain independent deadlines after reload', () => {
    const start = 100_000;
    const player = record('owner', {});
    const ponds = Array.from({ length: 11 }, (_, i) => record(`pond-${i}`, {
        ownerId: player.id, buildingId: '400', workState: 'idle',
        isConstructing: true, constructionEndTime: start, data: {},
    }));
    const stored = new Map();
    const tx = {
        findRecordById(collection, id) {
            if (collection === 'elections') return record(id, { queenId: player.id });
            return ponds.find(pond => pond.id === id);
        },
        findRecordsByFilter: () => ponds,
        save(pond) {
            stored.set(pond.id, JSON.parse(pond.getString('data')));
        },
    };
    const seconds = domain.getEffectiveBuildingWorkTimeSeconds(400, domain.gardenDefinition(400).stats.workTimeSeconds, {}, undefined, -1);
    for (const [index, pond] of ponds.entries()) {
        const request = { action: 'start', targetId: pond.id, stage: 400 };
        const now = start + index * 300;
        const started = garden.action(tx, player, {}, request, now, Math.random, hooks);
        assert.equal(started.building.workEndTime, now + seconds * 1000);
        assert.equal(garden.action(tx, player, {}, request, now + 1, Math.random, hooks).building.workEndTime, started.building.workEndTime);
    }
    assert.equal(stored.size, 11);
    for (const [id, state] of stored) {
        assert.equal(state.isConstructing, false, id);
        assert.equal(state.workState, 'working', id);
        assert.ok(state.workEndTime > start + 3000, id);
    }
});

test('a late construction update cannot clear a persisted pond timer', () => {
    const updateHook = loadGardenUpdateHook();
    const deadline = 165_000;
    const current = record('pond', {
        buildingId: '400', isConstructing: false, workState: 'working', workEndTime: deadline,
        data: { workState: 'working', workEndTime: deadline },
    });
    const incoming = record('pond', {
        buildingId: '400', isConstructing: false, workState: 'idle', workEndTime: deadline,
        data: { workState: 'idle' },
    });
    const tx = { findRecordById: () => current };
    updateHook({
        app: { runInTransaction: callback => callback(tx) },
        record: incoming,
        requestInfo: () => ({ body: { isConstructing: false, workState: 'idle' } }),
        next() {},
    });
    assert.equal(incoming.get('workState'), 'working');
    assert.equal(incoming.get('workEndTime'), deadline);
    assert.equal(incoming.get('data').workState, 'working');
    assert.equal(incoming.get('data').workEndTime, deadline);
});

test('a completion from an old timer cannot finish a newly started garden cycle early', () => {
    const updateHook = loadGardenUpdateHook();
    const activeDeadline = Date.now() + 60_000;
    const current = record('sunflower', {
        ownerId: 'owner', buildingId: '313', workState: 'working', workEndTime: activeDeadline,
        data: { workState: 'working', workEndTime: activeDeadline },
    });
    assert.throws(() => submitGardenUpdate(updateHook, current, {
        workState: 'finished', workEndTime: null, _workCompletionDeadline: activeDeadline - 60_000,
    }, { workState: 'finished' }), /GARDEN_TIMER_STALE/);
    assert.equal(current.get('workState'), 'working');
    assert.equal(current.get('workEndTime'), activeDeadline);
});

test('a garden timer can finish only when its current stored deadline has elapsed', () => {
    const updateHook = loadGardenUpdateHook();
    const activeDeadline = Date.now() - 2_000;
    const current = record('sunflower', {
        ownerId: 'owner', buildingId: '313', workState: 'working', workEndTime: activeDeadline,
        data: { workState: 'working', workEndTime: activeDeadline },
    });
    const result = submitGardenUpdate(updateHook, current, {
        workState: 'finished', workEndTime: null, _workCompletionDeadline: activeDeadline,
    }, { workState: 'finished' });
    assert.equal(result.nextCalls, 1);
});

test('an elapsed final-garden reset is allowed through to its transactional reset completion', () => {
    const updateHook = loadGardenUpdateHook();
    const deadline = Date.now() - 2_000;
    const current = record('sunflower-final', {
        ownerId: 'owner', buildingId: '318', workState: 'working', workEndTime: deadline,
        data: { workState: 'working', workEndTime: deadline, gardenHarvestPhase: 'resetting' },
    });
    const result = submitGardenUpdate(updateHook, current, {
        workState: 'finished', workEndTime: null, _workCompletionDeadline: deadline,
    }, { workState: 'finished' });
    assert.equal(result.nextCalls, 1);
});

test('the server completion hook commits a resetting garden to its base stage', () => {
    const completionHook = loadWorkCompletionHook();
    const deadline = Date.now() - 2_000;
    const state = {
        ownerId: 'owner', buildingId: '318', workState: 'working', workEndTime: deadline,
        type: 'sunflower', data: { buildingId: '318', workState: 'working', workEndTime: deadline, gardenHarvestPhase: 'resetting' },
    };
    const current = record('sunflower-final', state);
    current.publicExport = () => ({ ...state, data: { ...state.data } });
    let saves = 0;
    const tx = { findRecordById: () => current, save: () => { saves++; } };
    let response;
    const result = completionHook({
        app: { runInTransaction: callback => callback(tx) },
        record: current,
        auth: { id: 'owner' },
        requestInfo: () => ({ body: { workState: 'finished', _workCompletionDeadline: deadline } }),
        json: (status, value) => { response = { status, value }; return response; },
        next: () => assert.fail('reset completion must use the authoritative server save'),
    });
    assert.equal(result, response);
    assert.equal(response.status, 200);
    assert.equal(saves, 1);
    assert.equal(state.buildingId, '313');
    assert.equal(state.workState, 'idle');
    assert.equal(state.workEndTime, 0);
    assert.equal(state.data.gardenHarvestPhase, undefined);
});

test('a final-garden claimed harvest remains protected from timer completion', () => {
    const updateHook = loadGardenUpdateHook();
    const deadline = Date.now() - 2_000;
    const current = record('sunflower-final', {
        ownerId: 'owner', buildingId: '318', workState: 'working', workEndTime: deadline,
        data: { workState: 'working', workEndTime: deadline, gardenHarvestPhase: 'claimed' },
    });
    assert.throws(() => submitGardenUpdate(updateHook, current, {
        workState: 'finished', workEndTime: null, _workCompletionDeadline: deadline,
    }, { workState: 'finished' }), /GARDEN_TIMER_STALE/);
});

test('sunflower timer lengths are stage-specific, with short final harvest stages', () => {
    assert.equal(domain.gardenDefinition(313).stats.workTimeSeconds, 4000);
    assert.equal(domain.gardenDefinition(318).stats.workTimeSeconds, 8);
    assert.equal(domain.gardenDefinition(320).stats.workTimeSeconds, 6000);
    assert.equal(domain.gardenDefinition(323).stats.workTimeSeconds, 5);
});

test('starting a mushroom bed from an old growth stage uses the current server stage', () => {
    const now = 100_000;
    const player = record('owner', {});
    const bed = record('mushroom', { ownerId: player.id, buildingId: '71', workState: 'idle', data: {} });
    let saves = 0;
    const tx = {
        findRecordById(collection, id) {
            return collection === 'elections' ? record(id, { queenId: player.id }) : bed;
        },
        findRecordsByFilter: () => [bed],
        save() { saves++; },
    };
    const request = { action: 'start', targetId: bed.id, stage: 70 };
    const result = garden.action(tx, player, {}, request, now, Math.random, hooks);
    assert.equal(result.building.buildingId, 71);
    assert.equal(result.building.workState, 'working');
    assert.ok(result.building.workEndTime > now);
    assert.equal(saves, 1);
    const repeat = garden.action(tx, player, {}, request, now + 1, Math.random, hooks);
    assert.equal(repeat.building.workEndTime, result.building.workEndTime);
    assert.equal(saves, 1);
    assert.throws(() => garden.action(tx, player, {}, { ...request, stage: 274 }, now, Math.random, hooks), /GARDEN_UNAVAILABLE/);
    assert.throws(() => garden.action(tx, record('visitor', { level: 10 }), {}, request, now, Math.random, hooks), /GARDEN_UNAVAILABLE/);
});

test('an old start only refreshes a mushroom bed that is ready to harvest', () => {
    const player = record('owner', {});
    const bed = record('mushroom', { ownerId: player.id, buildingId: '73', workState: 'finished', data: {} });
    const tx = { findRecordById: () => bed, save: () => assert.fail('a stale start must not consume the harvest') };
    const response = garden.action(tx, player, {}, { action: 'start', targetId: bed.id, stage: 72 }, 100_000, Math.random, hooks);
    assert.equal(response.building.buildingId, 73);
    assert.equal(response.building.workState, 'finished');
});

test('harvest returns the saved inventory and retries cannot duplicate super-crop rewards', () => {
    const now = 100_000;
    const ownerData = { gold: 0, energy: 100, updated: '2026-12-04T11:00:00.000Z', inventory: {} };
    const owner = record('owner', ownerData);
    const bed = record('pumpkin', { ownerId: owner.id, buildingId: '94', workState: 'finished', data: {} });
    let accountSaves = 0;
    const tx = {
        findRecordById: () => bed,
        save(saved) { if (saved === owner) accountSaves++; },
    };
    const request = { action: 'collect', targetId: bed.id, stage: 94 };
    const result = garden.action(tx, owner, {}, request, now, () => 0.99, hooks);
    assert.equal(result.items[10004], 2);
    assert.equal(result.inventory[10004], 2);
    assert.equal(ownerData.inventory[10004], 2);
    assert.equal(accountSaves, 1);

    const retry = garden.action(tx, owner, {}, request, now + 1, () => 0.99, hooks);
    assert.deepEqual(JSON.parse(JSON.stringify(retry.items)), {});
    assert.equal(retry.inventory[10004], 2);
    assert.equal(ownerData.inventory[10004], 2);
    assert.equal(accountSaves, 1);
});

test('theft returns the same committed inventory snapshot as harvest', () => {
    const now = 100_000;
    const thiefData = { level: 10, gold: 0, energy: 100, updated: '2026-12-04T11:00:00.000Z', inventory: {} };
    const thief = record('thief', thiefData);
    const victim = record('victim', { data: {} });
    const bed = record('pumpkin', { ownerId: victim.id, buildingId: '94', workState: 'finished', zoneId: '', data: {} });
    let accountSaves = 0;
    const den = record('den', { ownerId: thief.id, buildingId: '6000' });
    const tx = {
        findRecordById(collection) { return collection === 'users' ? victim : bed; },
        findRecordsByFilter(_collection, filter) { return filter.includes('buildingId = "6000"') ? [den] : []; },
        save(saved) { if (saved === thief) accountSaves++; },
    };
    const result = garden.action(tx, thief, {}, { action: 'steal', targetId: bed.id, stage: 94 }, now, () => 0.99, hooks);
    assert.equal(result.items[10004], 2);
    assert.equal(result.inventory[10004], 2);
    assert.equal(thiefData.inventory[10004], 2);
    assert.equal(accountSaves, 1);
});

test('Super Mushroom 4 production awards the configured single super mushroom piece', () => {
    const definition = domain.gardenDefinition(80);
    assert.deepEqual(JSON.parse(JSON.stringify(definition.stats.produces)), [
        { id: 10003, name: 'Куски супер гриба', amount: 1 },
    ]);
});

test('garden client bounds requests and reconciles authoritative inventory snapshots by profile version', () => {
    const app = readFileSync(fileURLToPath(new URL('../../App.tsx', import.meta.url)), 'utf8');
    assert.match(app, /const applyGardenInventorySnapshot = \(owner: string, profile: \{ inventory\?: unknown; updated\?: string \}\)[\s\S]*?acceptProfileVersion\(owner, updatedAt\)/);
    assert.match(app, /if \(\(action === 'collect' \|\| action === 'steal'\) && result\.inventory && result\.updated\)\s*\{\s*applyGardenInventorySnapshot\(owner, result\);/);
    assert.match(app, /signal: AbortSignal\.timeout\(15000\)/);
    assert.match(app, /if \(action === 'collect' \|\| action === 'steal'\)\s*\{\s*try \{ await refreshGardenInventory\(owner\); \}/);
    assert.match(app, /gardenActionsInFlight\.current\.delete\(key\)/);
});

test('garden starts show an immediate local timer and defer expiry writes until the action settles', () => {
    const app = readFileSync(fileURLToPath(new URL('../../App.tsx', import.meta.url)), 'utf8');
    assert.match(app, /if \(action === 'start' && isMyBuilding\(building\)\)[\s\S]*?applyBuildingPatch\(optimisticStart\)/);
    assert.match(app, /const durationSeconds = reset \? 1 : finalStage \? 5 : info[\s\S]*?workEndTime: startedAt \+ Math\.max\(1, durationSeconds\) \* 1000/);
    assert.match(app, /const awaitingGardenAction = isSupportedGarden\(Number\(updatedB\.buildingId\)\)[\s\S]*?if \(!awaitingGardenAction && reserveWorkCompletion/);
});

test('intermediate garden stages collect atomically via garden-action and advance to next stage', () => {
    const now = 100_000;
    const ownerData = { level: 10, gold: 100, energy: 100, updated: '2026-12-10T10:00:00.000Z', inventory: {} };
    const owner = record('owner', ownerData);
    const pond = record('pond-403', { ownerId: owner.id, buildingId: '403', workState: 'finished', zoneId: '', data: {} });
    let saves = 0;
    const tx = {
        findRecordById: () => pond,
        save(saved) {
            if (saved === owner || saved === pond) saves++;
        },
    };
    const result = garden.action(tx, owner, {}, { action: 'collect', targetId: pond.id, stage: 403 }, now, () => 0.99, hooks);
    assert.equal(result.gold, 3);
    assert.equal(result.building.buildingId, 404);
    assert.equal(result.building.workState, 'idle');
    assert.equal(owner.get('gold'), 103);
    assert.equal(saves, 2);
});

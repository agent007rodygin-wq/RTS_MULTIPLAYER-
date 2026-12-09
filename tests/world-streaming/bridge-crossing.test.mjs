import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { BRIDGE_NE_ID, BRIDGE_NW_ID, bridgeBanks, monsterBridgeStep } from '../../src/game/buildings/bridges.js';

function loadHook(filename, requireHook) {
    const module = {exports: {}};
    const path = new URL(`../../pb_hooks/${filename}`, import.meta.url);
    runInNewContext(readFileSync(path, 'utf8'), {module, require: requireHook});
    return module.exports;
}

const roadRules = loadHook('owned_monster_tile_utils.js');
const rules = loadHook('bridge_tiles.cjs', name => {
    assert.equal(name, './owned_monster_tile_utils.js');
    return roadRules;
});

const tile = (buildingId, x, y, data = {}) => ({
    data,
    get: key => ({buildingId, x, y})[key],
});
const dataOf = row => row.data;

test('PocketBase accepts only a river tile with finished roads at the two matching ends', () => {
    for (const id of [BRIDGE_NE_ID, BRIDGE_NW_ID]) {
        assert.ok(rules.axis(id));
        const banks = bridgeBanks(id, 10, 10);
        const river = [tile(50004, 10, 10)];
        const roads = banks.map(p => tile(50001, p.x, p.y));
        const app = {findRecordsByFilter: (_table, _filter, _sort, _limit, _offset, point) =>
            roads.filter(row => row.get('x') === point.x && row.get('y') === point.y)};
        assert.equal(rules.canPlace(app, id, 10, 10, river, dataOf), true);
        assert.equal(rules.canPlace(app, id, 10, 10, [], dataOf), false);
        assert.equal(rules.canPlace(app, id === BRIDGE_NE_ID ? BRIDGE_NW_ID : BRIDGE_NE_ID, 10, 10, river, dataOf), false);
        roads[1].data.isConstructing = true;
        assert.equal(rules.canPlace(app, id, 10, 10, river, dataOf), false);
    }
});

test('client and server enforce opt-in and axis for monster entry, and permit retreat after opt-out', () => {
    const bridge = {id: 'bridge', buildingId: BRIDGE_NE_ID, x: 8, y: 8};
    const river = {id: 'river', buildingId: 50004, x: 8, y: 8};
    const bank = {id: 'bank', buildingId: 50001, x: 8, y: 7};
    const side = {x: 7, y: 8};
    const rows = [bridge, river, bank];
    const occupantsAt = (x, y) => rows.filter(row => row.x === x && row.y === y);
    const isRoad = row => row.buildingId === 50001;
    const monster = {id: 'pet', buildingId: 70007, ownerId: 'player'};
    const app = {findRecordsByFilter: (_table, _filter, _sort, _limit, _offset, {x, y}) =>
        occupantsAt(x, y).map(row => tile(row.buildingId, x, y, row))};
    function serverMove(from, to, enabled) {
        const current = {get: key => ({...monster, x: to.x, y: to.y})[key]};
        const original = {get: key => from[key], data: {monsterWalkBridges: enabled}};
        return rules.monsterPolicy(app, current, original, app.findRecordsByFilter('', '', '', 0, 0, to), dataOf);
    }
    assert.equal(monsterBridgeStep(monster, bank, bridge, occupantsAt, isRoad, false), false);
    assert.equal(Boolean(serverMove(bank, bridge, false).crossing), false);
    monster.monsterWalkBridges = true;
    assert.equal(monsterBridgeStep(monster, bank, bridge, occupantsAt, isRoad, false), true);
    assert.equal(Boolean(serverMove(bank, bridge, true).crossing), true);
    assert.equal(monsterBridgeStep(monster, side, bridge, occupantsAt, isRoad, false), false);
    assert.equal(Boolean(serverMove(side, bridge, true).crossing), false);
    assert.equal(monsterBridgeStep(monster, bridge, side, occupantsAt, isRoad, false), false);
    assert.equal(serverMove(bridge, side, true).badExit, true);
    monster.monsterWalkBridges = false;
    assert.equal(monsterBridgeStep(monster, bridge, bank, occupantsAt, isRoad, false), true);
    assert.equal(serverMove(bridge, bank, false).bank, true);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const module = {exports: {}};
vm.runInNewContext(fs.readFileSync(new URL('../pb_hooks/explosion_utils.js', import.meta.url), 'utf8'), {module});
const weapons = structuredClone(module.exports.weapons);
const route = fs.readFileSync(new URL('../pb_hooks/explosion.pb.js', import.meta.url), 'utf8');
const catalog = fs.readFileSync(new URL('../data/destructionWeapons.ts', import.meta.url), 'utf8');
const fields = ['baseDamageRatio', 'goldPerItem', 'energyPerItem', 'timePerItem', 'minDamage'];

test('server weapon stats match the client catalog', () => {
    for (const definition of catalog.matchAll(/\{\s*resourceId:\s*(\d+),([^}]+)\}/g)) {
        const stats = Object.fromEntries(fields.map(field => [
            field, Number(definition[2].match(new RegExp(field + ': ([0-9.]+)'))[1]),
        ]));
        assert.deepEqual(weapons[definition[1]], stats);
    }
    assert.equal(Object.keys(weapons).length, [...catalog.matchAll(/\{\s*resourceId:\s*\d+,/g)].length);
});

function scenario({gold = 100, failedSave = false, detonator = 10045, quantity = 7, target = {hp: 40, maxHp: 40, data: {hostId: 'other'}}} = {}) {
    let handler;
    vm.runInNewContext(route, {
        __hooks: '/hooks',
        require: path => path.endsWith('/explosion_utils.js') ? {weapons} : {
            withContext(_tx, context, save) {
                assert.equal(context.source, 'explosion.charge');
                assert.equal(context.actor, 'player');
                return save();
            },
        },
        BadRequestError: Error,
        ForbiddenError: Error,
        $apis: {requireAuth() {}},
        routerAdd(_method, _path, callback) { handler = callback; },
    });
    const rows = {
        users: {gold, energy: 100, inventory: {10013: 12, 10017: 47, 10045: 1}, data: {privacy: true}},
        buildings: target,
    };
    const run = () => handler({
        auth: {id: 'player'},
        requestInfo: () => ({body: {targetId: 'target', resourceId: 10013, quantity, detonator}}),
        json: (_status, response) => response,
        app: {
            runInTransaction(fn) {
                const draft = structuredClone(rows);
                fn({
                    canAccessRecord: () => true,
                    findRecordById(collection, id) {
                        const row = draft[collection];
                        return {
                            id,
                            collection: () => ({updateRule: ''}),
                            get: field => row[field],
                            getBool: field => Boolean(row[field]),
                            getString: field => row[field] ? JSON.stringify(row[field]) : '',
                            set: (field, value) => { row[field] = value; },
                        };
                    },
                    save(record) { if (record.id === 'player' && failedSave) throw Error('failed save'); },
                });
                Object.assign(rows, draft);
            },
        },
    });
    return {rows, run};
}

test('arming and charging are atomic, and subsequent clicks cannot charge again', () => {
    const {rows, run} = scenario();
    const result = run();
    assert.equal(result.building.pendingDamage, 42);
    assert.equal(result.building.destructionDurationMs, 28_000);
    assert.equal(rows.buildings.data.hostId, 'other');
    assert.equal(rows.users.data.privacy, true);
    assert.equal(rows.users.gold, 65);
    assert.equal(rows.users.energy, 93);
    assert.equal(rows.users.inventory[10013], 5);
    assert.equal(rows.users.inventory[10045], 0);
    assert.throws(run, /EXPLOSION_TARGET_UNAVAILABLE/);
    assert.equal(rows.users.gold, 65);
});

test('an insufficient balance or failed debit leaves the target and balance untouched', () => {
    for (const opts of [{gold: 10}, {failedSave: true}]) {
        const {rows, run} = scenario(opts);
        const before = structuredClone(rows);
        assert.throws(run, /EXPLOSION_INSUFFICIENT_GOLD|failed save/);
        assert.deepEqual(rows, before);
    }
});

test('a bundle of firecrackers consumes one regular detonator and reduces the timer', () => {
    const {rows, run} = scenario({detonator: 10017});
    const result = run();
    assert.equal(result.building.destructionDurationMs, 42_000);
    assert.equal(rows.users.inventory[10017], 46);
    assert.equal(rows.users.inventory[10045], 1);
    assert.equal(result.balances.inventory[10017], 46);
});

test('legacy hut and hag records without stored health can be armed', () => {
    for (const [buildingId, durability] of [[70001, 5], [70005, 80]]) {
        const {rows, run} = scenario({quantity: 1, detonator: 0, target: {
            buildingId, hp: 0, maxHp: 0, data: {},
        }});
        const {building} = run();
        assert.equal(building.hp, durability);
        assert.equal(building.maxHp, durability);
        assert.equal(building.pendingDamage, 6);
        assert.equal(rows.users.inventory[10013], 11);
    }
});

test('legacy health recovery does not reopen a dead or armed monster', () => {
    for (const data of [{hp: 0, maxHp: 5}, {pendingDamage: 6}, {isDestroying: true}]) {
        const {rows, run} = scenario({target: {buildingId: 70001, hp: 0, maxHp: 0, data}});
        assert.throws(run, /EXPLOSION_TARGET_UNAVAILABLE/);
        assert.equal(rows.users.gold, 100);
    }
});

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const require = createRequire(import.meta.url);
const { claimReadyProduction } = require('../../pb_hooks/railway_production_utils.cjs');

function fixture(fields = {}, data = {}) {
    const state = {
        ownerId: 'alice',
        buildingId: '606',
        workState: 'working',
        workEndTime: 5000,
        hp: 200,
        maxHp: 234,
        data: JSON.stringify({zoneId: '0_0', workState: 'working', workEndTime: 5000, ...data}),
        ...fields,
    };
    const record = {
        id: 'oil-rig',
        get: key => state[key],
        getString: key => String(state[key] ?? ''),
        set: (key,value) => { state[key] = value; },
    };
    const tx = {
        findRecordById(collection, id) {
            assert.equal(collection, 'buildings');
            assert.equal(id, record.id);
            return record;
        },
        save(candidate) {
            assert.equal(candidate, record);
        },
    };
    return {tx, state};
}

test('only one caller can claim an elapsed production cycle', () => {
    const {tx,state} = fixture();
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 5000, 4999), false);
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 5000, 5000), true);
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 5000, 5001), false);
    assert.equal(state.workState, 'idle');
    assert.equal(state.workEndTime, 0);
    assert.deepEqual(JSON.parse(state.data), {zoneId: '0_0', workState: 'idle'});
});

test('a changed timer, owner or building type cannot be claimed', () => {
    const {tx,state} = fixture();
    assert.equal(claimReadyProduction(tx, 'bob', 'oil-rig', 606, 5000, 6000), false);
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 610, 5000, 6000), false);
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 4999, 6000), false);
    assert.equal(state.workState, 'working');
});

test('supports finished legacy rows without a timer', () => {
    const {tx} = fixture({workState:'',workEndTime:0}, {workState:'finished',workEndTime:0});
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 0, 5000), true);
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 0, 5000), false);
});

test('construction, upgrades, destruction and dead buildings cannot be claimed', () => {
    for (const fields of [{isConstructing:true}, {isDestroying:true}, {hp:0}]) {
        const {tx} = fixture(fields);
        assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 5000, 6000), false);
    }
    const {tx} = fixture({}, {isUpgrading:true});
    assert.equal(claimReadyProduction(tx, 'alice', 'oil-rig', 606, 5000, 6000), false);
});

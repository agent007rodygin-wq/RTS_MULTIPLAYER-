import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../../pb_hooks/monster_loot.pb.js', import.meta.url), 'utf8');
const utils = require('../../pb_hooks/building_loot_utils.cjs');
const ids = require('../../pb_hooks/monster_loot_utils.cjs');
function run(data, failSave = false, existing = [], buildingId = 313) {
    let handler;
    let state = { building: true, drops: existing.slice() };
    const record = { id:'target123456789', get:k => k === 'buildingId' ? buildingId : k === 'x' ? 989 : k === 'y' ? 933 : undefined,
        getBool:() => false, getString:k => k === 'data' ? JSON.stringify(data) : k === 'gameId' ? 'target123456789' : '2026-12-02' };
    const app = { runInTransaction(callback) {
        const draft = structuredClone(state);
        const tx = { findRecordById: (collection,id) => { if(collection === 'buildings' && draft.building) return record; const row = draft.drops.find(d => d.id === id); if(row) return row; throw Error('missing'); },
            findCollectionByNameOrId:() => ({}), save:drop => { if(failSave) throw Error('disk failure'); draft.drops.push(drop.fields); } };
        event.next = () => { draft.building = false; };
        callback(tx);
        state = draft;
    } };
    const event = { app, record };
    vm.runInNewContext(source, { onRecordDeleteRequest:fn => {handler=fn;}, __hooks:'hooks', require:p => p.endsWith('/monster_loot_utils.cjs') ? ids : utils,
        Record:class { fields={}; set(k,v) {this.fields[k]=v;} } });
    let error;
    try {handler(event);} catch(e) {error=e;}
    return {state,error,restored:event.app === app};
}
test('JSON-only live schema: dead sunflower deletion stores its guaranteed resources and coins', () => {
    const {state,error,restored} = run({hp:0,timestamp:123,destructionCharge:{commandId:'bomb'}});
    assert.equal(error,undefined); assert.equal(restored,true); assert.equal(state.building,false);
    for(const [id,amount] of [[10016,2],[10021,2],[999,7132]]) assert.ok(state.drops.some(d=>d.data.itemId===id && d.data.amount===amount));
    for(const drop of state.drops) { assert.equal(drop.data.zoneId,'4_4'); assert.equal(drop.data.x,989); assert.match(drop.id,/^[a-z0-9]{15}$/); }
});
test('failed loot write rolls back building deletion', () => { const {state,error,restored}=run({hp:0},true); assert.ok(error); assert.equal(state.building,true); assert.equal(state.drops.length,0); assert.equal(restored,true); });
test('healthy deletes and records with absent hp grant no destruction rewards', () => {for(const data of [{hp:5032},{}]) { const {state}=run(data); assert.equal(state.drops.length,0); }});
test('owner delete of expired lethal charge qualifies, partial damage or future charge does not', () => {
    const base={hp:5032,isDestroying:true,pendingDamage:6600,destructionEndTime:1};
    assert.ok(run(base).state.drops.length>=3);
    assert.equal(run({...base,pendingDamage:2200}).state.drops.length,0);
    assert.equal(run({...base,destructionEndTime:Date.now()+60000}).state.drops.length,0);
});
test('same bomb keeps existing loot ids on a replay', () => {const data={hp:0,timestamp:123,destructionCharge:{commandId:'bomb'}};const first=run(data).state.drops; const second=run(data,false,first).state.drops; assert.equal(new Set(second.map(d=>d.id)).size,second.length);});
test('lethal monster delete commits a full resource stack and all coins in one transaction', () => {
    const {state,error} = run({hp:0}, false, [], 70001);
    assert.equal(error, undefined);
    assert.ok(state.drops.some(drop => drop.data.itemId === 999 && drop.data.amount === 303));
    assert.ok(state.drops.some(drop => drop.data.itemId !== 999 && drop.data.amount >= 4));
});
test('villa destruction uses the manual resource table', () => {
    const {state,error} = run({hp:0}, false, [], 146);
    assert.equal(error, undefined);
    assert.deepEqual(utils.buildBuildingRewards(146, () => 0), [
        {itemId:10026,amount:7}, {itemId:10033,amount:14},
        {itemId:10045,amount:4}, {itemId:10034,amount:31},
    ]);
    assert.ok(state.drops.some(drop => [10026,10033,10045].includes(drop.data.itemId)));
});
test('coin storage destruction drops fixed coins, with a chance for treasure', () => {
    const {state,error} = run({hp:0}, false, [], 27);
    assert.equal(error, undefined);
    assert.ok(state.drops.some(drop => drop.data.itemId === 999 && drop.data.amount === 50));
    assert.deepEqual(utils.buildBuildingRewards(27, () => 0), [
        {itemId:10000, amount:1}, {itemId:999, amount:50},
    ]);
});
test('manual-listed basic homes use their published drop tables', () => {
    assert.deepEqual(utils.buildBuildingRewards(5, () => 0), [
        {itemId:10006,amount:2}, {itemId:10010,amount:2},
        {itemId:10035,amount:2}, {itemId:999,amount:504},
    ]);
    assert.deepEqual(utils.buildBuildingRewards(7, () => 0), [
        {itemId:10033,amount:6}, {itemId:10017,amount:3},
        {itemId:10007,amount:4}, {itemId:10036,amount:2},
    ]);
    assert.deepEqual(utils.buildBuildingRewards(205, () => 0), [
        {itemId:10026,amount:50}, {itemId:10033,amount:21},
        {itemId:10045,amount:26}, {itemId:10036,amount:450},
    ]);
});
test('unlisted basic residential buildings still return coins', () => {
    for (const [buildingId, coins] of [[1000,5000],[1002,50000]]) {
        const {state,error} = run({hp:0}, false, [], buildingId);
        assert.equal(error, undefined);
        assert.ok(state.drops.some(drop => drop.data.itemId === 999 && drop.data.amount === coins), `building ${buildingId}`);
    }
});

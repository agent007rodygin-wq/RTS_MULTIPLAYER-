import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arriveAtRailStop } from '../../src/game/railway/railTrip.js';

const oil = {10008: 300};
const petrol = {10009: 5};
const quarry = {10005: 250, 10022: 3};
const blocks = {10006: 6};
const base = {wagons: [null, null, null], phase: 'travelling'};

test('waits for arrival before allowing any collection', () => {
    const trip = {...base, arriveAt: 42};
    assert.deepEqual(arriveAtRailStop(trip, {kind: 'pickup', ready: true, batch: oil}, 41), {status: 'in-transit'});
});

test('a full train leaves a finished batch available at its source', () => {
    const trip = {...base, wagons: [oil, oil, quarry]};
    assert.deepEqual(arriveAtRailStop(trip, {kind: 'pickup', ready: true, batch: oil}, 42), {status: 'skip', reason: 'full'});
});

test('oil is used to start one refinery cycle and its output stays aboard', () => {
    const trip = {...base, wagons: [oil, quarry, null]};
    const start = arriveAtRailStop(trip, {kind: 'process', state: 'idle', recipe: [{id:10008, amount:11}], durationMs: 126000}, 42);
    assert.deepEqual(start, {status: 'start', wagons: [{10008:289}, quarry, null], readyAt:126042});

    const completed = arriveAtRailStop({...trip, phase:'processing', wagons:start.wagons, cycleEndsAt:start.readyAt},
        {kind:'process', state:'finished', ready:true, cycleEndsAt:start.readyAt, batch:petrol}, start.readyAt);
    assert.deepEqual(completed, {status:'collect', wagons:[{10008:289}, quarry, petrol]});
});

test('a processing stop cannot collect a different production cycle', () => {
    assert.deepEqual(arriveAtRailStop({...base, phase:'processing', cycleEndsAt:100},
        {kind:'process', state:'finished', ready:true, cycleEndsAt:99, batch:blocks}, 100),
        {status:'blocked', reason:'cycle-changed'});
});

test('missing ingredients do not modify the manifest or start the crusher', () => {
    assert.deepEqual(arriveAtRailStop({...base, wagons:[quarry, null, null]},
        {kind:'process', state:'idle', recipe:[{id:10005, amount:11}, {id:10009, amount:1}], durationMs:1262000}, 42),
        {status:'blocked', reason:'missing-ingredients'});
});

test('checks there is room for output before starting a cycle', () => {
    assert.deepEqual(arriveAtRailStop({...base, wagons:[oil, oil, quarry]},
        {kind:'process', state:'idle', recipe:[{id:10008, amount:11}], durationMs:126000}, 42),
        {status:'blocked', reason:'full'});
});

test('terminal arrival totals the loads without altering the input manifest', () => {
    const trip = {...base, wagons:[oil, oil, blocks]};
    assert.deepEqual(arriveAtRailStop(trip, {kind:'station'}, 42),
        {status:'deliver', cargo:{10008:600,10006:6}, wagons:[null,null,null]});
    assert.deepEqual(trip.wagons, [oil, oil, blocks]);
});

test('combined route carries refinery petrol into the crusher and delivers the remaining freight', () => {
    const recipe = [{id:10005, amount:11}, {id:10009, amount:1}];
    const trip = {...base, wagons:[oil, quarry, petrol, null]};
    const start = arriveAtRailStop(trip, {kind:'process', state:'idle', recipe, durationMs:1262000}, 42);
    assert.equal(start.status, 'start');
    const readyTrip = {...trip, phase:'processing', wagons:start.wagons, cycleEndsAt:start.readyAt};
    const pickup = arriveAtRailStop(readyTrip, {kind:'process', state:'finished', ready:true,
        cycleEndsAt:start.readyAt,batch:blocks}, start.readyAt);
    assert.equal(pickup.status, 'collect');
    const delivered = arriveAtRailStop({...base,wagons:pickup.wagons}, {kind:'station'}, start.readyAt);
    assert.deepEqual(delivered.cargo, {10008:300,10005:239,10022:3,10009:4,10006:6});
});

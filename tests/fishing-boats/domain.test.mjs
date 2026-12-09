import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {
    findDock, mapConnectedRiver, chooseFishingPath, planReturn, rollManualCatch,
    catchFish, saleValue, automaticFish, boatRules,
} = require('../../pb_hooks/fishing_boat_domain.cjs');

test('spawns on water beside the shipyard and accepts a one-tile pond', () => {
    const river = mapConnectedRiver([{x:1,y:0}], {x:0,y:0});
    assert.deepEqual(findDock(river),{x:1,y:0});
    assert.deepEqual(chooseFishingPath(river,{x:1,y:0},()=>0),[{x:1,y:0}]);
});

test('follows bends and branches and prefers the far reach of a connected channel', () => {
    const river = mapConnectedRiver([
        {x:1,y:0},{x:2,y:0},{x:2,y:1},{x:2,y:2},{x:3,y:2},
        {x:0,y:2},{x:9,y:9},
    ],{x:0,y:0});
    const route=chooseFishingPath(river,{x:1,y:0},()=>.99);
    assert.deepEqual(route,[{x:1,y:0},{x:2,y:0},{x:2,y:1},{x:2,y:2},{x:3,y:2}]);
    assert.equal(river.tiles.has('0,2'),false);
    assert.deepEqual(planReturn(river,{x:3,y:2}),[...route].reverse());
});

test('a broken connection preserves isolation instead of teleporting the boat', () => {
    const river=mapConnectedRiver([{x:1,y:0},{x:3,y:0}],{x:0,y:0});
    assert.equal(planReturn(river,{x:3,y:0}),null);
    assert.equal(chooseFishingPath(river,{x:3,y:0},()=>0),null);
});

test('mixed cargo uses one place per fish and charges the actual species price', () => {
    let cargo={};
    for(let i=0;i<29;i++)cargo=catchFish(cargo,boatRules.capacity,automaticFish);
    cargo=catchFish(cargo,boatRules.capacity,'goldfish');
    assert.equal(catchFish(cargo,boatRules.capacity,automaticFish),null);
    assert.equal(saleValue(cargo),29*35+1500);
    assert.notEqual(catchFish(cargo,boatRules.capacity+1,automaticFish),null);
});

test('manual catch can miss and rare spots enlarge the species pool', () => {
    assert.equal(rollManualCatch(0,()=>.99),null);
    const rolls=[.2,.99,.99];
    assert.equal(rollManualCatch(1,()=>rolls.shift()),'goldfish');
    assert.equal(saleValue({[automaticFish]:1}),35);
});

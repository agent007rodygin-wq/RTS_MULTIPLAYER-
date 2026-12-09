import test from 'node:test';import assert from 'node:assert/strict';
import {getBuildingUnloadBlockReason}from '../../src/game/buildings/buildingUnloadEligibility.js';
const info={category:'Буквы',stats:{durability:4504}},building={hp:4504,maxHp:4504,workState:'idle'};
test('own modal category predicate accepts gifts and letters but no other types',()=>{for(const category of ['Буквы','Подарки'])assert.equal(getBuildingUnloadBlockReason(building,{...info,category}),null);assert.ok(getBuildingUnloadBlockReason(building,{...info,category:'Жилье'}));});
test('damaged, destroyed or busy objects cannot be reset through inventory',()=>{for(const changes of [{hp:4503},{hp:0},{isConstructing:true},{isDestroying:true},{workState:'ready'},{workState:'working'},{workEndTime:200}])assert.ok(getBuildingUnloadBlockReason({...building,...changes},info,100));});

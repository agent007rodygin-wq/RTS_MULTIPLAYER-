import test from 'node:test';import assert from 'node:assert/strict';
import {isKotofeyTileBlocked} from '../../src/game/monsters/kotofeyLogic.js';
import {getMonsterMoveInterval} from '../../src/game/monsters/monsterMovement.js';
import {planOwnedMonsterSeparation,canPlaceOnOwnedRoad} from '../../src/game/monsters/ownedMonsterSeparation.js';
import {getChatDisplayTab,isChatMessageVisible} from '../../src/game/chat/systemMessageRouting.js';
const pet=(id,type=70007,x=5,y=5)=>({id,buildingId:type,x,y,ownerId:'self',hp:100,monsterMode:'patrol'});
const road={id:'road',buildingId:50001,x:6,y:5,ownerId:'self',hp:100};
test('four friendly types walk allowed own roads across mask; foreign roads/static blocks still block',()=>{
 for(const id of [70007,70008,70009,70010]){const m=pet('m',id);assert.equal(isKotofeyTileBlocked(m,6,5,[road],new Set(),{},false,()=>true),false);assert.equal(isKotofeyTileBlocked(m,6,5,[{...road,ownerId:'other'}],new Set(),{},false,()=>true),true);assert.equal(isKotofeyTileBlocked(m,6,5,[road,pet('n',70008,6,5)],new Set(),{},false,()=>true),false);assert.equal(isKotofeyTileBlocked(m,6,5,[road,{...pet('b',1,6,5)}],new Set(),{},false,()=>true),true);}
});
test('only owned academy patrol intervals shorten and road placement remains owner/type guarded',()=>{for(const id of [70007,70008,70009,70010]){assert.equal(getMonsterMoveInterval(id,'m','self'),30000);assert.ok(getMonsterMoveInterval(id,'m','monster')>=12000);assert.equal(canPlaceOnOwnedRoad(id,'self',road),true);assert.equal(canPlaceOnOwnedRoad(id,'other',road),false);}assert.equal(canPlaceOnOwnedRoad(1,'self',road),false);});
test('overlap waits3s, selects unique free neighboring road/empty cells and avoids incoming tile',()=>{
 const a=pet('a'),b={...pet('b',70008),lastMoveTime:10};const observations=new Map();const previous=new Map([['b',{x:6,y:5}]]);
 const args={ownerId:'self',buildings:[a,b,road],observations,previousPositions:previous,isHost:()=>true,blockedResources:new Set(),forestBlocked:()=>false,isWrappedWorld:false};
 assert.equal(planOwnedMonsterSeparation({...args,now:1000}).length,0);assert.equal(planOwnedMonsterSeparation({...args,now:3999}).length,0);
 const moves=planOwnedMonsterSeparation({...args,now:4000});assert.equal(moves.length,1);assert.equal(moves[0].monster.id,'b');assert.notDeepEqual({x:moves[0].x,y:moves[0].y},previous.get('b'));
 const blocked=[{...pet('l',1,4,5)},{...pet('d',1,5,6)},{...pet('u',1,5,4)}];args.buildings=[a,b,road,...blocked];const fallback=planOwnedMonsterSeparation({...args,now:4500});assert.equal(fallback[0].x,6);assert.equal(fallback[0].y,5);
});
test('system chatter only in Loot; player chat/TUT unchanged; clan notices stay clan-restricted',()=>{
 assert.equal(getChatDisplayTab({type:'system',tab:'general'}),'loot');assert.equal(getChatDisplayTab({type:'normal',tab:'general',teleportCoordinates:{x:1,y:1}}),'general');
 assert.equal(isChatMessageVisible({type:'system',tab:'all'},'general',null),false);assert.equal(isChatMessageVisible({type:'system',tab:'all'},'loot',null),true);
 assert.equal(isChatMessageVisible({type:'system',tab:'clan',clanId:'secret'},'loot','other'),false);
});
test('separation preserves each continuous timer as others arrive, reserves tiles, never moves unhosted/foreign pets',()=>{
 const a=pet('a'),b={...pet('b'),lastMoveTime:10},c={...pet('c'),lastMoveTime:20};const observations=new Map();
 const args={ownerId:'self',buildings:[a,b],observations,previousPositions:new Map(),isHost:()=>true,blockedResources:new Set(),forestBlocked:()=>false,isWrappedWorld:false};
 planOwnedMonsterSeparation({...args,now:100});planOwnedMonsterSeparation({...args,buildings:[a,b,c],now:2500});
 const first=planOwnedMonsterSeparation({...args,buildings:[a,b,c],now:3100});assert.equal(first.length,1);assert.equal(first[0].monster.id,'b');
 const all=planOwnedMonsterSeparation({...args,buildings:[a,b,c],now:5500});assert.equal(all.length,2);assert.notEqual(`${all[0].x},${all[0].y}`,`${all[1].x},${all[1].y}`);
 assert.equal(planOwnedMonsterSeparation({...args,now:9000,isHost:()=>false}).length,0);
 assert.equal(planOwnedMonsterSeparation({...args,now:10000,ownerId:'other'}).length,0);assert.equal(observations.size,0);
});
test('surrounded pets wait safely, friendly roads do not allow escaping into houses/trees/bounds',()=>{
 const a=pet('a',70007,0,0),b=pet('b',70008,0,0);const args={ownerId:'self',buildings:[a,b,{...road,x:1,y:0,ownerId:'other'}],observations:new Map(),previousPositions:new Map(),isHost:()=>true,blockedResources:new Set(['0,1']),forestBlocked:()=>false,isWrappedWorld:false};
 planOwnedMonsterSeparation({...args,now:1});assert.equal(planOwnedMonsterSeparation({...args,now:4000}).length,0);
});
test('a stationary troll stacked on a wheat bed moves to the adjacent road', () => {
 const troll={...pet('troll',70008),monsterMode:'stand'};
 const bed={...pet('wheat',280)};
 const args={ownerId:'self',buildings:[troll,bed,road],observations:new Map(),previousPositions:new Map(),
  isHost:()=>true,blockedResources:new Set(),forestBlocked:()=>true,isWrappedWorld:false};
 assert.equal(planOwnedMonsterSeparation({...args,now:1000}).length,0);
 const moves=planOwnedMonsterSeparation({...args,now:4000});
 assert.deepEqual(moves.map(({monster,x,y})=>[monster.id,x,y]),[['troll',6,5]]);
});

import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
import test from 'node:test';import assert from 'node:assert/strict';
import {DEFAULT_TROLL_SETTINGS,normalizeTrollSettings}from '../../src/game/monsters/trollLogic.js';
import {normalizeKotofeySettings,isKotofeyTileBlocked}from '../../src/game/monsters/kotofeyLogic.js';
import {chooseMonsterBackgroundMove}from '../../src/game/monsters/monsterBackgroundMove.js';
import {canPlaceOnOwnedRoad}from '../../src/game/monsters/ownedMonsterSeparation.js';
test('new and legacy trolls for every player always have own-road movement, old false cannot strand them',()=>{
 assert.equal(DEFAULT_TROLL_SETTINGS.walkRoads,true);
 for(const ownerId of ['player-a','player-b'])for(const settings of [{},{walkRoads:false},{walkRoads:true}]){
 const m={id:'t',buildingId:70008,ownerId,x:9,y:949,monsterMode:'patrol',trollSettings:settings};
 assert.equal(normalizeTrollSettings(m).walkRoads,true);assert.equal(normalizeKotofeySettings(m).walkRoads,true);
 const road={id:'r',buildingId:50001,ownerId,x:10,y:949,hp:1};assert.equal(isKotofeyTileBlocked(m,10,949,[road],new Set(),{},false,()=>true),false);
 assert.equal(isKotofeyTileBlocked(m,10,949,[{...road,ownerId:'stranger'}],new Set(),{},false,()=>false),true);
 assert.equal(isKotofeyTileBlocked(m,10,949,[road,{id:'house',buildingId:301,ownerId,x:10,y:949,hp:100}],new Set(),{},false,()=>false),true);
 }
});
test('boxed legacy troll can step onto its road, while stand remains stationary and other monsters keep their setting',()=>{
 const m={id:'t',buildingId:70008,ownerId:'self',x:9,y:949,monsterMode:'patrol',trollSettings:{walkRoads:false}};
 const buildings=[m,{id:'r1',buildingId:50001,ownerId:'self',x:10,y:949,hp:1},{id:'r2',buildingId:50001,ownerId:'self',x:8,y:949,hp:1},{id:'bed',buildingId:314,ownerId:'self',x:9,y:950,hp:100},{id:'river',buildingId:50004,ownerId:'self',x:9,y:948,hp:999999}];
 const info=[{id:70008,stats:{isMonster:true}},{id:314,category:'Грядки',stats:{durability:100}},{id:50001,stats:{}},{id:50004,stats:{}}];const occupied=new Set(buildings.map(b=>`${b.x},${b.y}`));const plan=m=>chooseMonsterBackgroundMove(m,buildings,info,occupied,new Set(),new Map(),false,undefined,{dx:1,dy:0},[],{},()=>false);
 assert.ok(plan(m).chosenMove);assert.equal(plan({...m,monsterMode:'stand'}).chosenMove,null);
 assert.equal(isKotofeyTileBlocked({...m,buildingId:70007,kotofeySettings:{walkRoads:false}},10,949,buildings,new Set(),{},false,()=>false),true);
});

test('controls expose own-road capability and keep patrol/stand as explicit player commands',()=>{
 const source=fs.readFileSync(new URL('../../src/components/game/TrollControlsPanel.tsx',import.meta.url),'utf8');const exports={};const React={createElement:(type,props,...children)=>({type,props:props||{},children})};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,{exports,require:id=>id==='react'?{...React,default:React}:{normalizeTrollSettings,useBuildingDetailLanguage:()=>({t:(k,...args)=>args.length?args.reduce((s,a,i)=>s.replace(`{${i}}`,a),k):k,language:'ru'})}});
 const modes=[],patches=[];const tree=exports.TrollControlsPanel({monsterMode:'stand',trollSettings:{walkRoads:false},onSetMode:m=>modes.push(m),onChange:p=>patches.push(p),showModeButtons:true});const nodes=[];const visit=x=>{if(Array.isArray(x)){x.forEach(visit);return;}if(x&&typeof x==='object'){nodes.push(x);visit(x.children);}};visit(tree);assert.equal(modes.length,0);
 const text=JSON.stringify(tree);assert.match(text,/Свои дороги всегда доступны/);assert.doesNotMatch(text,/Разрешить ходить по своим дорогам/);for(const n of nodes.filter(x=>x.type==='input'))n.props.onChange({target:{checked:true}});assert.ok(patches.every(p=>!Object.hasOwn(p,'walkRoads')));for(const n of nodes.filter(x=>x.type==='button'))n.props.onClick();assert.deepEqual(modes,['patrol','stand']);
});

test('canPlaceOnOwnedRoad allows monsters on player own roads and rejects solid buildings or stranger roads',()=>{
 for(const mId of [70007, 70008, 70009, 70010]) {
  assert.equal(canPlaceOnOwnedRoad(mId, 'user123', { buildingId: 50001, ownerId: 'user123' }), true);
  assert.equal(canPlaceOnOwnedRoad(mId, 'user123', { data: { buildingId: 50001, ownerId: 'user123' } }), true);
  assert.equal(canPlaceOnOwnedRoad(mId, 'user123', { buildingId: 50001, ownerId: 'stranger' }), false);
  assert.equal(canPlaceOnOwnedRoad(mId, 'user123', { buildingId: 50001, ownerId: 'user123', isDestroying: true }), false);
  assert.equal(canPlaceOnOwnedRoad(mId, 'user123', { buildingId: 50001, ownerId: 'user123', hp: 0 }), false);
 }
 // Non-monsters cannot be placed on roads
 assert.equal(canPlaceOnOwnedRoad(201, 'user123', { buildingId: 50001, ownerId: 'user123' }), false);
 assert.equal(canPlaceOnOwnedRoad(undefined, 'user123', { buildingId: 50001, ownerId: 'user123' }), false);
});

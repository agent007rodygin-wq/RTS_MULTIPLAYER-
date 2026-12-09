import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
import {BONE_STEWARD_ID,DRAGON_FOREMAN_ID} from '../../src/game/monsters/monsterIds.js';
import {bridgeAxis} from '../../src/game/buildings/bridges.js';
import {isKotofeyRepairCandidate,getKotofeyRepairAmount} from '../../src/game/monsters/kotofeyLogic.js';
const app=fs.readFileSync(new URL('../../App.tsx',import.meta.url),'utf8'),pb=fs.readFileSync(new URL('../../src/pocketbase.ts',import.meta.url),'utf8');
test('column-only step cannot replace full metadata with a partial monster; next JSON write keeps chosen mode/settings',()=>{
 const start=pb.indexOf("    if (ref.collectionName === 'users') {\n      updateDocMetadataCache.delete(cacheKey);",pb.indexOf('await pb.collection(ref.collectionName).update(targetId, payload)'));
 const end=pb.indexOf('    clearDeletedRecord(',start);assert.ok(start>0&&end>start);
 const cache=new Map([['pet',{current:{monsterMode:'patrol'},rawJson:{monsterMode:'patrol',kotofeySettings:{walkRoads:true}},ts:1}]]);
 vm.runInNewContext(ts.transpileModule(pb.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,{sanitizePbId:String,ref:{collectionName:'buildings'},movementColumnFastPath:true,updateDocMetadataCache:cache,cacheKey:'pet',targetId:'pet',current:{},resolved:{x:6,lastMoveTime:10},currentRawDataJson:null,payload:{x:6,lastMoveTime:10},Date});
 const metadata=cache.get('pet');assert.ok(!metadata||metadata.rawJson?.monsterMode==='patrol','step polluted metadata cache with incomplete JSON');
 const serverData={monsterMode:'patrol',kotofeySettings:{walkRoads:true},hp:90};const next={...(metadata?.rawJson||serverData),direction:{dx:1,dy:0}};assert.equal(next.monsterMode,'patrol');assert.equal(next.kotofeySettings.walkRoads,true);assert.equal(next.hp,90);
});
test('world reconciliation keeps a road and multiple friendly monsters sharing its tile',()=>{
 const start=app.indexOf('            const tileDedup = new Map<string, PlacedBuilding>();');const end=app.indexOf('            if (RUNTIME_AUDIT_ENABLED)',start);assert.ok(start>0);
 const entities=[{id:'road',buildingId:50001,x:5,y:5,ownerId:'self',hp:100},{id:'cat',buildingId:70007,x:5,y:5,ownerId:'self',hp:100},{id:'troll',buildingId:70008,x:5,y:5,ownerId:'self',hp:100}];
 entities.push({id:'foreman',buildingId:DRAGON_FOREMAN_ID,x:5,y:5,ownerId:'self',hp:100});
 const context={BONE_STEWARD_ID,DRAGON_FOREMAN_ID,bridgeAxis,markMergePhase(){},newBuildings:entities,getBuildingById:id=>({stats:{isMonster:id>=70001&&id<=DRAGON_FOREMAN_ID}}),recentMoveInteractionRef:{current:new Map()},nowMs:1000,STICKY_INTERACTION_MS:5000,isRiverBuilding:()=>false,isRoadBuilding:id=>id===50001,isPavementBuilding:()=>false,isRailBuilding:()=>false,isGroundTileId:id=>id===50001};
 vm.runInNewContext(ts.transpileModule(app.slice(start,end)+'\nglobalThis.result=dedupedBuildings;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);assert.deepEqual(Array.from(context.result,b=>b.id).sort(),['cat','foreman','road','troll']);
});
test('patrolling Kotofey can select and repair its damaged sunflower bed, never healthy beds or stand mode',()=>{
 const cat={id:'cat',buildingId:70007,ownerId:'self',monsterMode:'patrol',x:5,y:5,hp:100};const bed={id:'bed',buildingId:9,ownerId:'self',hp:70,maxHp:100,x:6,y:5};const info=[{id:70007,stats:{durability:100}},{id:9,category:'Грядки',stats:{durability:100}}];
 assert.equal(isKotofeyRepairCandidate(cat,bed,info,{}),true);assert.equal(getKotofeyRepairAmount(info[0],info[1],bed,{monster:cat,allBuildings:[cat,bed]}),30);assert.equal(isKotofeyRepairCandidate({...cat,monsterMode:'stand'},bed,info,{}),false);assert.equal(isKotofeyRepairCandidate(cat,{...bed,hp:100},info,{}),false);
});
test('queued bed repair updates health and persists repair without exceeding maxHP',()=>{
 const start=app.indexOf('                    if (healMap.has(entityDamageKey)) {');const end=app.indexOf('                    // Apply cannon/monster damage',start);assert.ok(start>0&&end>start);
 const writes=[];const context={healMap:new Map([['bed',300]]),entityDamageKey:'bed',updatedB:{id:'bed',buildingId:9,hp:70,maxHp:100,x:6,y:5},buildingByIdMap:new Map([[9,{stats:{durability:100}}]]),stateChanged:false,structuralStateChanged:false,clearMonsterTargetLocksForBuilding(){},lastInteractionRef:{current:new Map()},now:10,floatingHeals:[],deletingBuildingsRef:{current:new Set()},updateBuildingDocSafe:(id,data)=>writes.push({id,data})};
 vm.runInNewContext(ts.transpileModule(app.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);assert.equal(context.updatedB.hp,100);assert.equal(writes[0].id,'bed');assert.equal(writes[0].data.hp,100);assert.equal(context.floatingHeals[0].text,'+30 💚');
});

test('moving a building across sectors preserves the saved construction state after reload', () => {
 const wrapStart = pb.indexOf('function wrapData(');
 const wrapEnd = pb.indexOf('function unwrapData(', wrapStart);
 const patchStart = pb.indexOf('    payload = movementColumnFastPath');
 const patchEnd = pb.indexOf('    // Authoritative ban preservation', patchStart);
 assert.ok(wrapStart >= 0 && wrapEnd > wrapStart && patchStart >= 0 && patchEnd > patchStart);
 const context = {
  ref: { collectionName: 'buildings', id: 'construction' },
  resolved: { x: 201, y: 5, lastMoveTime: 1000 },
  movementColumnFastPath: true,
  ZONE_SIZE: 200,
  current: {}, currentRawDataJson: null, payload: {},
  KNOWN_FIELDS_BY_COLLECTION: { buildings: ['gameId', 'x', 'y', 'zoneId', 'lastMoveTime'] },
  DATA_FIELDS_BY_COLLECTION: {}, SYSTEM_FIELDS: [], AUTH_FIELDS: [],
 };
 const source = pb.slice(wrapStart, wrapEnd) + pb.slice(patchStart, patchEnd);
 vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
 const saved = { x: 199, y: 5, zoneId: '0_0', data: { isConstructing: true, constructionEndTime: 120000, hp: 80 } };
 const reloaded = { ...saved, ...context.payload };
 assert.deepEqual(JSON.parse(JSON.stringify(context.payload)), {
  x: 201, y: 5, zoneId: '1_0', lastMoveTime: 1000,
 });
 assert.deepEqual(reloaded.data, { isConstructing: true, constructionEndTime: 120000, hp: 80 });
});

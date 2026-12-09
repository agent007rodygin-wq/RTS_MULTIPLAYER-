import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const helper=fs.readFileSync(new URL('../../pb_hooks/monster_order_utils.js',import.meta.url),'utf8');const m={exports:{}};vm.runInNewContext(helper,{module:m});const {mergeOrders}=m.exports;
test('many stale step/combat payloads cannot change patrol; explicit owner stop/start can',()=>{
 let data={monsterMode:'stand',kotofeySettings:{walkRoads:true},hp:100};data=mergeOrders(data,{...data,monsterMode:'patrol'},{monsterMode:'patrol'},true);
 for(let i=0;i<12;i++){data=mergeOrders(data,{monsterMode:'stand',direction:{dx:1,dy:0},hp:100-i},null,true);assert.equal(data.monsterMode,'patrol');assert.equal(data.kotofeySettings.walkRoads,true);assert.equal(data.hp,100-i);}
 data=mergeOrders(data,{...data},{monsterMode:'stand'},true);assert.equal(data.monsterMode,'stand');data=mergeOrders(data,{...data,monsterMode:'patrol'},{monsterMode:'patrol'},false);assert.equal(data.monsterMode,'stand');
});
test('road neighbor lookups see ground even when a mobile entity occupies that cell',()=>{
 const s=fs.readFileSync(new URL('../../App.tsx',import.meta.url),'utf8');const start=s.indexOf('    const getSpatialBuildingAt = useCallback('),end=s.indexOf('    const taxiWorld = useMemo',start);const road={id:'road',buildingId:50001,x:2,y:3,hp:100},pet={id:'pet',buildingId:70008,x:2,y:3,hp:100};
 const c={useCallback:f=>f,placedBuildingsRef:{current:[road,pet]},lastBuildingsRefForSpatial:{current:null},spatialBuildingsGenerationRef:{current:0},spatialBuildingsMapRef:{current:new Map()},spatialGroundBuildingsMapRef:{current:new Map()},spatialGroundBuildingLayersMapRef:{current:new Map()},spatialBridgesMapRef:{current:new Map()},bridgeAxis:()=>undefined,isGroundTileId:id=>id===50001,airportFootprint:()=>null,WORLD_WIDTH_TILES:1000,isWorldWrapped:false,TREBUCHET_ID:999,Date};
 vm.runInNewContext(ts.transpileModule(s.slice(start,end)+'\nglobalThis.buildingAt=getSpatialBuildingAt;globalThis.groundAt=getSpatialGroundBuildingAt;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);assert.equal(c.buildingAt(2,3).id,'pet');assert.equal(c.groundAt(2,3).id,'road');c.placedBuildingsRef.current=[road,{...pet,x:3}];assert.equal(c.groundAt(2,3).id,'road');
 for(const name of ['isRoadAt','isPavementAt']){const a=s.indexOf('const '+name+' =');const b=s.indexOf('};',a);assert.match(s.slice(a,b),/getSpatialGroundBuildings?At/);}
 const railAt=s.slice(s.indexOf('const isRailAt ='),s.indexOf('};',s.indexOf('const isRailAt =')));
 assert.match(railAt,/hasRailNeighbor/);
 assert.match(s.slice(s.indexOf('const hasRailNeighbor ='),s.indexOf('const taxiWorld =')),/getSpatialGroundBuildingsAt/);
});

test('PocketBase raw JSON byte arrays and strings retain saved orders',()=>{
 const old={monsterMode:'patrol',kotofeySettings:{walkRoads:true}};const bytes=Array.from(Buffer.from(JSON.stringify(old)));const result=mergeOrders(bytes,Array.from(Buffer.from(JSON.stringify({hp:80,monsterMode:'stand'}))),null,false);assert.equal(result.monsterMode,'patrol');assert.equal(result.kotofeySettings.walkRoads,true);assert.equal(result.hp,80);assert.equal(mergeOrders(JSON.stringify(old),'{"hp":90}',null,false).monsterMode,'patrol');
});

test('adapter marks only order-only writes, never full monster snapshots, as commands',()=>{
 const s=fs.readFileSync(new URL('../../src/pocketbase.ts',import.meta.url),'utf8');const end=s.indexOf('    await pb.collection(ref.collectionName).update(targetId, payload);',s.indexOf('async function updateDocInternal'));const start=s.lastIndexOf("    if (ref.collectionName === 'buildings'",end);
 for(const [data,expected] of [[{monsterMode:'patrol'},true],[{kotofeySettings:{walkRoads:true}},true],[{monsterWalkBridges:true},true],[{x:1,monsterMode:'stand'},false],[{hp:100},false]]){const c={ref:{collectionName:'buildings'},payload:{},data};vm.runInNewContext(ts.transpileModule(s.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);assert.equal(Boolean(c.payload._monsterOrders),expected);}
});

test('production hook keeps saved orders when an ordinary patch replaces data with zone only', () => {
 const main = fs.readFileSync(new URL('../../pb_hooks/main.pb.js', import.meta.url), 'utf8');
 let handler;
 vm.runInNewContext(main.slice(main.indexOf('// Owner commands are separate'),main.indexOf('// Guard against premature construction completion')), {
  onRecordUpdateRequest: fn => { handler = fn; },
  require: () => ({ mergeOrders }),
  __hooks: '/hooks',
 });
 let fetched = 0;
 let nextData;
 const saved = {monsterMode:'patrol', monsterWalkBridges:true, kotofeySettings:{walkRoads:true}, hp:80};
 const event = body => ({
  requestInfo: () => ({body}),
  auth: {id:'owner'},
  record: {
   id: 'healer',
   get: key => key === 'ownerId' ? 'owner' : 70009,
   getString: () => JSON.stringify(body.data),
   set: (_, value) => { nextData = value; },
  },
  app: {runInTransaction(fn) { return fn(this); }, findRecordById: () => {
   fetched++;
   return {get: ()=>'owner', getString:()=>JSON.stringify(saved)};
  }},
  next() {},
 });
 handler(event({x:12}));
 assert.equal(fetched,0);
 handler(event({data:{zoneId:'2_2'}}));
 assert.equal(nextData.monsterMode,'patrol');
 assert.equal(nextData.monsterWalkBridges,true);
 assert.equal(nextData.kotofeySettings.walkRoads,true);
 assert.equal(nextData.hp,80);
 assert.equal(nextData.zoneId,'2_2');
 handler(event({data:{zoneId:'2_2'},_monsterOrders:{monsterMode:'stand'}}));
 assert.equal(nextData.monsterMode,'stand');
});

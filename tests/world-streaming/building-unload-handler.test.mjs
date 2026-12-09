import {isBuildingStorable} from '../../src/game/buildings/buildingUnloadEligibility.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const s=fs.readFileSync('App.tsx','utf8'),a=s.indexOf('    const handleUnload = useCallback('),b=s.indexOf('    }, [selectedBuilding, user, isMyBuilding, removeBuildingFromSnapshotCaches]);',a)+'    }, [selectedBuilding, user, isMyBuilding, removeBuildingFromSnapshotCaches]);'.length;const code=ts.transpileModule(s.slice(a,b)+'\nglobalThis.unload=handleUnload;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(){let resolve,reject,requests=0,removed=[],placed=[{id:'placed-1'}],inventory={999:20,20045:0},selected={building:{id:'placed-1',ownerId:'self'},info:{id:20045}},alerts=[];const context={noticeText:key=>key,useCallback:fn=>fn,selectedBuilding:selected,user:{uid:'self'},userRef:{current:{uid:'self'}},unloadBuildingInFlightRef:{current:false},flushPendingUserResourceUpdatesRef:{current:()=>{}},userResourceWritesInFlightRef:{current:new Set()},userResourceWriteFailuresRef:{current:0},isMyBuilding:()=>true,getBuildingUnloadBlockReason:()=>null,setIsUnloadProcessing(){},requestBuildingUnload:()=>{requests++;return new Promise((yes,no)=>{resolve=yes;reject=no})},removeBuildingFromSnapshotCaches:id=>removed.push(id),placedBuildingsRef:{current:placed},setPlacedBuildings:next=>{placed=next},inventoryRef:{current:inventory},setInventory:next=>{inventory=next},setSelectedBuilding:fn=>{selected=fn(selected)},alert:m=>alerts.push(m)};vm.createContext(context);vm.runInContext(code,context);return {context,get requests(){return requests},get inventory(){return inventory},get placed(){return placed},removed,alerts,resolve:x=>resolve(x),reject:x=>reject(x)};}
test('unload waits for server, blocks duplicates and reconciles only granted item',async()=>{const f=fixture(),pending=f.context.unload();await f.context.unload();await new Promise(r=>setImmediate(r));assert.equal(f.requests,1);assert.equal(f.placed.length,1);assert.equal(f.inventory[20045],0);f.resolve({buildingId:20045,removedBuildingId:'placed-1',recordId:'native-1',inventory:{20045:1,999:0}});await pending;assert.equal(f.placed.length,0);assert.equal(f.inventory[20045],1);assert.equal(f.inventory[999],20);assert.ok(f.removed.includes('native-1'));});
test('failed unload leaves object and inventory unchanged',async()=>{const f=fixture(),pending=f.context.unload();await new Promise(r=>setImmediate(r));f.reject(Error('offline'));await pending;assert.equal(f.placed.length,1);assert.equal(f.inventory[20045],0);assert.equal(f.removed.length,0);assert.equal(f.alerts.length,1);});
test('late unload response cannot change another account',async()=>{const f=fixture(),pending=f.context.unload();await new Promise(r=>setImmediate(r));f.context.userRef.current={uid:'other'};f.resolve({buildingId:20045,inventory:{20045:1}});await pending;assert.equal(f.placed.length,1);assert.equal(f.inventory[20045],0);assert.equal(f.removed.length,0);});

test('unload drains a prior deferred placement debit before requesting server count',async()=>{
 const f=fixture();let applyDebit,serverCount=1;
 f.context.flushPendingUserResourceUpdatesRef.current=()=>{const write=new Promise(yes=>{applyDebit=()=>{serverCount--;yes()}});f.context.userResourceWritesInFlightRef.current.add(write)};
 const pending=f.context.unload();await new Promise(r=>setImmediate(r));assert.equal(f.requests,0,'unload must wait for earlier debit');
 applyDebit();await new Promise(r=>setImmediate(r));assert.equal(f.requests,1);assert.equal(serverCount,0);
 f.resolve({buildingId:20045,inventory:{20045:serverCount+1}});await pending;assert.equal(f.inventory[20045],1);
});
test('failed pending resource write aborts unloading without granting or deleting',async()=>{
 const f=fixture();f.context.flushPendingUserResourceUpdatesRef.current=()=>{f.context.userResourceWriteFailuresRef.current++};await f.context.unload();assert.equal(f.requests,0);assert.equal(f.placed.length,1);assert.equal(f.inventory[20045],0);
});
test('replacing stored decorations cannot farm construction achievement progress',()=>{
 const a=s.indexOf('        const isInventoryDecoration ='),b=s.indexOf('        const serverBuilding:',a);const js=ts.transpileModule(s.slice(a,b),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const [category,isFromInventory,expected]of[['Буквы',true,0],['Подарки',true,0],['Статуи',true,0],['Буквы',false,1],['Монстры',true,1]]){
 let local=0,writes=0;vm.runInNewContext(js,{isBuildingStorable,isFromInventory,building:{category},currentUser:{uid:'self'},setBuildingsBuiltCount:fn=>local=fn(local),updateDoc:()=>{writes++;return Promise.resolve()},doc(){},db:{},increment:n=>n});assert.equal(local,expected);assert.equal(writes,expected);
 }
});

test('a stored decoration blocks its tile until unload is confirmed, then the tile is free for placement', async () => {
 const f = fixture();
 const launch = s.indexOf('    const getPlacementPreviewState = useCallback(');
 const finish = s.indexOf('    const validatePlacementTarget', launch);
 const js = ts.transpileModule(s.slice(launch, finish) + '\nglobalThis.preview = getPlacementPreviewState;', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
 }).outputText;
 f.placed[0].buildingId = 20045;
 Object.assign(f.context, {
  isAuthReadyRef: { current: true },
  isZoneReadyForPlacement: () => true,
  getZoneId: () => '0_0',
  getSpatialBuildingAt: () => f.context.placedBuildingsRef.current[0],
  getSpatialResourceAt: () => undefined,
  canPlaceOnOwnedRoad: () => false,
 });
 vm.runInContext(js, f.context);
 const unloading = f.context.unload();
 await new Promise(resolve => setImmediate(resolve));
 assert.equal(f.context.preview(4, 4), 'occupied');
 f.resolve({ buildingId: 20045, removedBuildingId: 'placed-1', inventory: { 20045: 1 } });
 await unloading;
 assert.equal(f.context.preview(4, 4), 'free');
});

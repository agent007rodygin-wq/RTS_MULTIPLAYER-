import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
import {bridgeAxis, BRIDGE_NE_ID} from '../../src/game/buildings/bridges.js';
import {isGroundTileId}from '../../src/game/monsters/kotofeyLogic.js';
import {BONE_STEWARD_ID} from "../../src/game/monsters/monsterIds.js";
const source=fs.readFileSync(new URL('../../App.tsx',import.meta.url),'utf8');const a=source.indexOf('        // Sort ONLY the visible entities');const b=source.indexOf('\n        });',a)+'\n        });'.length;const code=ts.transpileModule(source.slice(a,b),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const entry=(id,bid,depth,x=0)=>({entity:{id,entityType:'building',buildingId:bid},depth,entityVX:x,entityVY:depth-x});
function sort(items, bridgeAt=()=>null){vm.runInNewContext(code,{visibleDrawableEntities:items,isGroundTileId,isRiverBuilding:id=>Number(id)===50004||Number(id)===500040,isRoadBuilding:id=>Number(id)===50001,isPavementBuilding:id=>Number(id)===50007||Number(id)===50008,bridgeAxis,BONE_STEWARD_ID,perfDiagnostics:{enabled:false},TYPE_DEPTH_ORDER:{building:1,resource:0,dropped_item:2},bridgeBankLayerCacheRef:{current:{generation:-1,byTile:new Map()}},spatialBuildingsGenerationRef:{current:1},WORLD_WIDTH_TILES:1000,WORLD_HEIGHT_TILES:1000,isWorldWrapped:false,getSpatialBridgeAt:bridgeAt,isOpenBridge:bridge=>Boolean(bridge)});return items;}
test('all ground coverings remain behind every monster even when neighboring ground has larger depth',()=>{
 for(let bid=70001;bid<=70010;bid++)for(const ground of [50001,50007,50008,50004]){
  const result=sort([entry('monster',bid,10),entry('front-ground',ground,11),entry('back-ground',ground,9)]);assert.deepEqual(result.map(x=>x.entity.id),['back-ground','front-ground','monster']);
 }
});
test('isometric depth order within ground and within volumetric buildings stays stable',()=>{
 const result=sort([entry('house-front',301,20),entry('monster',70008,15),entry('road-front',50001,30),entry('house-back',300,10),entry('road-back',50001,5)]);assert.deepEqual(result.map(x=>x.entity.id),['road-back','road-front','house-back','monster','house-front']);
});


test('river draws below its bridge and monsters draw above the deck', () => {
 const result = sort([entry('monster',70008,9), entry('river',50004,11), entry('bridge',BRIDGE_NE_ID,10)]);
 assert.deepEqual(result.map(x => x.entity.id), ['river', 'bridge', 'monster']);
});

test('bridge bank remains between the river and bridge as the camera changes depth', () => {
 const bridgeAt = () => ({buildingId:BRIDGE_NE_ID});
 const result = sort([
  entry('monster',70008,8), entry('bridge',BRIDGE_NE_ID,10),
  entry('bank-pavement',50007,12), entry('river',50004,13), entry('road',50001,14),
 ],bridgeAt);
 assert.deepEqual(result.map(x => x.entity.id),['river','road','bank-pavement','bridge','monster']);
});

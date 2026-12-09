import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const world=require('../../pb_hooks/fishing_boat_world.cjs');
function load(){
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(new URL('../../pb_hooks/fishing_boat_operations.cjs',import.meta.url),'utf8'),{
  module,exports:module.exports,Date,JSON,Number,Array,Object,Math,
  require:p=>require('../../pb_hooks/'+p.slice(2)),arrayOf:()=>[],DynamicModel:function(x){return x;},
 });return module.exports;
}
test('slim river projection matches legacy availability without hydrating Records',()=>{
 const cases=[{}, {hp:0}, {hp:4},{isConstructing:true},{isUpgrading:true},{isDestroying:true},{isDestroyed:true},{isDead:true}];
 const rows=cases.map((data,i)=>({x:i,y:2,dataJson:JSON.stringify(data),hpValue:null,maxHpValue:null,constructing:false,destroying:false}));
 rows.push({x:9,y:2,dataJson:'{"hp":5}',hpValue:0,maxHpValue:10,constructing:false,destroying:false});
 rows.push({x:10,y:2,dataJson:'{"hp":0}',hpValue:5,maxHpValue:10,constructing:false,destroying:false});
 let query;
 const tx={findCollectionByNameOrId:()=>({fields:{getByName:()=>true}}),db:()=>({newQuery:sql=>{query=sql;return {all:out=>out.push(...rows)}}})};
 const expected=rows.filter(r=>world.available({getString:()=>r.dataJson,get:k=>({hp:r.hpValue,maxHp:r.maxHpValue,isConstructing:r.constructing,isDestroying:r.destroying})[k]})).map(r=>({x:r.x,y:r.y}));
 assert.deepEqual(JSON.parse(JSON.stringify(load().riverTiles(tx))),expected);
 assert.match(query,/CAST\(data AS TEXT\)/);assert.match(query,/ORDER BY id/);
});

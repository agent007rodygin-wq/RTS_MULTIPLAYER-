import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {resolveLocalConstructionCompletion} from '../../src/game/buildings/resolveLocalConstructionCompletion.js';
const source=readFileSync(new URL('../../App.tsx',import.meta.url),'utf8');
const start=source.indexOf('currentBuildings.forEach(b => {',source.indexOf('// Process destructions and damage'));
const end=source.indexOf('\n\n                if (stateChanged)',start);
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function run(buildings, replacement){
 const nextBuildings=[];
 const context=vm.createContext({currentBuildings:buildings,nextBuildings,
 monsterUpdates:replacement||new Map(),cannonUpdates:new Map(),workEndTimeUpdates:new Map(),healMap:new Map(),damageMap:new Map(),
 perfCounters:{productionSpreadsPerTick:0},now:100,TREBUCHET_ID:123456,
 resolveLocalConstructionCompletion,stateChanged:false,structuralStateChanged:false,
 RUNTIME_AUDIT_ENABLED:false,isAuthReadyRef:{current:false},userRef:{current:null}});
 vm.runInContext(code,context);
 return {next:nextBuildings,changed:context.stateChanged};
}
test('unchanged healthy records are retained without copying their fields',()=>{
 let copies=0;
 const buildings=Array.from({length:8505},(_,i)=>({id:String(i),buildingId:1,hp:100,workState:'finished',get texture(){copies++;return 'sprite';}}));
 const result=run(buildings);
 assert.equal(result.next.length,8505);assert.equal(result.changed,false);
 assert.equal(copies,0,'idle tick must not spread thousands of unchanged records');
 assert.equal(result.next[0],buildings[0]);
});
test('movement updates still replace records',()=>{
 const b={id:'m',buildingId:1,hp:100,x:0,y:0};const moved={...b,x:1};
 const result=run([b],new Map([['m',moved]]));
 assert.equal(result.changed,true);assert.equal(result.next[0],moved);assert.equal(b.x,0);
});

test('overdue production still finishes and future production remains working',()=>{
 const due={id:'due',buildingId:1,hp:100,ownerId:'player',workState:'working',workEndTime:50};
 const future={id:'future',buildingId:1,hp:100,ownerId:'player',workState:'working',workEndTime:150};
 const result=run([due,future]);
 assert.equal(result.changed,true);
 assert.equal(result.next[0].workState,'finished');assert.equal(result.next[0].workEndTime,undefined);
 assert.equal(result.next[1].workState,'working');assert.equal(result.next[1].workEndTime,150);
});

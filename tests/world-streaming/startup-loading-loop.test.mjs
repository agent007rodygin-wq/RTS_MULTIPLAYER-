import { areStartupSnapshotsReady } from '../../src/game/realtime/startupReadiness.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const source=fs.readFileSync('App.tsx','utf8');const start=source.indexOf('    // The percentage is decorative');const end=source.indexOf('    const handleBuyBuildingPermit',start);
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function harness(zoneReady = true){let now=0,interval,ready=false,progress=0,error=null; const owners={myBuildings:"u",profile:"u",zoneBuildings:"u"};
 const status=new Map([["4_4",{buildingsLoaded:zoneReady,resourcesLoaded:zoneReady}]]);
 vm.runInNewContext(code,{areStartupSnapshotsReady,useRef:v=>({current:v}),Date:{now:()=>now},useEffect:fn=>fn(),setStartupError:value=>error=typeof value==='function'?value(error):value,startupRetryNonce:0,setStartupWaitText:()=>{},setLoadingReady:v=>ready=v,setLoadingProgress:fn=>progress=typeof fn==='function'?fn(progress):fn,
  user:{uid:'u'},isAuthReady:true,serverMyBuildingsRef:{current:new Map()},serverZoneBuildingsRef:{current:new Map()},startupSnapshotOwnersRef:{current:owners},currentBuildingZonesRef:{current:['4_4']},centerZoneRef:{current:'4_4'},zonePlacementStatusRef:{current:status},loadPhaseRef:{current:1},
  setInterval:fn=>{interval=fn;return 1;},clearInterval:()=>interval=null});
 return {get error(){return error},loadZone(){status.set('4_4',{buildingsLoaded:true,resourcesLoaded:true})},get ready(){return ready},get progress(){return progress},get running(){return !!interval},advance:ms=>{for(let i=0;i<ms/150;i++){now+=150;interval?.();}}};}
test('startup enters as soon as the real snapshots are ready',()=>{const h=harness();h.advance(4000);assert.equal(h.ready,true);assert.equal(h.progress,0);assert.equal(h.running,false);});
test('startup waits beyond the old six-second fallback until the visible zone loads',()=>{
 const h=harness(false);h.advance(16500);assert.equal(h.ready,false);assert.equal(h.progress,70);
 assert.match(h.error,/ещё загружаются/);
 h.loadZone();h.advance(1000);assert.equal(h.ready,true);assert.equal(h.progress,70);assert.equal(h.running,false);
});
test('ready world enters without waiting for the progress animation',()=>{
 const h=harness();
 h.advance(150);
 assert.equal(h.ready,true);
 assert.equal(h.progress,0);
 assert.equal(h.running,false);
});

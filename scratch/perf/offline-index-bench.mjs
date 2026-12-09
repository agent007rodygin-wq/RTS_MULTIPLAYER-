import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source = readFileSync(process.argv[2], 'utf8');
const start = source.indexOf('const processOfflineTimers = (');
const end = source.indexOf('// Image assets', start);
const js = ts.transpileModule(source.slice(start, end), {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function load() {
    const context = vm.createContext({
        Date, Map, Set, console,
        _offlineTimersSynced: new Set(), buildingData: [{id:1,stats:{isMonster:false}}],
        resolveLocalConstructionCompletion: () => ({completed:false}),
        getEffectiveDestructionExpiresAt: () => undefined,
        recordBuildingTimerTrace() {}, deleteField: () => undefined,
    });
    return vm.runInContext(js + '\nprocessOfflineTimers;', context);
}

const buildings=Array.from({length:6473},(_,i)=>({id:String(i),buildingId:1,x:i%1000,y:Math.floor(i/1000),hp:100}));const run=load();for(let i=0;i<4;i++){const t=performance.now();run(buildings);console.log((performance.now()-t).toFixed(2));}

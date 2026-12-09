import fs from'node:fs';import vm from'node:vm';import ts from'/home/uro/Рабочий стол/my projects/goldwasdx-svg-BASINGSEMMORPGREALTIME-main/node_modules/typescript/lib/typescript.js';
const root='/home/uro/Рабочий стол/my projects/goldwasdx-svg-BASINGSEMMORPGREALTIME-main';
for(const [name,file]of[['before','/tmp/App-before-pan-chat-perf.tsx'],['after',root+'/App.tsx']]){
 let copies=0,definitionReads=0;const defs=Array.from({length:1200},(_,i)=>({get id(){definitionReads++;return i+1},stats:{isMonster:false}}));const lookup=new Map(defs.map(x=>[Number(x.id),x]));definitionReads=0;
 const rows=Array.from({length:6473},(_,i)=>({id:String(i),buildingId:1200,x:i%1000,y:Math.floor(i/1000),hp:100,get coldPayload(){copies++;return 'cold'}}));
 const src=fs.readFileSync(file,'utf8');const a=src.indexOf('const processOfflineTimers = (');const b=src.indexOf('// Image assets',a);const code=ts.transpileModule(src.slice(a,b),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const fn=vm.runInNewContext(code+';processOfflineTimers;',{Date,Map,Set,console,buildingData:defs,getBuildingById:id=>lookup.get(Number(id)),_offlineTimersSynced:new Set(),resolveLocalConstructionCompletion:()=>({completed:false}),getEffectiveDestructionExpiresAt:()=>undefined,recordBuildingTimerTrace(){},getCardinalNeighborTiles:()=>[],isHealerMonster:()=>false,isTrollMonster:()=>false});
 const start=performance.now();const result=fn(rows);console.log(JSON.stringify({name,records:rows.length,definitionReads,recordCopyReads:copies,ms:Math.round(performance.now()-start),updates:result.updates.length}));
}

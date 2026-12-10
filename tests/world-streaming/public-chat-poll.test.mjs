import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const source=fs.readFileSync('App.tsx','utf8');const start=source.lastIndexOf('    useEffect(',source.indexOf('const seenPropertyNotices'));const end=source.indexOf('    useEffect(',source.indexOf('unsubscribeLoot();',start));
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const snapshot=rows=>({forEach:fn=>rows.forEach(m=>fn({data:()=>m,id:m.id}))});
test('chat history does not compete with startup map downloads',()=>{
 vm.runInNewContext(code,{isLoadingScreen:true,isAuthReady:true,user:{uid:'self'},useEffect:fn=>fn(),collection(){assert.fail('chat queried before map entry');}});
});
test('public polls skip when SSE is fresh and cannot overwrite a newer realtime snapshot after cleanup',async()=>{
 let poll,realtime,cleanup,history=[],confirmed=0,clock=100000;const requests=[],confirmations=new Map([['self:new',()=>confirmed++]]);
 vm.runInNewContext(code,{Date:{now:()=>clock},noticeText:(text,...values)=>text.replace(/\{(\d+)\}/g,(_,index)=>String(values[Number(index)])),isLoadingScreen:false,isAuthReady:true,user:{uid:'self'},loadPhase:4,setPublicHistoryReadyOwner:owner=>assert.equal(owner,'self'),startupSnapshotOwnersRef:{current:{}},useEffect:fn=>cleanup=fn(),collection(){},query(){},where(){},orderBy(){},limit(){},db:{},
  publicSendConfirmationsRef:{current:confirmations},setChatHistory:fn=>history=fn(history),isExpiredChatMessage:()=>false,isSameChatMessage:(a,b)=>a.id===b.id,getChatDisplayTab:()=>"general",localStorage:{setItem(){}},perfCounters:{flushes:{chat:0}},onSnapshot:(_,cb)=>{if(!realtime)realtime=cb;else cb(snapshot([]));return()=>{};},
  getDocs:(_,options)=>new Promise((resolve,reject)=>{assert.equal(options.throwOnError,true);requests.push({resolve,reject});}),setInterval:fn=>poll=fn,clearInterval(){},document:{hidden:false}});
 poll();assert.equal(requests.length,0,'skips poll while initial SSE snapshots are fresh');
 clock+=30000;
 poll();poll();assert.equal(requests.length,3);realtime(snapshot([{id:'new',text:'confirmed',timestamp:10,senderId:'other'}]));assert.equal(confirmed,0);realtime(snapshot([{id:'native',gameId:'new',text:'confirmed',timestamp:10,senderId:'self'}]));assert.equal(confirmed,1);requests.slice(0,3).forEach(request=>request.resolve(snapshot([])));await new Promise(r=>setImmediate(r));assert.equal(history.length,1);
 poll();assert.equal(requests.length,3,'should skip poll while SSE delivered <25s ago');
 clock+=30000;
 poll();assert.equal(requests.length,6);requests.slice(3,6).forEach(request=>request.reject(new Error("network timeout")));await new Promise(r=>setImmediate(r));assert.equal(history.length,1);
 clock+=30000;
 poll();assert.equal(requests.length,9);cleanup();requests.slice(6,9).forEach(request=>request.resolve(snapshot([])));await new Promise(r=>setImmediate(r));assert.equal(history.length,1);
});

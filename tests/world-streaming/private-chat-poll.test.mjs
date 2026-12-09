import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {mergePrivateMessageSnapshot} from '../../src/game/chat/privateMessageSync.js';
const source=fs.readFileSync(new URL('../../App.tsx',import.meta.url),'utf8');
const start=source.indexOf('    useEffect(',source.indexOf('// Private messages listener'));
const end=source.indexOf('    }, [isAuthReady, user?.uid, isLoadingScreen]);',start)+'    }, [isAuthReady, user?.uid, isLoadingScreen]);'.length;
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const message={id:'pending',senderId:'self',receiverId:'other',text:'test',timestamp:100};
const snapshot=rows=>({forEach:fn=>rows.forEach(row=>fn({data:()=>row,id:row.id}))});
function harness(hiddenIds=[],isLoadingScreen=false){
 let poll,realtime,cleanup,visibilityListener;
 const document={
  hidden:false,
  addEventListener:(event,listener)=>{assert.equal(event,'visibilitychange');visibilityListener=listener;},
  removeEventListener:(event,listener)=>{assert.equal(event,'visibilitychange');assert.equal(listener,visibilityListener);visibilityListener=undefined;},
 };
 let messages=[message];const requests=[],previews=[],ready=[],sounds=[],confirmations=new Map();
 vm.runInNewContext(code,{
  isAuthReady:true,isLoadingScreen,user:{uid:'self'},deletedPrivateMessagesRef:{current:new Set(hiddenIds)},privateMessagesOwnerRef:{current:'self'},privateSendAttemptsRef:{current:new Map()},privateSendConfirmationsRef:{current:confirmations},pendingPrivateMessagesRef:{current:new Map([['pending',message]])},
  useEffect:fn=>cleanup=fn(),query:(_, ...constraints)=>({preview:constraints.includes(50)}),collection(){},where(){},orderBy(){},limit:n=>n,db:{},
  setPrivateHistoryReadyOwner:id=>ready.push(id),privateSoundRef:{current:{observe:(...args)=>sounds.push(args)}},
  setPrivateMessages:fn=>messages=fn(messages),mergePrivateMessageSnapshot,perfCounters:{flushes:{privateMessages:0}},
  onSnapshot:(_,cb)=>{realtime=cb;return ()=>{};},
  getDocs:(query,options)=>new Promise((resolve,reject)=>(query.preview?previews:requests).push(Object.assign(resolve,{fail:error=>options?.throwOnError?reject(error):resolve(snapshot([]))}))),setInterval:fn=>{poll=fn;return 1},clearInterval(){},document,
 });
 return {get subscribed(){return typeof realtime==='function'},ready,sounds,confirmations,visibility:hidden=>{document.hidden=hidden;visibilityListener?.();},poll:()=>poll(),realtime:(rows,meta={})=>realtime(Object.assign(snapshot(rows),meta)),requests,previews,get messages(){return messages;},cleanup:()=>cleanup()};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('slow private-message polls never overlap and cannot complete out of order',async()=>{
 const h=harness();h.poll();h.poll();
 assert.equal(h.requests.length,1,'must wait for current poll before starting another');
 h.requests[0](snapshot([message]));await flush();assert.equal(h.messages.length,1);
 h.poll();assert.equal(h.requests.length,2);h.requests[1](snapshot([message]));await flush();assert.equal(h.messages.length,1);
 h.cleanup();
});
test('realtime confirmation fences an older poll response and cleanup fences late work',async()=>{
 const h=harness();h.poll();h.realtime([message]);h.requests[0](snapshot([]));await flush();
 assert.equal(h.messages.length,1);
 h.poll();h.cleanup();h.requests[1](snapshot([]));await flush();assert.equal(h.messages.length,1);
});

test('server-hidden and just-deleted messages cannot reappear in stale snapshots',()=>{
 const h=harness(['deleted']);
 h.realtime([{...message,id:'deleted'},{...message,id:'hidden',hiddenFor:['self']},{...message,id:'visible',hiddenFor:['other']}]);
 assert.deepEqual(h.messages.map(message=>message.id),['pending','visible']);h.cleanup();
});

test('history readiness changes only after an authoritative snapshot and only once per listener',()=>{
 const h=harness();assert.equal(h.ready.length,0);h.realtime([]);assert.deepEqual(h.ready,['self']);h.realtime([message]);assert.equal(h.ready.length,1);assert.equal(h.sounds.length,2);h.cleanup();h.realtime([message]);assert.equal(h.sounds.length,2);
});

test('fallback full reads can notify genuinely new mail; only initial history is explicitly silent',()=>{
 const h=harness();h.realtime([],{__auditEventAction:'initial-fetch'});assert.equal(h.sounds[0][2].initial,true);h.realtime([message],{__auditFullRefetch:true});assert.equal(h.sounds[1][2].initial,false);h.cleanup();
});

test('startup defers private history and poll traffic without clearing existing messages',()=>{const h=harness([],true);assert.equal(h.subscribed,false);assert.equal(h.requests.length,0);assert.equal(h.messages.length,1);assert.equal(h.ready.length,0);});

test('a transport failure during a private history poll keeps previously loaded messages', async () => {
 const h=harness();
 h.realtime([message]);
 h.poll();
 h.requests[0].fail(new Error('PocketBase restarting'));
 await flush();
 assert.equal(h.messages[0]?.id,'pending');
 h.poll();
 h.requests[1](snapshot([]));
 await flush();
 assert.equal(h.messages.length,0,'a genuine empty snapshot still removes the message');
 h.cleanup();
});

test('recent mail appears before the full history, which then adds older letters', async () => {
 const h=harness();
 const recent={...message,id:'recent',senderId:'other',receiverId:'self',timestamp:90};
 const older={...recent,id:'older',timestamp:50};
 h.previews[0](snapshot([recent]));
 await flush();
 assert.deepEqual(h.ready,['self']);
 assert.deepEqual(h.messages.map(row=>row.id),['recent','pending']);
 assert.equal(h.sounds[0][2].initial,true);
 h.realtime([older,recent],{__auditEventAction:'initial-fetch'});
 assert.deepEqual(h.messages.map(row=>row.id),['older','recent','pending']);
 h.cleanup();
});

test('hidden tab checks recent mail and a return queues one full refresh',async()=>{
 const h=harness();
 const old={...message,id:'old',timestamp:1};
 const incoming={...message,id:'incoming',senderId:'other',receiverId:'self'};
 h.realtime([old]);
 h.visibility(true);
 h.poll();
 h.poll();
 assert.equal(h.requests.length,0);
 assert.equal(h.previews.length,2);
 h.visibility(false);
 h.visibility(false);
 assert.equal(h.requests.length,0);
 h.previews[1](snapshot([incoming]));
 await flush();
 assert.ok(h.messages.some(row=>row.id==='old'));
 assert.ok(h.messages.some(row=>row.id==='incoming'));
 assert.equal(h.requests.length,1);
 h.requests[0](snapshot([incoming]));
 await flush();
 assert.ok(!h.messages.some(row=>row.id==='old'));
 h.cleanup();
 h.visibility(false);
 assert.equal(h.requests.length,1);
});

test('only the current sender’s matching server record confirms a pending send', () => {
 const h=harness();
 let confirmations=0;
 h.confirmations.set('pending',()=>confirmations++);
 h.realtime([{...message,senderId:'other',receiverId:'self'}]);
 assert.equal(confirmations,0);
 h.realtime([{...message,id:'native',gameId:'pending'}]);
 assert.equal(confirmations,1);
 h.cleanup();
});

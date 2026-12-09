import { webcrypto } from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
import {confirmChatWrite,mayHaveStoredChatMessage,persistPublicChatMessage} from '../../src/game/chat/publicChatSend.js';
const source=fs.readFileSync('App.tsx','utf8');const start=source.indexOf('    const persistPublicDocument =');const end=source.indexOf('    const handleRoyalProtectBuilding',start);
const code=ts.transpileModule(source.slice(start,end)+'\nglobalThis.send=handleSendMessage;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const settle=()=>new Promise(r=>setImmediate(r));
function harness(status,sessionValid=false,initialDraft='проверка чата'){let draft=initialDraft,history=[],loading=false,cleared=false,alerts=0,persisted;
 const context={crypto:webcrypto,noticeText:(text,...values)=>text.replace(/\{(\d+)\}/g,(_,index)=>String(values[Number(index)])),user:{uid:'self'},userRef:{current:{uid:'self'}},chatDraftStore:{getSnapshot:()=>draft},isBanned:()=>false,activeChatTab:'general',playerActiveCurse:null,playerName:'⟦♜⌂ Одинокий Волк ⌂♜⟧',playerClanId:null,selectedTitle:null,allUsersRef:{current:{other:{uid:'other',name:'Aelita Sun'}}},
  publicSendAttemptsRef:{current:new Map()},publicSendConfirmationsRef:{current:new Map()},appendOptimisticChatMessage:m=>history.push({...m,localOnly:true}),doc:()=>({}),db:{},setDoc:async(_,m)=>{if(status==='hang')return new Promise(()=>{});if(status)throw {status};persisted=m;},confirmChatWrite,mayHaveStoredChatMessage,persistPublicChatMessage,
  OperationType:{CREATE:'create'},setChatHistory:fn=>history=fn(history),setChatInput:v=>draft=v,handleFirestoreError(){},pb:{authStore:{model:sessionValid?{id:'self'}:null}},validateCurrentSession:async()=>{cleared=!sessionValid;},setAuthError(){},setIsLoadingScreen:v=>loading=v,alert:()=>alerts++};
 vm.runInNewContext(code,context);return {send:()=>context.send(),confirm:()=>context.publicSendConfirmationsRef.current.get('self:'+history[0]?.id)?.(),get awaiting(){return context.publicSendConfirmationsRef.current.size},get draft(){return draft},get history(){return history},get persisted(){return persisted},get loading(){return loading},get cleared(){return cleared},get alerts(){return alerts}};}
test('actual normal sender restores failed draft and opens login on invalid session',async()=>{const h=harness(400);h.send();assert.equal(h.history.length,1);assert.equal(h.draft,'');await settle();assert.equal(h.history.length,0);assert.equal(h.draft,'проверка чата');assert.equal(h.cleared,true);assert.equal(h.loading,true);assert.equal(h.alerts,1);});
test('actual normal sender preserves successful write without logout',async()=>{const h=harness();h.send();await settle();assert.equal(h.persisted.text,'проверка чата');assert.match(h.persisted.id,/^[a-z0-9]{15}$/);assert.equal(h.history.length,1);assert.equal(h.draft,'');assert.equal(h.cleared,false);assert.equal(h.alerts,0);});

test('a rejected message with a valid session never forces logout',async()=>{const h=harness(400,true);h.send();await settle();assert.equal(h.history.length,0);assert.equal(h.draft,'проверка чата');assert.equal(h.cleared,false);assert.equal(h.loading,false);});

test('English and Russian addressed messages preserve the recipient and original text',async()=>{
 for(const prefix of ['to','для']){
  const text=`${prefix} [Aelita Sun]: Привет!`;
  const h=harness(undefined,false,text);
  h.send();await settle();
  assert.equal(h.persisted.targetUserId,'other');
  assert.equal(h.persisted.targetUserName,'Aelita Sun');
  assert.equal(h.persisted.text,text);
 }
});

test('public history confirmation completes a hung send without restoring the draft',async()=>{
 const h=harness('hang');
 const sending=h.send();
 await settle();
 assert.equal(h.awaiting,1);
 h.confirm();
 assert.equal(await sending,true);
 assert.equal(h.awaiting,0);
 assert.equal(h.draft,'');
 assert.equal(h.alerts,0);
});

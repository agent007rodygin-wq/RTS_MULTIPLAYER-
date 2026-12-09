import { webcrypto } from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const source=fs.readFileSync('App.tsx','utf8');const a=source.indexOf('    const handleSendPrivateMessage = async');const b=source.indexOf('    // The memoized modal gets a stable callback',a);
const code=ts.transpileModule(source.slice(a,b)+'\nglobalThis.send=handleSendPrivateMessage;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
test('window destination wins over the other currently active conversation',async()=>{
 let saved,history=[];
 const confirmChatWrite=async persist=>persist();
 const context={crypto:webcrypto,confirmChatWrite,user:{uid:'self'},activePrivateChat:'b',isBanned:()=>false,privateChatMode:'mail',isAnonymousMessage:false,isQueenRef:{current:false},playerGold:1000,playerEnergy:100,
  allUsers:{a:{name:'A'},b:{name:'B'}},playerName:'Self',playerAvatar:null,userRef:{current:{uid:'self'}},privateSendAttemptsRef:{current:new Map()},privateSendConfirmationsRef:{current:new Map()},pendingPrivateMessagesRef:{current:new Map()},
  setPrivateMessages:fn=>history=fn(history),setDoc:async(_,data)=>saved=data,doc(){},db:{}};
 vm.runInNewContext(code,context);const ok=await context.send('For A',undefined,undefined,{targetId:'a',chatId:'a_self',mode:'mail',anonymous:false});
 assert.equal(ok,true);assert.equal(saved.receiverId,'a');assert.equal(saved.recipientId,'a');assert.equal(saved.chatId,'a_self');assert.equal(history.length,1);
});

test('after an ambiguous send the same private draft reuses its saved record ID',async()=>{
 const {confirmChatWrite,mayHaveStoredChatMessage}=await import('../../src/game/chat/publicChatSend.js');
 const writes=[], stored=new Set();
 let failedBeforeRead=true,history=[];
 const context={
  crypto:webcrypto,confirmChatWrite,mayHaveStoredChatMessage,
  user:{uid:'self'},activePrivateChat:'b',isBanned:()=>false,privateChatMode:'mail',isAnonymousMessage:false,
  isQueenRef:{current:false},playerGold:1000,playerEnergy:100,allUsers:{a:{name:'A'}},playerName:'Self',
  userRef:{current:{uid:'self'}},pendingPrivateMessagesRef:{current:new Map()},privateSendAttemptsRef:{current:new Map()},privateSendConfirmationsRef:{current:new Map()},
  setPrivateMessages:fn=>history=fn(history),doc:(_,__,id)=>id,db:{},
  setDoc:async(id)=>{
   writes.push(id);
   if(stored.has(id)) throw {status:400,response:{data:{id:{code:'validation_not_unique'}}}};
   stored.add(id);
   throw {status:408};
  },
  getDoc:async id=>{
   if(failedBeforeRead){failedBeforeRead=false;throw Error('offline');}
   return {exists:()=>stored.has(id),data:()=>({senderId:'self'})};
  },
  handleFirestoreError(){},OperationType:{CREATE:'create'},noticeText:text=>text,alert(){},
 };
 vm.runInNewContext(code,context);
 const send=()=>context.send('same draft',undefined,undefined,{targetId:'a',chatId:'a_self',mode:'mail',anonymous:false});
 assert.equal(await send(),false);
 assert.equal(await send(),true);
 assert.equal(writes.length,2);
 assert.equal(writes[0],writes[1]);
 assert.equal(stored.size,1);
 assert.equal(history.length,1);
});

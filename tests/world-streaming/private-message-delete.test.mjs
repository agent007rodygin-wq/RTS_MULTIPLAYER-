import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function setup(){
 const source=fs.readFileSync(new URL('../../pb_hooks/private_chat_utils.js',import.meta.url),'utf8');
 const module={exports:{}};vm.runInNewContext(source,{module,JSON,Error,decodeURIComponent});
 let deleted=false;const values={gameId:'message',senderId:'me',recipientId:'other',data:{receiverId:'other',text:'hello',reactions:{heart:['me']}}};
 const record={id:'pbmessage',get:k=>values[k],set:(k,v)=>values[k]=v};
 const app={runInTransaction:fn=>fn(app),findFirstRecordByFilter:()=>record,findRecordById:()=>record,save:()=>{},delete:()=>deleted=true};
 return {api:module.exports,values,app,deleted:()=>deleted};
}
test('sender and recipient can independently hide a message, preserving JSON',()=>{
 const {api,values,app}=setup();api.mutateMessage(app,'me','message','self');api.mutateMessage(app,'other','message','self');api.mutateMessage(app,'me','message','self');
 assert.deepEqual(JSON.parse(JSON.stringify(values.data.hiddenFor)),['me','other']);assert.equal(values.data.text,'hello');assert.deepEqual(values.data.reactions,{heart:['me']});
});
test('only sender can delete for both, strangers cannot even hide',()=>{
 const {api,app,deleted}=setup();assert.throws(()=>api.mutateMessage(app,'other','message','both'),/FORBIDDEN/);assert.throws(()=>api.mutateMessage(app,'stranger','message','self'),/FORBIDDEN/);assert.throws(()=>api.mutateMessage(app,'','message','both'),/UNAUTHORIZED/);
 assert.equal(deleted(),false);api.mutateMessage(app,'me','message','both');assert.equal(deleted(),true);
});
test('reject invalid modes without modifying message',()=>{
 const {api,app,values}=setup();assert.throws(()=>api.mutateMessage(app,'me','message','unknown'),/BAD_REQUEST/);assert.equal(values.data.hiddenFor,undefined);
});

test('PocketBase byte-array JSON retains Unicode text',()=>{
 const {api}=setup();const data={text:'Привет 👋',reactions:{heart:['me']}};
 assert.deepEqual(api.parseData({get:()=>[...Buffer.from(JSON.stringify(data))]}),data);
});

test('only the author can edit text and the edit preserves message metadata', () => {
 const {api, values, app} = setup();
 assert.throws(() => api.editMessage(app, 'other', 'message', 'edited'), /FORBIDDEN/);
 assert.throws(() => api.editMessage(app, 'me', 'message', '   '), /BAD_REQUEST/);
 api.mutateMessage(app, 'other', 'message', 'self');
 api.editMessage(app, 'me', 'message', '  edited  ');
 assert.equal(values.text, 'edited');
 assert.equal(values.data.text, 'edited');
 assert.deepEqual(values.data.reactions, {heart: ['me']});
 assert.deepEqual(Array.from(values.data.hiddenFor), ['other']);
});

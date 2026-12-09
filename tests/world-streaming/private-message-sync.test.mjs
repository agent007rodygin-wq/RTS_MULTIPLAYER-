import {test} from 'node:test';
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {transpileModule,ScriptTarget} from "typescript";
import assert from 'node:assert/strict';
import {mergePrivateMessageSnapshot} from '../../src/game/chat/privateMessageSync.js';
const msg=(id,text='hello')=>({id,senderId:'me',receiverId:'other',chatId:'me_other',text,timestamp:100,read:false});
test('stale snapshot cannot erase a pending outgoing message',()=>{
 const local=msg('local');const pending=new Map([['local',local]]);
 const result=mergePrivateMessageSnapshot([local],[],pending);
 assert.deepEqual(result,[local]);assert.equal(pending.size,1);
});
test('server acknowledgement replaces optimistic data once despite changed timestamp',()=>{
 const local=msg('local'),confirmed={...local,timestamp:200,read:true};const pending=new Map([['local',local]]);
 const result=mergePrivateMessageSnapshot([local],[confirmed],pending);
 assert.deepEqual(result,[confirmed]);assert.equal(pending.size,0);
});
test('unchanged polls retain the previous array and nested reaction identity',()=>{
 const previous=[{...msg('a'),reactions:{heart:['u']}}];
 const next=mergePrivateMessageSnapshot(previous,JSON.parse(JSON.stringify(previous)),new Map());
 assert.equal(next,previous);
});
test('equal text from separate sends remains two messages; server deletion still applies',()=>{
 const old=msg('old'),one=msg('1'),two=msg('2');const pending=new Map([['2',two]]);
 const next=mergePrivateMessageSnapshot([old,one,two],[one],pending);
 assert.deepEqual(next.map(m=>m.id),['1','2']);
});

test('a late unread snapshot cannot undo an acknowledged read receipt',()=>{const read={id:'read',senderId:'other',receiverId:'self',read:true,text:'one',timestamp:1};const merged=mergePrivateMessageSnapshot([read],[{...read,read:false}],new Map());assert.equal(merged[0],read);assert.equal(merged[0].read,true);assert.equal(mergePrivateMessageSnapshot([read],[],new Map()).length,0,'receipt must not resurrect deleted messages');});

test('a recent window preserves older history while applying an explicit hide', () => {
 const older = msg('older');
 const hidden = msg('hidden');
 const incoming = {...msg('new'),timestamp:200};
 const current = mergePrivateMessageSnapshot([older,hidden],[incoming],new Map(),{partial:true,hidden:['hidden']});
 assert.deepEqual(current,[older,incoming]);
});

test('private history orders existing messages by server receipt despite a fast client clock', () => {
 const pbSource = readFileSync(new URL('../../src/pocketbase.ts',import.meta.url),'utf8');
 const known = pbSource.slice(pbSource.indexOf('const KNOWN_FIELDS_BY_COLLECTION'),pbSource.indexOf('// Fields that should be stored'));
 const unwrap = pbSource.slice(pbSource.indexOf('function unwrapData('),pbSource.indexOf('// Pre-declare updateDocMetadataCache'));
 const normalize = runInNewContext(transpileModule(known+'\n'+unwrap+'\nunwrapData;', {
  compilerOptions:{target:ScriptTarget.ES2022},
 }).outputText);
 const received = '2026-11-30 12:19:22.833Z';
 const replyTime = '2026-11-30 15:14:53.115Z';
 const inbound = normalize({collectionName:'private_messages',id:'inbound',created:received,timestamp:Date.parse(received)+4*3600000,data:{timestamp:Date.parse(received)+4*3600000}});
 const reply = normalize({collectionName:'private_messages',id:'reply',created:replyTime,timestamp:Date.parse(replyTime)});
 const result = mergePrivateMessageSnapshot([], [reply,inbound],new Map());
 assert.deepEqual(result.map(m=>m.id), ['inbound','reply']);
 assert.equal(inbound.timestamp,Date.parse(received));
 assert.equal(normalize({collectionName:'private_messages',id:'legacy',timestamp:100}).timestamp,100);
});

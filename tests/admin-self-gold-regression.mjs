import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const values={gold:100,data:{gold:100,name:'ЗоЛоТаЯ'}};
const record={id:'uxiuqgl79m6cn0w',get:k=>k==='data'?Array.from(Buffer.from(JSON.stringify(values.data))):values[k],getString:k=>JSON.stringify(values[k]),set:(k,v)=>{values[k]=k==='data'?JSON.parse(v):v;}};
const tx={findRecordById:(collection,id)=>{assert.equal(collection,'users');assert.equal(id,record.id);return record;},save:()=>{}};
const c={module:{exports:{}},console:{log:()=>{}},__hooks:'',require:()=>({withContext:(db,info,fn)=>{assert.equal(db,tx);assert.equal(info.actor,record.id);fn();}}),$app:{runInTransaction:fn=>fn(tx)}};
vm.createContext(c);vm.runInContext(fs.readFileSync('pb_hooks/admin_server_utils.js','utf8'),c);
c.adminFindRecord=()=>record;c.adminAudit=()=>{};
const actor={id:record.id};
c.adminUpdatePlayer(actor,{targetId:actor.id,field:'gold',operation:'add',amount:500});
assert.equal(values.gold,600);assert.equal(values.data.gold,600);assert.equal(values.data.name,'ЗоЛоТаЯ');
assert.throws(()=>c.adminUpdatePlayer(actor,{targetId:actor.id,field:'energy',operation:'add',amount:1}),/SELF_ADMIN_CHANGE_BLOCKED/);
assert.throws(()=>c.adminUpdatePlayer(actor,{targetId:actor.id,field:'gold',operation:'add',amount:-1}),/INVALID_AMOUNT/);
console.log('Self gold: balance columns, JSON data, permissions and amount checks passed');

values.gold=0;values.data.gold=999;
c.adminUpdatePlayer(actor,{targetId:actor.id,field:'gold',operation:'add',amount:1});
assert.equal(values.gold,1);

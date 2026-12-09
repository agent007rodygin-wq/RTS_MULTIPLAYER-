import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({module:{exports:{}}});
vm.runInContext(readFileSync(new URL('../../pb_hooks/chat_timestamp_utils.js',import.meta.url),'utf8'),context);
const normalize=context.module.exports.normalizeChatTimestamp;
function record(fields){return {fields,get(k){return this.fields[k]},set(k,v){this.fields[k]=v}};}
test('server receipt replaces future client time in both columns and JSON',()=>{
 const r=record({timestamp:1900,data:{timestamp:1900,text:'hello'}}); normalize(r,1520,true);
 assert.equal(r.get('timestamp'),1520);assert.equal(r.get('data').timestamp,1520);assert.equal(r.get('data').text,'hello');
});
test('updates cannot restore a future timestamp, valid older time is preserved',()=>{
 const r=record({timestamp:1900,data:JSON.stringify({timestamp:1900})});normalize(r,1520,false);assert.equal(r.get('timestamp'),1520);assert.equal(r.get('data').timestamp,1520);
 const old=record({timestamp:1400,data:{timestamp:1400}});normalize(old,1520,false);assert.equal(old.get('timestamp'),1400);
});

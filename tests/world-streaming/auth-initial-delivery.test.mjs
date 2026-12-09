import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {validateStoredSession} from '../../src/game/realtime/sessionValidation.js';
const source=fs.readFileSync('src/pocketbase.ts','utf8');
const fn=source.slice(source.indexOf('export function onAuthStateChanged('),source.indexOf('/** Force clear all auth data'));
function harness(){
 const listeners=new Set();let resolve,reject;
 const promise=new Promise((r,j)=>{resolve=r;reject=j;});
 const store={token:'old',model:{id:'u'},isValid:true,onChange:cb=>{listeners.add(cb);return()=>listeners.delete(cb);},save(token,model){this.token=token;this.model=model;for(const cb of listeners)cb();},clear(){this.token='';this.model=null;for(const cb of listeners)cb();}};
 const ctx={exports:{},pb:{authStore:store,send:()=>promise},toPBUser:u=>u,clearUserCache:()=>{},validateStoredSession};
 vm.runInNewContext(ts.transpileModule(fn,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 const delivered=[];const unsubscribe=ctx.exports.onAuthStateChanged(null,u=>delivered.push(u));
 return {store,resolve,reject,delivered,unsubscribe};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('revoked initial session never delivers stale user',async()=>{
 const h=harness();assert.equal(h.delivered.length,0);h.reject({status:401});await settle();assert.deepEqual(h.delivered,[null]);
});
test('valid initial session delivers refreshed user once',async()=>{
 const h=harness();h.resolve({token:'new',record:{id:'u'}});await settle();assert.equal(h.delivered.length,1);assert.equal(h.delivered[0].id,'u');
});
test('unsubscribed listener receives no late result',async()=>{
 const h=harness();h.unsubscribe();h.resolve({token:'new',record:{id:'u'}});await settle();assert.equal(h.delivered.length,0);
});
test('fresh login wins over rejected validation of previous token',async()=>{
 const h=harness();h.store.save('different',{id:'other'});h.reject({status:401});await settle();assert.equal(h.delivered.length,1);assert.equal(h.delivered[0].id,'other');
});

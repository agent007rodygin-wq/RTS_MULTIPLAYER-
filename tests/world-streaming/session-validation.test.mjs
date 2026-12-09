import test from 'node:test';
import assert from 'node:assert/strict';
import {validateStoredSession} from '../../src/game/realtime/sessionValidation.js';
function store(){return {token:'old',isValid:true,model:{id:'u'},clear(){this.token='';this.model=null;},save(token,record){this.token=token;this.model=record;}};}
test('valid session refreshes and revoked session clears stale login',async()=>{
 const s=store();await validateStoredSession(s,async()=>({token:'new',record:{id:'u'}}));assert.equal(s.token,'new');
 for(const status of [400,401,403]){const s=store();await validateStoredSession(s,async()=>{throw {status};});assert.equal(s.token,'');}
});
test('network/server failures preserve current session',async()=>{
 for(const status of [0,429,500,503]){const s=store();await validateStoredSession(s,async()=>{throw {status};});assert.equal(s.token,'old');}
});
test('late refresh or rejection cannot overwrite new login/signout',async()=>{
 for(const reject of [false,true]){const s=store();await validateStoredSession(s,async()=>{s.save('different',{id:'other'});if(reject)throw {status:401};return {token:'stale',record:{id:'u'}};});assert.equal(s.token,'different');}
 const s=store();await validateStoredSession(s,async()=>{s.clear();return {token:'stale',record:{id:'u'}};});assert.equal(s.token,'');
});
test('expired/missing token never refreshes',async()=>{
 const s=store();s.isValid=false;let called=false;await validateStoredSession(s,async()=>{called=true;});assert.equal(s.token,'');assert.equal(called,false);
});
test('timeout aborts validation without logging player out',async()=>{
 const s=store();let signal;
 await validateStoredSession(s,async(_token,s)=>{signal=s;return new Promise(()=>{});},5);
 assert.equal(s.token,'old');assert.equal(signal.aborted,true);
});
test('empty token does not make a refresh request',async()=>{
 const s=store();s.token='';let called=false;
 await validateStoredSession(s,async()=>{called=true;});assert.equal(called,false);
});

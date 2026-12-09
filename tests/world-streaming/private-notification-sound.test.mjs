import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPrivateNotificationSound} from '../../src/game/chat/privateNotificationSound.js';
function fixture() {
 let time=100000, volume=0.5, notes=0, contexts=0, closed=0;
 class AudioContext {
  state='suspended'; currentTime=0; destination={};
  constructor(){contexts++;}
  resume(){this.state='running';return Promise.resolve();}
  close(){closed++;return Promise.resolve();}
  createOscillator(){return {frequency:{value:0},connect(){},disconnect(){},start(){notes++;},stop(){}};}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
 }
 const sound=createPrivateNotificationSound({getVolume:()=>volume,environment:{AudioContext},now:()=>time});
 const msg=(id,extra={})=>({id,senderId:'other',receiverId:'me',timestamp:time,read:false,messageType:'private',...extra});
 return {sound,msg,notes:()=>notes,contexts:()=>contexts,closed:()=>closed,tick(n=2000){time+=n;},volume(v){volume=v;}};
}
test('history, own messages, wrong recipients and duplicates stay silent',()=>{
 const f=fixture();f.sound.unlock(); const history=f.msg('history',{read:true});f.sound.observe('me',[history]);assert.equal(f.notes(),0);
 f.tick();const incoming=f.msg('new'); f.sound.observe('me',[history,incoming]);assert.equal(f.notes(),3);
 f.tick();f.sound.observe('me',[history,incoming,f.msg('own',{senderId:'me'}),f.msg('wrong',{receiverId:'third'})]);assert.equal(f.notes(),3);
});
test('gesture unlock, volume and burst suppression do not queue delayed sounds',()=>{
 const f=fixture(); f.sound.observe('me',[]);f.sound.observe('me',[f.msg('locked')]);assert.equal(f.contexts(),0);assert.equal(f.notes(),0);
 f.sound.unlock();f.tick();f.volume(0);const muted=f.msg('muted');f.sound.observe('me',[muted]);assert.equal(f.notes(),0);
 f.tick();f.volume(0.5);f.sound.observe('me',[muted,f.msg('audible')]);assert.equal(f.notes(),3);
 f.tick(100);f.sound.observe('me',[f.msg('burst')]);assert.equal(f.notes(),3);
 f.tick();f.sound.observe('me',[f.msg('later')]);assert.equal(f.notes(),6);f.sound.dispose();assert.equal(f.closed(),1);
});
test('reconnect baseline and account switches cannot replay history',()=>{
 const f=fixture();f.sound.unlock();f.sound.observe('me',[]);f.tick();f.sound.rebaseline();f.sound.observe('me',[f.msg('reconnect')]);assert.equal(f.notes(),0);
 f.tick();f.sound.observe('second',[f.msg('other-account',{receiverId:'second'})]);assert.equal(f.notes(),0);
 f.tick();f.sound.observe('me',[f.msg('initial')],{initial:true});assert.equal(f.notes(),0);
});
test('bounded dedup eviction cannot replay older timestamp history',()=>{
 const f=fixture();f.sound.unlock();const history=Array.from({length:1100},(_,i)=>f.msg(String(i),{timestamp:90000+i}));f.sound.observe('me',history);f.tick();f.sound.observe('me',history);assert.equal(f.notes(),0);
 f.sound.observe('me',[f.msg('old',{timestamp:1}),f.msg('future',{timestamp:999999})]);assert.equal(f.notes(),0);
});

test('new personal mail and quickly read incoming messages both chime',()=>{
 const f=fixture();f.sound.unlock();f.sound.observe('me',[]);
 f.tick();const mail=f.msg('letter',{messageType:'mail'});f.sound.observe('me',[mail]);assert.equal(f.notes(),3);
 f.tick();const read=f.msg('quick-read',{read:true});f.sound.observe('me',[mail,read]);assert.equal(f.notes(),6);
 f.tick();f.sound.observe('me',[mail,read]);assert.equal(f.notes(),6);
});

test('background arrival does not depend on document visibility or an open conversation',()=>{
 const f=fixture();f.sound.unlock();f.sound.observe('me',[]);f.tick();
 f.sound.observe('me',[f.msg('background-mail',{messageType:'mail'})]);assert.equal(f.notes(),3);
});

test('outgoing clock timestamps and equal-timestamp new incoming IDs cannot mute notifications',()=>{
 const f=fixture();f.sound.unlock();const initial=f.msg('first');f.sound.observe('me',[initial]);f.tick();
 const own=f.msg('own-new',{senderId:'me',timestamp:103000});f.sound.observe('me',[initial,own]);const incoming=f.msg('new-incoming');f.sound.observe('me',[initial,own,incoming]);assert.equal(f.notes(),3);
 f.tick();const same=f.msg('same-time',{timestamp:incoming.timestamp});f.sound.observe('me',[initial,own,incoming,same]);assert.equal(f.notes(),6);f.tick();f.sound.observe('me',[initial,own,incoming,same]);assert.equal(f.notes(),6);
});

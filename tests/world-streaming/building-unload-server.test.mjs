import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const load = p => {const ctx={module:{exports:{}},console};vm.runInNewContext(fs.readFileSync(p,'utf8'),ctx);return ctx.module.exports;};
const {unload}=load('pb_hooks/building_unload_utils.js');
const catalog=load('pb_hooks/building_unload_catalog.js');
const bid=Number(Object.keys(catalog)[0]), hp=catalog[bid];
function fixture(overrides={}) {
 let state={user:{inventory:JSON.stringify({10013:9, [bid]:2, custom:{keep:true}}),data:'{"unrelated":42}'},building:{id:'native123456789',gameId:'placed-1',ownerId:'owner',buildingId:bid,hp,maxHp:hp,data:'{}',...overrides}};
 const record=(obj)=>({id:obj.id,get:k=>obj[k],set:(k,v)=>{obj[k]=v;}});
 const app={runInTransaction(fn){let next=structuredClone(state);const tx={findRecordById(col,id){if(col==='users'&&id==='owner')return record(next.user);if(col==='buildings'&&next.building&&id===next.building.id)return record(next.building);throw Error('not found');},findFirstRecordByFilter(){if(next.building)return record(next.building);throw Error('not found');},save(){},delete(){next.building=null;}};fn(tx);state=next;}};
 return {app,auth:{id:'owner',collection:()=>({name:'users'})},state:()=>state};
}
test('atomic grant, preserved unrelated raw user data, duplicate denied',()=>{const f=fixture();const r=unload(f.app,f.auth,'placed-1',catalog);assert.equal(r.status,200);assert.equal(r.body.buildingId,bid);assert.equal(JSON.parse(f.state().user.inventory)[bid],3);assert.equal(f.state().user.data,'{"unrelated":42}');assert.equal(JSON.parse(f.state().user.inventory).custom.keep,true);assert.equal(unload(f.app,f.auth,'placed-1',catalog).status,404);assert.equal(JSON.parse(f.state().user.inventory)[bid],3);});
for(const [label,changes,error] of [['foreign',{ownerId:'other'},'FORBIDDEN'],['type',{buildingId:301},'UNSUPPORTED_BUILDING'],['construction',{isConstructing:true},'BUILDING_BUSY'],['production',{workState:'finished'},'BUILDING_BUSY'],['destroy',{isDestroying:true},'BUILDING_BUSY'],['damage',{hp:hp-1},'BUILDING_DAMAGED'],['pending damage',{pendingDamage:1},'BUILDING_BUSY'],['expiry',{data:'{"expiresAt":123}'},'BUILDING_BUSY'],['upgrade',{data:'{"isUpgrading":true}'},'BUILDING_BUSY']])test(label+' rejects without grant',()=>{const f=fixture(changes);assert.equal(unload(f.app,f.auth,'placed-1',catalog).body.error,error);assert.equal(JSON.parse(f.state().user.inventory)[bid],2);assert.ok(f.state().building);});
test('failed delete rolls inventory back',()=>{const f=fixture();const original=f.app.runInTransaction;f.app.runInTransaction=fn=>original(tx=>{tx.delete=()=>{throw Error('fail');};fn(tx);});assert.equal(unload(f.app,f.auth,'placed-1',catalog).status,500);assert.equal(JSON.parse(f.state().user.inventory)[bid],2);});
test('auth collection gate',()=>{const f=fixture();assert.equal(unload(f.app,null,'placed-1',catalog).status,401);assert.equal(unload(f.app,{collection:()=>({name:'_superusers'})},'placed-1',catalog).status,401);});

test('legacy JSON-only health and omitted maxHp',()=>{for(const extra of [{hp:undefined,maxHp:undefined,data:JSON.stringify({hp,maxHp:hp})},{hp,maxHp:undefined},{hp:0,maxHp:0,data:JSON.stringify({hp,maxHp:hp})}]){const f=fixture(extra);assert.equal(unload(f.app,f.auth,'placed-1',catalog).status,200);}});
test('dead native health does not inherit healthy JSON',()=>{const f=fixture({hp:0,maxHp:hp,data:JSON.stringify({hp,maxHp:hp})});assert.equal(unload(f.app,f.auth,'placed-1',catalog).body.error,'BUILDING_DAMAGED');});

test('completed idle gift accepts retained expired construction/upgrade/work timestamps',()=>{const f=fixture({isConstructing:false,constructionEndTime:Date.now()-1000,workState:'idle',workEndTime:Date.now()-1000,data:JSON.stringify({upgradeEndTime:Date.now()-1000})});assert.equal(unload(f.app,f.auth,'placed-1',catalog).status,200);});
test('future lifecycle deadlines still deny with false flags',()=>{for(const extra of [{constructionEndTime:Date.now()+60000},{workState:'idle',workEndTime:Date.now()+60000},{data:JSON.stringify({upgradeEndTime:Date.now()+60000})}]){const f=fixture(extra);assert.equal(unload(f.app,f.auth,'placed-1',catalog).body.error,'BUILDING_BUSY');}});

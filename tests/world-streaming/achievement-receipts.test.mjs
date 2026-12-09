import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context={module:{exports:{}}};
vm.runInNewContext(fs.readFileSync('pb_hooks/achievements_server_utils.js','utf8'),context);
const ach=context.module.exports;
function record(fields){return {id:'player',get:k=>fields[k],set:(k,v)=>fields[k]=v,fields};}
function guards(){
 const callbacks={};
 const utils={module:{exports:{}}};
 vm.runInNewContext(fs.readFileSync('pb_hooks/achievement_receipts_utils.js','utf8'),utils);
 vm.runInNewContext(fs.readFileSync('pb_hooks/achievement_receipts.pb.js','utf8'),{
  __hooks:'hooks',require:()=>utils.module.exports,
  onRecordUpdateRequest:cb=>callbacks.request=cb,onRecordUpdate:cb=>callbacks.model=cb,
 });return callbacks;
}
function event(current,incoming,next){
 const app={findRecordById:()=>current,runInTransaction:fn=>fn(app)};
 return {app,record:incoming,hasSuperuserAuth:()=>false,next};
}
test('stale native profile PATCH cannot erase paid receipts or revive JSON rubies',()=>{
 const g=guards(); const old=record({rubies:200,data:{claimedAchievements:['builder_1'],rubies:200,inventory:{wood:5}}});
 const stale=record({rubies:200,data:{claimedAchievements:[],rubies:9000,selectedTitle:'title'}});
 g.request(event(old,stale,()=>{}));
 assert.deepEqual(JSON.parse(JSON.stringify(stale.get('data'))),{claimedAchievements:['builder_1'],rubies:200,selectedTitle:'title'});
});
test('stale internal save preserves existing receipts and allows new server receipts',()=>{
 const g=guards();const old=record({rubies:200,data:{claimedAchievements:['builder_1']}});
 const incoming=record({rubies:205,data:{claimedAchievements:['woodcutter_1'],rubies:9999,achievements:['progress']}});
 g.model(event(old,incoming,()=>{}));
 assert.deepEqual(Array.from(incoming.get('data').claimedAchievements),['builder_1','woodcutter_1']);
 assert.equal(incoming.get('data').rubies,205);
 assert.deepEqual(Array.from(incoming.get('data').achievements),['progress']);
});
test('claim then stale PATCH then claim again awards each tier only once',()=>{
 const g=guards();let saved={rubies:0,data:JSON.stringify({buildingsBuilt:1})};
 const app={findRecordById:()=>record(saved),findRecordsByFilter:()=>[],save:r=>{saved={...r.fields};},findCollectionByNameOrId:()=>{throw Error('no history fixture');}};
 const first=ach.claimAchievementRewards(app,{id:'player'},'builder_1',false);
 assert.equal(first.body.addedRubies,1);
 const stale=record({...saved,data:{buildingsBuilt:1,claimedAchievements:[]}});
 g.request(event(record(saved),stale,()=>{saved={...stale.fields};}));
 const second=ach.claimAchievementRewards(app,{id:'player'},'builder_1',false);
 assert.equal(second.status,400);assert.equal(saved.rubies,1);
});

test('non-object JSON cannot bypass receipt preservation',()=>{
 const g=guards();const old=record({rubies:200,data:{claimedAchievements:['builder_1']}});
 for (const data of [[], '[]', 'null', '123', '"text"']) {
  let saved=false;
  assert.throws(()=>g.request(event(old,record({rubies:200,data}),()=>{saved=true;})));
  assert.equal(saved,false);
 }
});

test('real getString path preserves Unicode and rejects array roots',()=>{
 const g=guards();
 const old=record({rubies:5,data:{claimedAchievements:['builder_1']}});
 old.getString=k=>JSON.stringify(old.get(k));
 const incoming=record({rubies:5,data:{claimedAchievements:[],note:'Русский 🟣'}});
 incoming.getString=k=>JSON.stringify(incoming.get(k));
 g.request(event(old,incoming,()=>{}));assert.equal(incoming.get('data').note,'Русский 🟣');
 incoming.set('data',[]);assert.throws(()=>g.request(event(old,incoming,()=>{})));
 const empty=record({rubies:0,data:null});empty.getString=()=> 'null';
 g.request(event(empty,record({rubies:0,data:{note:'new'}}),()=>{}));
});

test('preview reads stored counters, excludes paid tiers, and never writes', () => {
 const player = record({buildingsBuilt: 50, rubies: 10, friends: ['a', 'b'],
     data: {claimedAchievements: ['builder_1'], note: 'Лесоруб 🏆'}});
 player.getString = key => JSON.stringify(player.get(key));
 let writes = 0;
 const app = {findRecordById: () => player, findRecordsByFilter: () => [], save: () => writes++};
 assert.equal(ach.getStatValue('friendsCount', player, {}, app), 2);
 const preview = ach.claimAchievementRewards(app, {id: 'player'}, null, false, true);
 assert.equal(preview.status, 200);
 assert.deepEqual(Array.from(preview.body.claimableIds).filter(id => id.startsWith('builder')), ['builder_2', 'builder_3']);
 assert.equal(writes, 0);
 assert.equal(player.get('rubies'), 10);
 const result = ach.claimAchievementRewards(app, {id: 'player'}, 'builder_3', false);
 assert.equal(result.body.currentRubies, 11);
 assert.ok(!result.body.claimableIds.includes('builder_3'));
 assert.ok(result.body.claimableIds.includes('builder_2'));
});

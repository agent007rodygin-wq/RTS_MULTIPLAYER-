import test from 'node:test';import assert from 'node:assert/strict';
import {areStartupSnapshotsReady} from '../../src/game/realtime/startupReadiness.js';
const zones=['4_4','3_4'];const statuses=new Map(zones.map(z=>[z,{buildingsLoaded:true,resourcesLoaded:true}]));
const ready={userId:'u',myBuildingsOwner:'u',profileOwner:'u',chatOwner:'u',ring:2,zones,statuses};
test('entry waits for actual camera buildings/resources independently of background chat',()=>{
 assert.equal(areStartupSnapshotsReady(ready),true);
 for(const chatOwner of [null,'old']) assert.equal(areStartupSnapshotsReady({...ready,chatOwner}),true);
 for(const patch of [{userId:null},{myBuildingsOwner:null},{profileOwner:null},{zones:[]},{statuses:new Map()}])assert.equal(areStartupSnapshotsReady({...ready,...patch}),false);
 for(const kind of ['buildings','resources']){const copy=new Map(statuses);copy.set('3_4',{...copy.get('3_4'),[kind+'Loaded']:false,[kind+'Failed']:true});assert.equal(areStartupSnapshotsReady({...ready,statuses:copy}),false);}
});

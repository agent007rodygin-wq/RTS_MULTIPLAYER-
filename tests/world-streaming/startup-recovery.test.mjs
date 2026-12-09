import test from 'node:test';
import assert from 'node:assert/strict';
import { areStartupSnapshotsReady } from '../../src/game/realtime/startupReadiness.js';
const world={userId:'u',myBuildingsOwner:'u',profileOwner:'u',chatOwner:null,ring:2,zones:['4_4'],statuses:new Map([['4_4',{buildingsLoaded:true,resourcesLoaded:true}]])};
test('unavailable background chat cannot hold a fully received world at 70%',()=>{
 assert.equal(areStartupSnapshotsReady(world),true);
});
test('critical failed world snapshot still never allows entry',()=>{
 assert.equal(areStartupSnapshotsReady({...world,statuses:new Map([['4_4',{buildingsFailed:true,resourcesLoaded:true}]])}),false);
});
import { subscribeInitialWithRetry } from '../../src/game/realtime/subscribeInitialWithRetry.js';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('failed own snapshot automatically retries and receives real data',async()=>{
 let reads=0,stops=0;const snapshots=[],errors=[];
 const stop=subscribeInitialWithRetry((next,error)=>{reads++;if(reads===1)error(new Error('503'));else next({docs:[{id:'house'}]});return()=>stops++;},s=>snapshots.push(s),e=>errors.push(e),{delayMs:1});
 await wait(15);assert.equal(reads,2);assert.equal(snapshots[0].docs[0].id,'house');assert.equal(errors.length,0);stop();assert.equal(stops,2);
});
test('permanent initial errors are bounded and surface without invented snapshots',async()=>{
 let reads=0,received=0,errors=0;
 const stop=subscribeInitialWithRetry((next,error)=>{reads++;error(new Error('offline'));return()=>{};},()=>received++,()=>errors++,{delayMs:1,maxRetries:2});
 await wait(20);assert.equal(reads,3);assert.equal(received,0);assert.equal(errors,1);stop();
});
test('cleanup cancels retries and ignores late callbacks from the old owner',async()=>{
 let reads=0,deliver,received=0;
 const stop=subscribeInitialWithRetry((next,error)=>{reads++;deliver=next;error(new Error('503'));return()=>{};},()=>received++,()=>{}, {delayMs:1});
 stop();deliver({docs:[{id:'old-owner'}]});await wait(15);assert.equal(reads,1);assert.equal(received,0);
});
test('an established subscription is not restarted on subsequent errors',async()=>{
 let reads=0,errors=0;
 const stop=subscribeInitialWithRetry((next,error)=>{reads++;next({docs:[]});error(new Error('later error'));return()=>{};},()=>{},()=>errors++,{delayMs:1});
 await wait(15);assert.equal(reads,1);assert.equal(errors,1);stop();
});
test('SSE connection failure never cancels a healthy in-flight initial REST snapshot',async()=>{let reads=0,received=0,deliver;const stop=subscribeInitialWithRetry((next,error)=>{reads++;deliver=next;error(Object.assign(new Error('SSE unavailable'),{__snapshotFailureSource:'realtime-subscribe'}));return()=>{};},()=>received++,()=>{}, {delayMs:1});await wait(15);assert.equal(reads,1);deliver({docs:[{id:'real-house'}]});assert.equal(received,1);stop();});

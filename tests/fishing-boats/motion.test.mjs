import assert from 'node:assert/strict';
import {test} from 'node:test';
import {approachBoatMotion,fishingBoatRefreshDelay,rememberBoatSegment,sampleBoatMotion,shouldAnimateFishingBoat} from '../../src/game/fishing-boats/fishingBoatMotion.js';

const first={x:10,y:10,from:{x:10,y:10},to:{x:11,y:10},departedAt:1000,arrivesAt:3200,heading:3};
const second={x:11,y:10,from:{x:11,y:10},to:{x:11,y:9},departedAt:3200,arrivesAt:5400,heading:1};

test('keeps interpolating the previous segment when the next packet arrives early',()=>{
    const history=rememberBoatSegment(rememberBoatSegment([],first),second);
    const prior=sampleBoatMotion(history,second,3080);
    assert.ok(prior.x>10&&prior.x<11);
    assert.equal(prior.y,10);
    assert.equal(prior.heading,3);
    const turn=sampleBoatMotion(history,second,3200);
    assert.deepEqual({x:turn.x,y:turn.y},{x:11,y:10});
    assert.equal(turn.heading,1);
    const successor=sampleBoatMotion(history,second,3310);
    assert.equal(successor.x,11);
    assert.equal(successor.y,9.95);
    assert.equal(successor.moving,true);
});

test('settled snapshots retain the last motion briefly but stop at the river endpoint',()=>{
    const stationary={x:11,y:10,heading:3};
    const history=rememberBoatSegment(rememberBoatSegment([],first),stationary);
    assert.equal(sampleBoatMotion(history,stationary,2100).x,10.5);
    assert.deepEqual(sampleBoatMotion(history,stationary,3500),{x:11,y:10,heading:3,moving:false});
});

test('an out-of-order response does not duplicate earlier steps or replay them at the end',()=>{
    const history=rememberBoatSegment(rememberBoatSegment(rememberBoatSegment([],first),second),first);
    assert.equal(history.length,2);
    assert.equal(sampleBoatMotion(history,second,4300).y,9.5);
});

test('an interrupted crossing holds at the last authoritative position',()=>{
    const stopped={x:10,y:10,heading:3};
    const history=rememberBoatSegment(rememberBoatSegment([],first),stopped);
    assert.deepEqual(sampleBoatMotion(history,stopped,3400),{x:10,y:10,heading:3,moving:false});
});

test('map refresh speeds up during movement and includes the delayed playback window',()=>{
    const moving={phase:'auto',from:{x:10,y:10},to:{x:11,y:10},departedAt:1000,arrivesAt:3200};
    assert.equal(fishingBoatRefreshDelay([moving],4000),500);
    assert.equal(fishingBoatRefreshDelay([moving],4300),500);
    assert.equal(fishingBoatRefreshDelay([moving],4500),500);
    assert.equal(fishingBoatRefreshDelay([moving],7600),2000);
});

test('map refresh speeds up while a net cast is pending or visible',()=>{
    const casting={phase:'auto',castStartedAt:1000};
    assert.equal(fishingBoatRefreshDelay([casting],1100),500);
    assert.equal(fishingBoatRefreshDelay([casting],4000),500);
    assert.equal(fishingBoatRefreshDelay([casting],5000),2000);
});

test('recently completed crossings keep fast polling until the next route event arrives',()=>{
    const arrived={phase:'auto',x:11,y:10,arrivesAt:3200};
    assert.equal(fishingBoatRefreshDelay([arrived],5100),500);
    assert.equal(fishingBoatRefreshDelay([arrived],7100),500);
    assert.equal(fishingBoatRefreshDelay([arrived],7600),2000);
});

test('distant boat animation can be enabled independently of distant map animation',()=>{
    assert.equal(shouldAnimateFishingBoat(.5,true,false),false);
    assert.equal(shouldAnimateFishingBoat(.5,true,true),true);
    assert.equal(shouldAnimateFishingBoat(1,true,false),true);
    assert.equal(shouldAnimateFishingBoat(.5,false,true),true);
    assert.equal(shouldAnimateFishingBoat(1,false,false),false);
});

test('a late route update catches up smoothly without a one-frame teleport',()=>{
    const before={x:10,y:10,heading:3,moving:false};
    const target={x:11,y:10,heading:3,moving:true};
    const first=approachBoatMotion(before,target,16);
    assert.ok(first.x>10&&first.x<10.04);
    assert.equal(first.moving,true);
    let position=first;
    for(let i=0;i<60;i++)position=approachBoatMotion(position,target,16);
    assert.ok(position.x>10.9&&position.x<=11);
    assert.equal(approachBoatMotion(position,target,16).x,11);
});

test('large placement changes reset instead of animating across the world',()=>{
    const before={x:10,y:10,heading:3,moving:true};
    const target={x:20,y:20,heading:1,moving:false};
    assert.deepEqual(approachBoatMotion(before,target,16),target);
});

test('known future route keeps the boat moving while the next map request is delayed',()=>{
    const current={...first,phase:'auto',forecast:[
        {from:{x:11,y:10},to:{x:12,y:10},start:3200,end:5400,heading:3},
        {from:{x:12,y:10},to:{x:13,y:10},start:5400,end:7600,heading:3},
    ]};
    const history=rememberBoatSegment([],current);
    const between=sampleBoatMotion(history,current,4300);
    assert.ok(between.x>11&&between.x<12);
    assert.equal(between.moving,true);
    assert.equal(sampleBoatMotion(history,current,7600).x,13);
    const interrupted={...current,phase:'manual',forecast:[]};
    assert.equal(sampleBoatMotion(history,interrupted,4300).x,11);
});

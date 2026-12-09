import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {mapConnectedRiver}=require('../../pb_hooks/fishing_boat_domain.cjs');
const {
    startAuto, advanceVoyage, tryManualCast, requestReturn, movementStep, visualRoute,
}=require('../../pb_hooks/fishing_boat_voyage.cjs');
const shipyard={x:0,y:0};
const pond=mapConnectedRiver([{x:1,y:0}],shipyard);
const river=mapConnectedRiver([{x:1,y:0},{x:2,y:0},{x:3,y:0},{x:4,y:0}],shipyard);
const base={position:{x:1,y:0},placement:'water',phase:'idle',capacity:30,cargo:{},lastCastAt:0,nextAt:0,voyage:{}};

test('pond yields one fish each 40 seconds, then a full hold sells once',()=>{
    const fishing=startAuto({...base,cargo:{ordinary:29}},10000);
    const early=advanceVoyage(fishing,pond,49999,()=>0);
    assert.equal(early.boat.cargo.ordinary,29);
    const landed=advanceVoyage(early.boat,pond,50000,()=>0);
    assert.equal(landed.sale,30*35);
    assert.deepEqual(landed.boat.cargo,{});
    const retry=advanceVoyage(landed.boat,pond,50000,()=>0);
    assert.equal(retry.sale,0);
});

test('river break holds position and cargo until a connection is restored',()=>{
    const boat=startAuto({...base,position:{x:4,y:0},cargo:{ordinary:4}},10000);
    const interrupted=advanceVoyage(boat,pond,50000,()=>0);
    assert.equal(interrupted.boat.phase,'waiting');
    assert.equal(interrupted.boat.position.x,4);
    assert.equal(interrupted.boat.cargo.ordinary,4);
    const resumed=advanceVoyage(interrupted.boat,river,53000,()=>0);
    assert.equal(resumed.boat.phase,'auto');
    assert.equal(resumed.boat.cargo.ordinary,4);
});

test('manual control follows a water edge and cooldown including misses',()=>{
    const manual={...base,phase:'manual'};
    assert.equal(movementStep(manual,river,{x:1,y:1},10000),null);
    const step=movementStep(manual,river,{x:2,y:0},10000);
    assert.deepEqual(step.voyage.to,{x:2,y:0});
    const miss=tryManualCast(manual,river,10000,0,()=>.999);
    assert.equal(miss.fish,null);
    assert.equal(tryManualCast(miss.boat,river,34999,1,()=>0),null);
    assert.ok(tryManualCast(miss.boat,river,35000,1,()=>0).fish);
});

test('a recall trades mixed cargo at the dock without restarting auto',()=>{
    const boat=requestReturn({...base,position:{x:4,y:0},cargo:{ordinary:2,goldfish:1}},10000);
    let update=advanceVoyage(boat,river,10000,()=>0);
    assert.equal(update.sale,0);
    for(let i=0;i<3;i++) update=advanceVoyage(update.boat,river,update.boat.nextAt,()=>0);
    assert.equal(update.sale,1570);
    assert.equal(update.boat.phase,'idle');
    assert.deepEqual(update.boat.position,{x:1,y:0});
});

test('successful manual casts catch only golden fry and leave the automatic cargo alone',()=>{
    const manual={...base,phase:'manual',cargo:{ordinary:30}};
    for(const roll of [0,.2,.5,.75]){
        const caught=tryManualCast(manual,river,10000,1,()=>roll);
        assert.equal(caught.fish,'goldfish');
        assert.deepEqual(caught.boat.cargo,{ordinary:30});
    }
    assert.equal(tryManualCast(manual,river,10000,1,()=>.99).fish,null);
});

test('the map exposes only already planned auto steps before the next cast',()=>{
    const moving={...base,phase:'auto',voyage:{to:{x:2,y:0},arrivesAt:12000,
        nextCatchAt:16000,path:[{x:3,y:0},{x:4,y:0},{x:5,y:0}]}};
    assert.deepEqual(visualRoute(moving),[
        {from:{x:2,y:0},to:{x:3,y:0},start:12000,end:14200,heading:3},
        {from:{x:3,y:0},to:{x:4,y:0},start:14200,end:16400,heading:3},
    ]);
    assert.deepEqual(visualRoute({...moving,voyage:{...moving.voyage,nextCatchAt:12000}}),[]);
    assert.deepEqual(visualRoute({...moving,phase:'manual'}),[]);
    assert.deepEqual(visualRoute({...moving,voyage:{...moving.voyage,path:[{x:9,y:0}]}}),[]);
});

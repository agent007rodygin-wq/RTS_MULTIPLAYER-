import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {resolveNavigation}=require('../../pb_hooks/fishing_boat_operations.cjs');
const {movementStep,requestReturn,advanceVoyage}=require('../../pb_hooks/fishing_boat_voyage.cjs');

class Row {
    constructor(id,values={}) { this.id=id; this.values={...values}; }
    get(key) { return this.values[key]; }
    getString(key) { return String(this.values[key]??''); }
    set(key,value) { this.values[key]=value; }
}

const boatState={position:{x:1,y:2},placement:'water',phase:'manual',lastCastAt:0,nextAt:0,capacity:30,voyage:{},cargo:{}};
const water=[{x:1,y:2},{x:2,y:2},{x:3,y:2},{x:4,y:2},{x:1,y:5}];

function fixture(ports,yards) {
    const saved=[];
    const tx={
        findRecordsByFilter(table,_filter,_sort,_limit,_skip,params) {
            assert.equal(params.owner,'owner');
            return table==='buildings'?ports:yards;
        },
        findCollectionByNameOrId: name=>name,
        save(row) { saved.push(row); },
    };
    const boat=new Row('boat',{x:1,y:2,placement:'water',yard:'sold-yard',ownerId:'owner'});
    return {tx,boat,saved};
}

test('selling the home yard rehomes a sailing boat to the nearest reachable own yard', t=>{
    const nearby=new Row('near-port',{x:3,y:1});
    const far=new Row('far-port',{x:4,y:1});
    const disconnected=new Row('disconnected',{x:1,y:4});
    const oldYard=new Row('sold-yard',{buildingId:'sold-port'});
    const farYard=new Row('far-yard',{buildingId:far.id,level:2});
    const {tx,boat,saved}=fixture([disconnected,far,nearby],[oldYard,farYard]);
    globalThis.Record=class extends Row { constructor() { super('near-yard'); } };
    t.after(()=>{delete globalThis.Record;});
    const {port,river,yardChanged}=resolveNavigation(tx,boat,water);
    assert.equal(port,nearby);
    assert.equal(yardChanged,true);
    assert.equal(boat.getString('yard'),'near-yard');
    assert.equal(saved.length,1);
    assert.equal(saved[0].getString('buildingId'),nearby.id);
    const recalled=advanceVoyage(requestReturn(boatState,1000),river,1000,()=>0);
    assert.deepEqual(recalled.boat.voyage.to,{x:2,y:2});
});

test('manual navigation stays available without a reachable shipyard',()=>{
    const {tx,boat,saved}=fixture([new Row('disconnected',{x:1,y:4})],[]);
    const {port,river,yardChanged}=resolveNavigation(tx,boat,water);
    assert.equal(port,null);
    assert.equal(yardChanged,false);
    assert.deepEqual(saved,[]);
    assert.deepEqual(movementStep(boatState,river,{x:2,y:2},1000).voyage.to,{x:2,y:2});
    assert.equal(movementStep(boatState,river,{x:1,y:3},1000),null);
    assert.equal(advanceVoyage(requestReturn(boatState,1000),river,1000,()=>0).boat.phase,'waiting');
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const require = createRequire(import.meta.url);
const claims = require('../../pb_hooks/railway_production_utils.cjs');
function fixture() {
    const record = (id, fields) => ({ id, fields, get(k) { return this.fields[k]; }, getString(k) { return typeof this.fields[k] === 'object' ? JSON.stringify(this.fields[k]) : String(this.fields[k] ?? ''); }, set(k,v) { this.fields[k]=v; } });
    const player = record('alice',{data:'{}',inventory:'{}'});
    const building = record('building-pb',{ownerId:'alice',buildingId:391,workState:'finished',workEndTime:1234,hp:100,maxHp:100,updated:'2026-12-08 10:00:00.000Z',data:'{}'});
    let handler, awards=0;
    const tx={findRecordById:(collection,id)=>collection==='users'?player:building,
        findRecordsByFilter:(_c,_f,_s,_l,_o,p)=>p.id==='missing'?[]:[building],save() {}};
    vm.runInNewContext(fs.readFileSync('pb_hooks/railway_collect.pb.js','utf8'),{
        routerAdd:(_m,_p,h)=>{handler=h;},__hooks:'/hooks',Date,Number,JSON,Array,Object,
        $apis:{requireAuth(){},bodyLimit(){}},
        require:p=>p.endsWith('railway_production_utils.cjs')?claims:p.endsWith('economy_audit.js')?{saveAccount(){awards++;}}:
          {findRailwayProduction:()=>({}),rollRailwayProduction:()=>({10002:9})},
        BadRequestError:Error,ForbiddenError:Error,ApiError:Error,
    });
    const send=(endTime=1234,id='building-pb')=>JSON.parse(JSON.stringify(handler({auth:{id:'alice'},requestInfo:()=>({body:{buildings:[{id,buildingId:391,endTime}]}}),app:{runInTransaction:fn=>fn(tx)},json:(_s,b)=>b})));
    return {send,building,awards:()=>awards};
}
test('success returns confirmed idle snapshot and a repeated claim cannot award twice',()=>{
    const f=fixture();const first=f.send();
    assert.deepEqual(first.collected,[{id:'building-pb',items:{10002:9}}]);
    assert.equal(first.buildings[0].workState,'idle');assert.equal(first.buildings[0].workEndTime,0);
    const again=f.send();assert.deepEqual(again.collected,[]);assert.equal(again.buildings[0].workState,'idle');assert.equal(f.awards(),1);
});
test('stale expected timer returns current state without rewards, missing owner record returns no snapshot',()=>{
    const f=fixture();f.building.fields.workState='working';f.building.fields.workEndTime=Date.now()+100000;
    const r=f.send();assert.deepEqual(r.collected,[]);assert.equal(r.buildings[0].workEndTime,f.building.fields.workEndTime);assert.equal(r.buildings[0].ownerId,'alice');assert.equal(f.awards(),0);
    assert.deepEqual(f.send(1234,'missing'),{collected:[],buildings:[]});
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {timedTransaction}=require('../../pb_hooks/fishing_transaction_timing.cjs');

test('slow timing distinguishes writer wait from callback work and preserves return',()=>{
    let now=100;
    const logs=[];
    const app={runInTransaction(fn){now+=7000;return fn({name:'tx'});}};
    const value=timedTransaction(app,'map',(tx,phases)=>{
        assert.equal(tx.name,'tx'); phases.riverReadMs=40;now+=55;return 123;
    },()=>now,line=>logs.push(line));
    assert.equal(value,123);assert.equal(logs.length,1);
    const log=JSON.parse(logs[0].slice('[FishingTransactionTiming] '.length));
    assert.deepEqual(log,{action:'map',ok:true,totalMs:7055,transactionWaitMs:7000,transactionWorkMs:55,phases:{riverReadMs:40}});
});
test('fast successful transaction does not emit, failure preserves exact error',()=>{
    const logs=[];const app={runInTransaction:fn=>fn({})};
    timedTransaction(app,'navigate',()=>true,()=>10,line=>logs.push(line));
    assert.deepEqual(logs,[]);
    const error=new Error('original');
    assert.throws(()=>timedTransaction(app,'cron',()=>{throw error;},()=>10,line=>logs.push(line)),e=>e===error);
    assert.equal(JSON.parse(logs[0].slice('[FishingTransactionTiming] '.length)).ok,false);
});

test('navigation is skipped when another writer already settled a due boat',()=>{
    const {navigationDue}=require('../../pb_hooks/fishing_transaction_timing.cjs');
    assert.equal(navigationDue({placement:'water',phase:'auto',nextAt:100},100),true);
    assert.equal(navigationDue({placement:'water',phase:'auto',nextAt:101},100),false);
    assert.equal(navigationDue({placement:'water',phase:'manual',nextAt:0},100),false);
    assert.equal(navigationDue({placement:'water',phase:'idle',nextAt:99},100),false);
    assert.equal(navigationDue({placement:'shipyard',phase:'auto',nextAt:99},100),false);
});

test('map request rereads boat and avoids topology scan after competing settlement',async()=>{
    const fs=await import('node:fs');const vm=await import('node:vm');
    let route,damage=0,navigation=0;
    const original={id:'boat',get:()=>0,getString:key=>key==='ownerId'?'owner':''};
    const current={...original,id:'boat'};
    const read=boat=>({placement:'water',phase:'auto',nextAt:boat===original?1:999999,
        position:{x:1,y:1},voyage:{},cargo:{},capacity:30});
    const app={findRecordsByFilter:()=>[original],runInTransaction:fn=>fn({findRecordById:()=>current})};
    vm.runInNewContext(fs.readFileSync(new URL('../../pb_hooks/fishing_boat_map.pb.js',import.meta.url),'utf8'),{
        __hooks:'/hooks',Date:{now:()=>1000},console,
        routerAdd:(_method,_path,fn)=>{route=fn;},$apis:{requireAuth:()=>null,bodyLimit:()=>null},
        require:path=>path.endsWith('fishing_transaction_timing.cjs')?require('../../pb_hooks/fishing_transaction_timing.cjs'):
            path.endsWith('fishing_boat_operations.cjs')?{read,riverTiles:()=>{navigation++;throw Error('must not scan');}}:
            path.endsWith('fishing_boat_damage.cjs')?{settleAttack:()=>damage++}:
            path.endsWith('fishing_boat_world.cjs')?{jsonField:()=>({})}:
            path.endsWith('fishing_boat_domain.cjs')?{holdCount:()=>0}:{visualRoute:()=>[]},
    });
    const result=route({requestInfo:()=>({body:{bounds:{minX:0,maxX:2,minY:0,maxY:2}}}),auth:{id:'owner'},app,json:(_code,value)=>value});
    assert.equal(result.boats.length,1);assert.equal(damage,1);assert.equal(navigation,0);
});

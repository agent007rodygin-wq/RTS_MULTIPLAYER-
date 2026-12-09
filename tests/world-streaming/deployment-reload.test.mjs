import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const code=readFileSync(new URL('../../pb_hooks/deployment_reload.pb.js',import.meta.url),'utf8');

function fixture(marker, previous=0) {
    const now=Date.parse('2026-11-30T16:43:00Z');
    const data={forceReloadAt:previous, generated:true};
    let transactions=0;
    let writes=0;
    let run;
    vm.runInNewContext(code,{
        Date: class extends Date { static now(){return now;} },
        cronAdd:(_, __, fn)=>{run=fn;},
        $os:{readFile(path){
            if(path.endsWith('version.json'))return JSON.stringify({buildDate:new Date(now-1000).toISOString()});
            if(marker===undefined)throw Error('missing explicit marker');
            return String(marker);
        }},
        toString:String,
        $app:{runInTransaction(fn){
            transactions++;
            fn({
                findRecordsByFilter:()=>[{getString:()=>JSON.stringify(data),set:(_,value)=>Object.assign(data,value)}],
                save(){writes++;},
            });
        }},
    });
    run();
    return {transactions,writes,data};
}

test('installing new frontend alone never forces clients to reload',()=>{
    const result=fixture(undefined);
    assert.equal(result.transactions,0);
    assert.equal(result.writes,0);
});

test('an explicit fresh reload still publishes once and preserves map status',()=>{
    const marker=Date.parse('2026-11-30T16:42:00Z');
    assert.deepEqual(fixture(marker).data,{forceReloadAt:marker,generated:true});
    assert.equal(fixture(marker,marker).writes,0);
    assert.equal(fixture(marker+120000).transactions,0);
});

import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from "node:fs";
const source = readFileSync(new URL("../../src/pocketbase.ts",import.meta.url),"utf8");
import {fetchCompletePages} from '../../src/game/realtime/fetchCompletePages.js';
function fixture(count,{delay=0,cap=200,failPage=0}={}){let active=0,maxActive=0,calls=[];const rows=Array.from({length:count},(_,i)=>({id:`record-${i}`,data:'x'.repeat(1500)}));return {rows,calls,get maxActive(){return maxActive},async fetch(page){calls.push(page);active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,delay));active--;if(page===failPage)throw new Error('503');return {items:rows.slice((page-1)*cap,page*cap),page,perPage:cap,totalPages:Math.ceil(count/cap),totalItems:count};}};}
for(const count of [1257,2586])test(`all ${count} real-size records arrive in order without exceeding three parallel pages`,async()=>{const h=fixture(count,{delay:1});const rows=await fetchCompletePages(h.fetch,3);assert.deepEqual(rows.map(x=>x.id),h.rows.map(x=>x.id));assert.ok(h.maxActive<=3);assert.ok(h.maxActive>1);assert.equal(h.calls.length,Math.ceil(count/200));});
test('server-clamped page size follows totalPages, never silently truncates to the first page',async()=>{const h=fixture(1257,{cap:100});const rows=await fetchCompletePages(h.fetch,3);assert.equal(rows.length,1257);assert.equal(h.calls.length,13);});
test('failed page rejects the complete snapshot and stops scheduling further pages',async()=>{const h=fixture(2586,{delay:1,failPage:2});await assert.rejects(fetchCompletePages(h.fetch,3),/503/);assert.ok(h.calls.length<=4);});
test('a confirmed empty collection completes without speculative extra reads',async()=>{const h=fixture(0);assert.deepEqual(await fetchCompletePages(h.fetch),[]);assert.deepEqual(h.calls,[1]);});
test('malformed page bodies cannot become a successful empty or partial snapshot',async()=>{await assert.rejects(fetchCompletePages(async()=>({items:null,totalPages:0,totalItems:0})),/Invalid/);await assert.rejects(fetchCompletePages(async page=>({items:page===1?[{id:'a'}]:null,totalPages:2,totalItems:2})),/Invalid/);await assert.rejects(fetchCompletePages(async()=>({items:[],totalPages:1,totalItems:2})),/Incomplete/);});
test('a boundary shift repeating an ID never duplicates the final records',async()=>{const rows=await fetchCompletePages(async page=>({items:page===1?[{id:'a'},{id:'b'}]:[{id:'b'},{id:'c'}],totalPages:2,totalItems:3}));assert.deepEqual(rows.map(x=>x.id),['a','b','c']);});

test('dense startup sectors use seven pages without raising background page size', async () => {
    const range = source.slice(source.indexOf('    const perZonePageSize ='), source.indexOf('    const zoneField ='));
    const pageSize = new Function('desc', 'ZONE_QUERY_PAGE_SIZE', range + '\nreturn perZonePageSize;');
    const defaults = {buildings:500,map_resources:300};
    const startup = pageSize({col:'buildings',__startupPageScope:'visible-buildings'}, defaults);
    const h = fixture(6724,{cap:startup});
    assert.equal((await fetchCompletePages(h.fetch,3)).length,6724);
    assert.equal(h.calls.length,7);
    assert.equal(pageSize({col:'buildings'},defaults),500);
    assert.equal(pageSize({col:'map_resources',__startupPageScope:'visible-resources'},defaults),300);
});

test('a temporary timeout retries that startup page and keeps pages already received', async () => {
    const { readStartupPageWithRetry } = await import('../../src/game/realtime/readStartupPageWithRetry.js');
    const calls = [];
    const result = await fetchCompletePages(page => readStartupPageWithRetry(async () => {
        calls.push(page);
        if (page === 2 && calls.filter(value => value === 2).length === 1) {
            throw new Error('[PB Timeout] page 2 exceeded 30000ms');
        }
        return { items: [{ id: 'record-' + page }], totalItems: 3, totalPages: 3 };
    }));
    assert.deepEqual(result.map(record => record.id), ['record-1', 'record-2', 'record-3']);
    assert.deepEqual(calls, [1, 2, 3, 2]);
});

test('startup page retries are bounded and authorization errors propagate immediately', async () => {
    const { readStartupPageWithRetry } = await import('../../src/game/realtime/readStartupPageWithRetry.js');
    for (const [status, expectedCalls] of [[503, 2], [403, 1]]) {
        const error = Object.assign(new Error('failed page'), { status });
        let calls = 0;
        await assert.rejects(readStartupPageWithRetry(async () => {
            calls++;
            throw error;
        }), error);
        assert.equal(calls, expectedCalls);
    }
});

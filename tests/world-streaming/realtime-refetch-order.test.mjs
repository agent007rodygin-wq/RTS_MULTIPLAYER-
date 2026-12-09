import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = fs.readFileSync('src/pocketbase.ts', 'utf8');
const start = source.indexOf('  // Collection / query subscription', source.indexOf('export function onSnapshot'));
const end = source.indexOf('    safeCleanup();\n  };\n}', start);
const body = ts.transpileModule(source.slice(start, end) + '};', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const tick = () => new Promise(resolve => setImmediate(resolve));

test('realtime query recovers after initial failure and ignores an older refetch', async () => {
    let receive;
    const reads = [];
    const snapshots = [];
    const timers = new Map();
    let timerId = 0;
    vm.runInNewContext('(function () {' + body + '})()', {
        refOrQuery: { col: 'presence', maxItems: 1 },
        destroyed: false,
        _errCallback() {},
        callback: snapshot => snapshots.push(JSON.stringify(snapshot.docs)),
        console: { error() {} },
        fetchQueryRecords: () => new Promise((resolve, reject) => reads.push({ resolve, reject })),
        toDocSnapshot: record => record,
        unwrapData: record => record,
        safeSubscribe: (_collection, _topic, callback) => { receive = callback; },
        logPbAudit() {},
        PB_RUNTIME_AUDIT_ENABLED: false,
        setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
        clearTimeout(id) { timers.delete(id); },
    });

    reads[0].reject(new Error('offline'));
    await tick();
    receive({ action: 'create', record: { id: 'first' } });
    reads[1].resolve([{ id: 'first', version: 1 }]);
    await tick();
    assert.equal(snapshots.length, 1);

    receive({ action: 'create', record: { id: 'second' } });
    const cooldown = timers.get(1);
    cooldown();
    assert.equal(reads.length, 3);
    receive({ action: 'update', record: { id: 'first', version: 2 } });
    reads[2].resolve([]);
    await tick();
    timers.get(2)();
    assert.deepEqual(snapshots, [
        JSON.stringify([{ id: 'first', version: 1 }]),
        JSON.stringify([{ id: 'first', version: 2 }]),
    ]);
});

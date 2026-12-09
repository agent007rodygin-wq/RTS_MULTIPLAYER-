import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { subscribeInitialWithRetry } from '../../src/game/realtime/subscribeInitialWithRetry.js';

const adapter = readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const start = adapter.indexOf('  // Single document subscription');
const end = adapter.indexOf('  // Collection / query subscription', start);
const body = ts.transpileModule('function subscribe(refOrQuery, callback, _errCallback) { let destroyed = false;\n' +
    adapter.slice(start, end) + '}\nglobalThis.subscribe = subscribe;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function fixture() {
    const reads = [];
    const realtime = [];
    const context = {
        getDoc: () => new Promise((resolve, reject) => reads.push({ resolve, reject })),
        safeSubscribe: (_, __, callback) => realtime.push(callback),
        sanitizePbId: String, logPbAudit() {}, summarizeDocSnapshotForAudit() {},
        toDocSnapshot: value => value, safeCleanup() {}, console: { error() {} },
    };
    vm.runInNewContext(body, context);
    const subscribe = (next, error) => context.subscribe({ collectionName: 'users', id: 'player' }, next, error);
    return { reads, realtime, subscribe };
}

test('a failed profile HTTP read reaches retry and delivers the recovered profile', async () => {
    const f = fixture();
    const delivered = [];
    const ready = new Promise(resolve => {
        const stop = subscribeInitialWithRetry(f.subscribe, profile => {
            delivered.push(profile.name);
            stop();
            resolve();
        }, assert.fail, { delayMs: 1 });
    });
    f.reads[0].reject(new Error('offline'));
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(f.reads.length, 2);
    f.reads[1].resolve({ name: 'Player' });
    await ready;
    assert.deepEqual(delivered, ['Player']);
});

test('a realtime profile arriving first cannot be overwritten by delayed initial data', async () => {
    const f = fixture();
    const delivered = [];
    const stop = f.subscribe(profile => delivered.push(profile.gold), assert.fail);
    f.realtime[0]({ action: 'update', record: { gold: 100 } });
    f.reads[0].resolve({ gold: 20 });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(delivered, [100]);
    stop();
});

test('the authenticated profile uses a priority direct read and other users keep the legacy lookup', async () => {
    const reads = [];
    const signal = new AbortController().signal;
    const getDocStart = adapter.indexOf('export async function getDoc(');
    const getDocEnd = adapter.indexOf('/** getDocs', getDocStart);
    const getDocBody = ts.transpileModule(adapter.slice(getDocStart, getDocEnd).replace('export async function', 'async function') +
        '\nglobalThis.getDoc = getDoc;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const context = {
        sanitizePbId: String,
        missingUserIds: new Set(),
        logPbAudit() {},
        summarizeDocSnapshotForAudit() {},
        toDocSnapshot: record => record,
        enqueueRequest(label, read, priority) {
            reads.push(['queue', label, priority]);
            return read(signal);
        },
        findUserRecord(id) {
            reads.push(['lookup', id]);
            return { id };
        },
        pb: {
            authStore: { model: { id: 'player' } },
            collection(name) {
                return { getOne(id, options) {
                    reads.push([name, id, options.signal, options.requestKey]);
                    return { id };
                } };
            },
        },
    };
    vm.runInNewContext(getDocBody, context);
    assert.equal((await context.getDoc({ collectionName: 'users', id: 'player' })).id, 'player');
    assert.equal((await context.getDoc({ collectionName: 'users', id: 'legacy' })).id, 'legacy');
    assert.deepEqual(reads, [
        ['queue', 'getOwnProfile', true], ['users', 'player', signal, null], ['lookup', 'legacy'],
    ]);
});

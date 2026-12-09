import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

test('presence survives a failed poll and ignores old responses after realtime updates', async () => {
    const source = fs.readFileSync('App.tsx', 'utf8');
    const start = source.indexOf('        let disposed = false;', source.indexOf('// Sync Online Users'));
    const end = source.indexOf('    }, [isAuthReady, user?.uid, playerClanId', start);
    const reads = [];
    const applied = [];
    let poll;
    let onRealtime;
    const cleanup = vm.runInNewContext('(function () {' + source.slice(start, end) + '})()', {
        q: {},
        document: { hidden: false },
        onSnapshot(_query, callback) {
            onRealtime = callback;
            return () => {};
        },
        processPresenceDocs(docs) { applied.push(docs); },
        getDocs(_query, options) {
            assert.equal(options.throwOnError, true);
            return new Promise((resolve, reject) => reads.push({ resolve, reject }));
        },
        setInterval(callback) { poll = callback; },
        clearInterval() {},
    });

    onRealtime({ docs: ['first'] });
    const failed = poll();
    await poll();
    assert.equal(reads.length, 1);
    reads[0].reject(new Error('timeout'));
    await failed;
    assert.deepEqual(applied, [['first']]);

    const old = poll();
    onRealtime({ docs: ['new'] });
    reads[1].resolve({ docs: [] });
    await old;
    assert.deepEqual(applied, [['first'], ['new']]);

    const current = poll();
    reads[2].resolve({ docs: [] });
    await current;
    assert.deepEqual(applied, [['first'], ['new'], []]);
    cleanup();
});

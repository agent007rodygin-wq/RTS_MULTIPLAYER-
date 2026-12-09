import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const start = source.indexOf('  const diffSnapshotDocs = (');
const end = source.indexOf('  const buildSnapshot = (', start);
const code = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

test('query snapshots report only changed records after an incremental event', () => {
    const context = vm.createContext({ Map });
    const { build, diff } = vm.runInContext(
        `let prevDocs = []; let snapshotRevision = 0; ${code}\n({ build: buildSnapshotFromDocs, diff: diffSnapshotDocs });`, context,
    );
    const house = { id: 'house' };
    const tree = { id: 'tree' };
    const changes = snapshot => Array.from(snapshot.docChanges(), change => `${change.type}:${change.doc.id}`);

    assert.deepEqual(changes(build([house, tree])), ['added:house', 'added:tree']);
    assert.deepEqual(changes(build([house, tree])), []);
    assert.deepEqual(changes(build([{ id: 'house' }, tree])), ['modified:house']);
    assert.deepEqual(changes(build([tree])), ['removed:house']);

    const delivered = build([house, tree]);
    build([{ id: 'house' }, tree]); // queued event, not delivered yet
    const latest = build([{ id: 'house' }, { id: 'tree' }]);
    assert.deepEqual(Array.from(diff(delivered.docs, latest.docs), change => `${change.type}:${change.doc.id}`),
        ['modified:house', 'modified:tree'], 'one delivered batch contains both queued updates');
});

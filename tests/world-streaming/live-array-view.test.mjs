import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/world/liveArrayView.ts', import.meta.url), 'utf8');
const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createLiveArrayView } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);

test('live array view preserves array reads and follows replacement without retaining the old array', () => {
    const first = [{ id: 1 }, { id: 2 }];
    const current = { current: first };
    const view = createLiveArrayView(current);
    assert.equal(Array.isArray(view), true);
    assert.equal(view instanceof Array, true);
    assert.equal(view.length, 2);
    assert.equal(view[1].id, 2);
    assert.deepEqual(view.map(item => item.id), [1, 2]);
    assert.deepEqual([...view].map(item => item.id), [1, 2]);
    assert.deepEqual(Object.keys(view), ['0', '1']);
    assert.equal(JSON.stringify(view), JSON.stringify(first));

    current.current = [{ id: 3 }];
    assert.equal(view.length, 1);
    assert.equal(view[0].id, 3);
    assert.equal(view[1], undefined);
    assert.deepEqual(view.filter(item => item.id > 2).map(item => item.id), [3]);
    assert.deepEqual([...view].map(item => item.id), [3]);
    assert.deepEqual(Object.keys(view), ['0']);
    assert.equal(JSON.stringify(view), JSON.stringify(current.current));
});

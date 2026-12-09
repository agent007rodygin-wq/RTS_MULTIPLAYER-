import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const code = ['const updateDocQueues', 'export async function updateDoc('].map((marker, index) => {
    const start = source.indexOf(marker);
    return source.slice(start, source.indexOf(index ? 'async function updateDocInternal' : '\n\n', start));
}).join('\n').replace('export async function', 'async function');

test('theft reward passes queued energy spends without passing other writes or interrupting an active write', async () => {
    const calls = [];
    let finishActive;
    const context = {
        sanitizePbId: id => id,
        async updateDocInternal(_ref, data) {
            const name = Object.keys(data)[0];
            calls.push(name === 'energy' ? data.energy.amount : name);
            if (name === 'active') await new Promise(resolve => { finishActive = resolve; });
        },
    };
    vm.runInNewContext(ts.transpileModule(code + '\nglobalThis.write = updateDoc;', {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText, context);
    const ref = { collectionName: 'users', id: 'player' };
    const increment = amount => ({ __sentinel: 'increment', amount });
    const active = context.write(ref, { active: 1 });
    await new Promise(resolve => setImmediate(resolve));
    const firstSpend = context.write(ref, { energy: increment(-1) });
    const other = context.write(ref, { 'inventory.2': increment(1) });
    const secondSpend = context.write(ref, { energy: increment(-2) });
    const thirdSpend = context.write(ref, { energy: increment(-3) });
    const reward = context.write(ref, { gold: increment(100) }, { economyOperation: 'theft.reward' });
    assert.deepEqual(calls, ['active']);
    finishActive();
    await Promise.all([active, firstSpend, other, secondSpend, thirdSpend, reward]);
    assert.deepEqual(calls, ['active', -1, 'inventory.2', 'gold', -2, -3]);
});

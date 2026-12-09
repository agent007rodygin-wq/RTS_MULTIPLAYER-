import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const code = ts.transpileModule(source.slice(source.indexOf('    const pendingProductionSyncMapRef'), source.indexOf('    // Batched user resource updates')), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

test('later production starts do not postpone the first scheduled flush', () => {
    const timers = new Map();
    const writes = [];
    const context = vm.createContext({
        isAuthReadyRef: { current: true }, userRef: { current: { uid: 'owner' } },
        useRef: current => ({ current }), useCallback: callback => callback,
        doc: (_, collection, id) => id, db: {}, lastInteractionRef: { current: new Map() },
        updateDoc: id => { writes.push(id); return Promise.resolve(); },
        setTimeout: callback => { const id = Symbol(); timers.set(id, callback); return id; },
        clearTimeout: id => timers.delete(id),
    });
    vm.runInContext(code, context);
    const schedule = vm.runInContext('scheduleProductionSync', context);
    schedule('factory-a', { workState: 'working', workEndTime: 1000 });
    const [firstTimer] = timers.keys();
    schedule('factory-b', { workState: 'working', workEndTime: 2000 });
    assert.deepEqual([...timers.keys()], [firstTimer]);
    timers.get(firstTimer)();
    assert.deepEqual(writes, ['factory-a', 'factory-b']);
});

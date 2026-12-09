import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { retryLootWrite } from '../../src/game/loot/retryLootWrite.js';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const extract = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const code = ts.transpileModule(
    extract('    const spawnLootForBuilding =', '    // WASD keyboard') +
    extract('    // Sync Dropped Items', '    // Trees are now') + '\nspawnLootForBuilding;',
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;

test('a confirmed collected drop stays hidden and is not recreated on death replay', async () => {
    const created = [];
    let apply;
    let items = [];
    const spawn = vm.runInNewContext(code, {
        enqueueLootWrite: dispatch => dispatch(), retryLootWrite, useCallback: callback => callback, useEffect: effect => effect(),
        spawnedLootBuildingsRef: { current: new Set() },
        rememberLootId: () => {}, markAppRenderSection: () => {},
        buildMonsterLootEventKey: target => `${target.id}:${target.timestamp}`,
        confirmedDroppedItemIdsRef: { current: new Set() },
        knownLootIdsRef: { current: new Set() },
        pendingDroppedItemCreatesRef: { current: new Map() },
        droppedItemsRef: { get current() { return items; } },
        activeDroppedItemsRequestRef: { current: 0 },
        user: { uid: 'self' }, playerName: 'Self', isAuthReady: true, isLoadingScreen: false,
        userRef: { current: { uid: 'self' } }, isAuthReadyRef: { current: true },
        currentZones: ['0_0'], db: {}, collection() {}, query() {}, where() {},
        onSnapshot: (_, next) => { apply = next; return () => {}; },
        setDroppedItems: update => { items = update(items); },
        isDroppedItemDeleting: () => false, isDuplicateLootIdError: () => false, mayHaveStoredChatMessage: () => false,
        buildDeterministicLootId: life => life,
        doc: (_, __, id) => ({ id }),
        setDoc: async ({ id }) => { created.push(id); },
    });
    apply([{ id: 'old:1', data: () => ({ collectedAt: 2 }) }]);
    assert.equal(items.length, 0);
    const definition = { stats: { givesCoins: 1 } };
    spawn({ id: 'old', timestamp: 1, x: 1, y: 1, zoneId: '0_0' }, definition);
    spawn({ id: 'new', timestamp: 1, x: 1, y: 1, zoneId: '0_0' }, definition);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(created, [], 'authenticated destruction rewards are created by the server transaction');
});

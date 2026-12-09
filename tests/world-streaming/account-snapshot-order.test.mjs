import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf('                if (docSnap.exists()) {', source.indexOf('    // Load User Data'));
const end = source.indexOf('                    const energyVersion', start);
const helperStart = source.indexOf('    const acceptProfileVersion =');
const helperEnd = source.indexOf('    const energyActionVersionRef =', helperStart);
const code = ts.transpileModule(source.slice(helperStart, helperEnd) + source.slice(start, end) + '\napplyBalance(data.gold);\n}', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const applyProfile = new vm.Script('(function () {' + code + '})()');

test('a delayed profile cannot revert a newer balance, but a newer debit still applies', () => {
    const balances = [];
    const state = vm.createContext({
        user: { uid: 'a' },
        userRef: { current: { uid: 'a' } },
        useCallback: callback => callback,
        profileSnapshotVersionRef: { current: null },
        applyBalance: gold => balances.push(gold),
    });
    const deliver = (updated, gold) => {
        state.docSnap = { exists: () => true, data: () => ({ updated, gold }) };
        applyProfile.runInContext(state);
    };
    deliver('2026-11-26T10:00:02Z', 4000);
    deliver('2026-11-26T10:00:01Z', 1000);
    deliver('2026-11-26T10:00:03Z', 2500);
    state.userRef.current.uid = 'b';
    deliver('2026-11-26T10:00:04Z', 99);
    assert.deepEqual(balances, [4000, 2500]);
});

const hitStart = source.indexOf('                            const accountUpdatedAt =');
const hitEnd = source.indexOf('                            if (isTreeFelled) {', hitStart);
const applyTree = new vm.Script(ts.transpileModule(
    '(function () {' + source.slice(helperStart, helperEnd) + source.slice(hitStart, hitEnd) + '})()',
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText);

test('a tree response preserves newer profile balances and pending resource writes', () => {
    const gold = [];
    const inventory = [];
    const state = vm.createContext({
        ownerId: 'a', user: null, userRef: { current: { uid: 'a' } }, useCallback: callback => callback,
        profileSnapshotVersionRef: { current: { owner: 'a', updatedAt: Date.parse('2026-11-26T10:00:02Z') } },
        hitResult: { accountUpdated: '2026-11-26T10:00:01Z', playerGold: 10, inventory: { 42: 1 } },
        pendingUserResourceUpdatesRef: { current: { gold: 0, inventory: {} } },
        userResourceWritesInFlightRef: { current: new Set() }, playerGoldRef: { current: 40 },
        setPlayerGold: value => gold.push(value), setInventory: value => inventory.push(value),
        inventoryRef: { current: {} }, sanitizeInventoryCounts: value => value,
        playerGloryRef: { current: 0 }, setPlayerGlory() {},
        playerLeaderboardStatsRef: { current: {} }, setPlayerLeaderboardStats() {},
    });
    applyTree.runInContext(state);
    assert.deepEqual(gold, []);
    assert.deepEqual(inventory, []);
    state.hitResult.accountUpdated = '2026-11-26T10:00:03Z';
    state.pendingUserResourceUpdatesRef.current.gold = 5;
    applyTree.runInContext(state);
    assert.deepEqual(gold, []);
    assert.deepEqual(inventory, []);
    state.pendingUserResourceUpdatesRef.current.gold = 0;
    applyTree.runInContext(state);
    assert.deepEqual(gold, [10]);
    assert.deepEqual(inventory, [{ 42: 1 }]);
});

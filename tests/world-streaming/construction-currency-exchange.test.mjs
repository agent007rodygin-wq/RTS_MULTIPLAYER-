import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const a = source.indexOf('    const handleRubyExchange =');
const b = source.indexOf('    // Casino gambling function', a);
const script = new vm.Script(ts.transpileModule(source.slice(a, b) + '\nglobalThis.exchange = handleRubyExchange;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText);

function fixture(balance, exchangeAmount) {
    const before = { gold: 4990000, rubies: balance, updated: '2026-11-26T10:00:01Z' };
    const after = { gold: before.gold + 7777 * exchangeAmount, rubies: balance - exchangeAmount, updated: '2026-11-26T10:00:02Z' };
    const gold = [], rubies = [], alerts = [], writes = [];
    let reads = 0;
    const state = {
        exchangeAmount, user: { uid: 'a' }, userRef: { current: { uid: 'a' } }, playerRubies: balance,
        db: {}, isAuthReady: true, isShopProcessing: false, useCallback: callback => callback,
        doc: () => ({ id: 'a' }), getDoc: async () => ({ exists: () => true, data: () => ++reads > 1 ? after : before }),
        updateDoc: async (_, fields, options) => { writes.push({ fields, options }); },
        increment: value => value, acceptProfileVersion: () => true, pendingUserResourceUpdatesRef: { current: { gold: 0, rubies: 0 } },
        userResourceWritesInFlightRef: { current: new Set() }, playerGoldRef: {}, playerRubiesRef: {},
        setPlayerGold: value => gold.push(value), setPlayerRubies: value => rubies.push(value),
        setIsShopProcessing() {}, setShowExchangeModal() {}, setExchangeAmount() {}, playCoinSound() {}, addHistoryLog() {},
        alert: value => alerts.push(value), noticeText: text => text, openRubyWarningModal: amount => alerts.push(amount),
        console: { error() {} }, handleFirestoreError: assert.fail, AbortSignal,
    };
    script.runInNewContext(state);
    return { run: state.exchange, gold, rubies, alerts, writes, before };
}

test('confirmed exchange refreshes gold for construction even without a live account event', async () => {
    const h = fixture(10, 2);
    h.run();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].fields.gold, 15554);
    assert.equal(h.writes[0].fields.rubies, -2);
    assert.equal(h.writes[0].options.requireWrite, true);
    assert.equal(h.writes[0].options.accountRead, h.before);
    assert.deepEqual(h.gold, [5005554]);
    assert.deepEqual(h.rubies, [8]);
});

test('too few rubies causes no exchange or gold update', async () => {
    const h = fixture(1, 2);
    h.run();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.gold, []);
    assert.deepEqual(h.alerts, [2]);
});

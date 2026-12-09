import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const main = readFileSync(new URL('../../pb_hooks/main.pb.js', import.meta.url), 'utf8');
const start = main.indexOf('// Guard against premature construction completion by observers');
const end = main.indexOf('}, "buildings");', start) + '}, "buildings");'.length;
assert.ok(start >= 0 && end > start);

function runGuard({ owner, actor, due, alreadyComplete = false }) {
    let handler;
    vm.runInNewContext(main.slice(start, end), {
        onRecordUpdateRequest(callback) { handler = callback; },
    });
    const deadline = Date.now() + (due ? -60_000 : 60_000);
    const oldData = { isConstructing: !alreadyComplete, constructionEndTime: deadline, hp: 88 };
    const incomingData = { ...oldData, isConstructing: true };
    const saved = { get(name) { return name === 'ownerId' ? owner : undefined; }, getString(name) { return name === 'data' ? JSON.stringify(oldData) : owner; } };
    const record = {
        id: 'road1',
        get(name) { return name === 'ownerId' ? owner : undefined; },
        getString(name) { return name === 'data' ? JSON.stringify(incomingData) : owner; },
        set(name, value) { if (name === 'data') Object.assign(incomingData, JSON.parse(value)); },
    };
    const app = {
        runInTransaction(callback) { return callback({ findRecordById() { return saved; } }); },
    };
    handler({
        app,
        auth: actor ? { id: actor } : null,
        record,
        requestInfo() { return { body: { isConstructing: false, data: incomingData } }; },
        next() {},
    });
    return incomingData;
}

test('owner can finish an expired road in persisted JSON', () => {
    assert.equal(runGuard({ owner: 'owner1', actor: 'owner1', due: true }).isConstructing, false);
});

test('authenticated observer can finish a road only after server deadline', () => {
    assert.equal(runGuard({ owner: 'owner1', actor: 'observer', due: true }).isConstructing, false);
    assert.equal(runGuard({ owner: 'owner1', actor: 'observer', due: false }).isConstructing, true);
    assert.equal(runGuard({ owner: 'owner1', actor: null, due: true }).isConstructing, true);
});

test('owner cannot finish road before server deadline', () => {
    assert.equal(runGuard({ owner: 'owner1', actor: 'owner1', due: false }).isConstructing, true);
});

test('stale JSON cannot reopen a completed road', () => {
    assert.equal(runGuard({ owner: 'owner1', actor: 'observer', due: true, alreadyComplete: true }).isConstructing, false);
});

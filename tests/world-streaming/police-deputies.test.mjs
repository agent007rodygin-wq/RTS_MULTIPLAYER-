import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const hook = new URL('../../pb_hooks/police_deputies.pb.js', import.meta.url);

function fixture(data = { sheriffId: 'sheriff', deputies: [] }, columns = {}) {
    let route;
    let saved = 0;
    const fields = { ...columns, data };
    const record = {
        getString(key) {
            return typeof fields[key] === 'string' ? fields[key] : JSON.stringify(fields[key] ?? null);
        },
        set(key, value) { fields[key] = JSON.parse(JSON.stringify(value)); },
    };
    const tx = {
        findRecordsByFilter(collection, filter, sort, limit, offset, params) {
            if (collection === 'elections') {
                assert.equal(params.id, 'police');
                return [record];
            }
            assert.equal(collection, 'users');
            return params.id === 'missing' ? [] : [{ id: params.id }];
        },
        save(value) { assert.equal(value, record); saved++; },
    };
    vm.runInNewContext(readFileSync(hook, 'utf8'), {
        routerAdd: (_method, _path, handler) => { route = handler; },
        $apis: { requireAuth() {}, bodyLimit() {} },
    });
    return {
        fields,
        get saved() { return saved; },
        command(action, uid, actor = 'sheriff') {
            return route({
                auth: { id: actor },
                app: { runInTransaction(callback) { callback(tx); } },
                requestInfo: () => ({ body: { action, uid } }),
                json: (status, body) => ({ status, ...JSON.parse(JSON.stringify(body)) }),
            });
        },
    };
}

test('appointing and removing deputies persist both representations across reloads', () => {
    const state = fixture({ sheriffId: 'sheriff', deputies: ['first'], candidates: { candidate: { votes: 1 } } });
    assert.deepEqual(state.command('add', 'second'), { status: 200, deputies: ['first', 'second'] });
    assert.deepEqual(state.fields.deputies, ['first', 'second']);
    assert.deepEqual(state.fields.data.deputies, ['first', 'second']);
    assert.equal(state.fields.data.candidates.candidate.votes, 1);

    const reloaded = fixture(state.fields.data, state.fields);
    assert.deepEqual(reloaded.command('remove', 'first'), { status: 200, deputies: ['second'] });
    assert.deepEqual(reloaded.fields.data.deputies, ['second']);
    assert.deepEqual(reloaded.fields.deputies, ['second']);
});

test('deputy commands are sheriff-only, retry-safe, and enforce the existing six-player limit', () => {
    const state = fixture({ sheriffId: 'sheriff', deputies: ['a', 'b', 'c', 'd', 'e', 'f'] });
    assert.equal(state.command('remove', 'a', 'outsider').status, 403);
    assert.equal(state.command('add', 'sheriff').status, 400);
    assert.equal(state.command('add', 'g').status, 409);
    assert.equal(state.command('add', 'a').status, 200);
    assert.equal(state.command('remove', 'g').status, 200);
    assert.equal(state.saved, 0);
    assert.equal(state.command('remove', 'f').status, 200);
    assert.equal(state.command('add', 'missing').status, 404);
    assert.equal(state.command('add', 'g').status, 200);
    assert.equal(state.saved, 2);
});

test('reads a legacy police record stored in the top-level fields', () => {
    const state = fixture({}, { sheriffId: 'sheriff', deputies: ['legacy'] });
    assert.deepEqual(state.command('add', 'new'), { status: 200, deputies: ['legacy', 'new'] });
});

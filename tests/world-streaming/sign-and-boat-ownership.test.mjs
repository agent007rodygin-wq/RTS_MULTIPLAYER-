import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function record(id, fields) {
    return { id, get: key => fields[key],
        getString: key => typeof fields[key] === 'object' ? JSON.stringify(fields[key]) : String(fields[key] ?? ''),
        set: (key, value) => { fields[key] = value; } };
}
function loadRoute(file, route, extras = {}) {
    let handler;
    runInNewContext(readFileSync(new URL('../../pb_hooks/' + file, import.meta.url), 'utf8'), {
        routerAdd(_method, path, callback) { if (path === route) handler = callback; },
        onRecordUpdateRequest() {}, cronAdd() {},
        $apis: { requireAuth() {}, bodyLimit() {} }, __hooks: '/hooks',
        BadRequestError: Error, ForbiddenError: Error, NotFoundError: Error, ...extras,
    });
    return (tx, auth, body) => handler({
        app: { runInTransaction: callback => callback(tx) },
        auth, requestInfo: () => ({ body }), json: (_status, result) => result,
    });
}

test('only the sign owner can save text that is visible to other players', () => {
    const route = loadRoute('building_sign.pb.js', '/api/basingse/building-sign');
    const sign = record('sign', { ownerId: 'owner', data: {} });
    const owner = record('owner', {});
    const visitor = record('visitor', {});
    const tx = { findRecordsByFilter: () => [sign], save() {} };
    route(tx, owner, { buildingId: 'sign', text: '  Первая строка\nВторая строка  ' });
    assert.throws(() => route(tx, visitor, { buildingId: 'sign', text: 'Подмена' }), /FORBIDDEN/);
    const view = route(tx, visitor, { buildingId: 'sign' });
    assert.equal(view.editable, false);
    assert.equal(view.text, 'Первая строка\nВторая строка');
});

test('boat sale credits the owner 70 percent exactly once', () => {
    const owner = record('owner', { gold: 200, data: {} });
    const visitor = record('visitor', {});
    let boat = record('boat', {});
    let receipt;
    const route = loadRoute('fishing_boat_navigation.pb.js', '/api/basingse/fishing-boats/sell', {
        Record: function () { return record('receipt', {}); },
        require(path) {
            if (path.endsWith('fishing_boat_world.cjs')) return { jsonField: (row, key) => row.get(key) };
            if (path.endsWith('fishing_boat_domain.cjs')) return { boatRules: { price: 1_000_000 } };
            if (path.endsWith('economy_audit.js')) return { saveAccount() {} };
            throw new Error(path);
        },
    });
    const tx = {
        findRecordsByFilter(collection, _filter, _sort, _limit, _offset, params) {
            if (params.ownerId !== owner.id) return [];
            if (collection === 'fishing_boats') return boat ? [boat] : [];
            return receipt?.get('requestId') === params.requestId ? [receipt] : [];
        },
        findRecordById: () => owner, findCollectionByNameOrId: () => 'receipts',
        delete() { boat = null; }, save(row) { receipt = row; },
    };
    const request = { boatId: 'boat', requestId: 'sale-request-123456' };
    assert.throws(() => route(tx, visitor, request), /FORBIDDEN/);
    assert.equal(route(tx, owner, request).coins, 700_000);
    assert.equal(route(tx, owner, request).coins, 700_000);
    assert.equal(boat, null);
    assert.equal(owner.get('gold'), 700_200);
    assert.throws(() => route(tx, owner, { ...request, requestId: 'second-sale-request' }), /FORBIDDEN/);
});

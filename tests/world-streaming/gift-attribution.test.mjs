import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import gifts from '../../pb_hooks/gift_attribution.cjs';

test('same-type gifts keep separate donors in receipt order', () => {
    const account = { unrelated: 1 };
    gifts.add(account, 99, 'First');
    gifts.add(account, 99, 'Second');
    assert.equal(gifts.take(account, 99), 'First');
    assert.equal(gifts.take(account, 99), 'Second');
    assert.equal(gifts.take(account, 99), undefined);
    assert.deepEqual(account, { unrelated: 1 });
});

test('returning a placed gift to inventory preserves the original donor', () => {
    const account = {};
    gifts.add(account, 99, 'A');
    const donor = gifts.take(account, 99);
    gifts.add(account, 99, donor);
    assert.equal(gifts.take(account, 99), 'A');
    gifts.add(account, 99, undefined);
    assert.equal(gifts.take(account, 99), undefined);
});

test('placement consumes an item and ignores a client-supplied attribution', () => {
    const account = {};
    gifts.add(account, 99, 'Real donor');
    const building = { giftSenderName: 'Client claim', fromGiftInventory: true };
    const inventory = { 99: 2 };
    gifts.place(account, inventory, 99, building);
    assert.deepEqual(building, { giftSenderName: 'Real donor' });
    assert.deepEqual(inventory, { 99: 1 });
    gifts.place(account, inventory, 99, building);
    assert.deepEqual(building, {});
    assert.throws(() => gifts.place(account, inventory, 99, building), /GIFT_NOT_IN_INVENTORY/);
});

test('the building create hook commits gift consumption only with an accepted placement', () => {
    const root = fileURLToPath(new URL('../../pb_hooks/', import.meta.url));
    const source = readFileSync(root + 'main.pb.js', 'utf8');
    const handler = source.slice(source.indexOf('// Serialize multi-cell placement and inventory-gift'), source.indexOf('onRecordUpdateRequest(function (e) {', source.indexOf('// Serialize multi-cell placement and inventory-gift')));
    let hook;
    const nodeRequire = createRequire(import.meta.url);
    const load = id => id.endsWith('/bridge_tiles.cjs') ? { axis: () => false }
        : id.endsWith('/gift_server_utils.js') ? { GIFT_BUILDING_CATALOG: {185: { rubyPrice: 60 }} }
        : nodeRequire(id);
    runInNewContext(handler, { __hooks: root, require: load, onRecordCreateRequest: callback => { hook = callback; } });
    const state = { inventory: { 185: 1 }, data: {} };
    gifts.add(state.data, '185', 'Donor');
    const placed = { ownerId: 'player', buildingId: 185, data: { fromGiftInventory: true } };
    const recordFor = fields => ({
        get: key => fields[key],
        getString: key => JSON.stringify(fields[key]),
        set: (key, value) => { fields[key] = JSON.parse(value); },
    });
    const txFor = account => ({ findRecordById: () => recordFor(account), save() {} });
    const app = { runInTransaction(callback) {
        const draft = structuredClone(state);
        callback(txFor(draft));
        Object.assign(state, draft);
    } };
    const event = { app, auth: { id: 'player', collection: () => ({ name: 'users' }) },
        record: recordFor(placed), next: () => { throw Error('occupied tile'); } };
    assert.throws(() => hook(event), /occupied tile/);
    assert.equal(state.inventory[185], 1);
    assert.deepEqual(state.data.giftSenders[185], ['Donor']);
    placed.data = { fromGiftInventory: true };
    event.next = () => {};
    hook(event);
    assert.equal(state.inventory[185], 0);
    assert.equal(placed.data.giftSenderName, 'Donor');
    assert.equal(placed.data.fromGiftInventory, undefined);
});

test('a donor-only update reaches the map and the open building details', () => {
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    const mapComparison = app.match(/if \((a\.buildingId !== b\.buildingId[\s\S]+?)\) \{\s*same = false;\s*structuralChanged = true;/)[1];
    const cardComparison = app.match(/const hasChanged = (buildingIdChanged \|\|\s*!Object\.is\(latest\.x[\s\S]+?);/)[1];
    const before = { buildingId: 66101 };
    const after = { ...before, giftSenderName: 'Борис Бурда' };
    assert.equal(runInNewContext(mapComparison, {
        a: before, b: after, isWorkStateChange: false, areShallowObjectsEqual: Object.is,
    }), true);
    assert.equal(runInNewContext(cardComparison, {
        buildingIdChanged: false, latest: after, selectedBuilding: { building: before },
    }), true);
});

test('building details show the donor below the owner only when attribution exists', () => {
    const modal = readFileSync(new URL('../../src/components/game/SelectedBuildingModal.tsx', import.meta.url), 'utf8');
    const owner = modal.indexOf('t("Владелец:")');
    const donor = modal.indexOf('!!building.giftSenderName &&');
    assert.ok(owner !== -1 && donor > owner);
});

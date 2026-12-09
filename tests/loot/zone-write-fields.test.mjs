import assert from 'node:assert/strict';
import test from 'node:test';
import { addZoneWriteFields } from '../../src/game/loot/zoneWriteFields.js';

test('dropped item writes zoneId only inside data for the live PocketBase schema', () => {
    const payload = { itemId: 10035, data: { amount: 2 }, x: 427, y: 163, zoneId: 'stale' };
    addZoneWriteFields('dropped_items', payload, { x: 427, y: 163 }, 200);

    assert.equal(payload.zoneId, undefined);
    assert.equal(payload.data.zoneId, '2_0');
    assert.equal(payload.data.amount, 2);
});

test('building and map resource writes keep their top-level zoneId columns', () => {
    for (const collection of ['buildings', 'map_resources']) {
        const payload = { data: {}, x: 427, y: 163 };
        addZoneWriteFields(collection, payload, { x: 427, y: 163 }, 200);
        assert.equal(payload.zoneId, '2_0');
        assert.equal(payload.data.zoneId, '2_0');
    }
});

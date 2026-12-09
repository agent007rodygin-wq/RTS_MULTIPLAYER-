import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeterministicLootId, buildRandomLootId } from '../src/game/loot/deterministicLootId.js';

test('deterministic loot IDs always match PocketBase 15-char id and <=30 char gameId constraints', () => {
    const id1 = buildDeterministicLootId('1795714858401_abc:2026-11-26T18:00:00.000Z', 999, 0);
    const id2 = buildDeterministicLootId('1795714858401_abc:2026-11-26T18:00:00.000Z', 999, 0);
    const id3 = buildDeterministicLootId('1795714858401_abc:2026-11-26T18:00:00.000Z', 999, 1);
    const id4 = buildDeterministicLootId('1795714858401_abc:2026-11-26T18:00:00.000Z', 10051, 0);

    for (const id of [id1, id2, id3, id4, buildRandomLootId()]) {
        assert.match(id, /^[a-z0-9]{15}$/, `Invalid ID format: ${id}`);
        assert.ok(id.length <= 30, `Exceeds gameId max 30: ${id}`);
    }
    assert.equal(id1, id2);
    assert.notEqual(id1, id3);
    assert.notEqual(id1, id4);
});

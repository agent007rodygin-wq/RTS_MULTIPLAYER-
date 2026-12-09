import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruneMonsterCaches } from '../../src/game/monsters/pruneMonsterCaches.js';

test('inactive monster animation and AI entries expire while active IDs survive', () => {
    const seen = new Map([['active', 180_000], ['old', 1]]);
    const direction = new Map([['active', { dx: 1, dy: 0 }], ['old', { dx: 0, dy: 1 }]]);
    const positions = new Map([[42, { x: 5, y: 5 }]]);
    pruneMonsterCaches(seen, [direction, positions], 180_000, 120_000);
    assert.equal(direction.has('active'), true);
    assert.equal(direction.has('old'), false);
    assert.equal(seen.has('old'), false);
    assert.equal(positions.has(42), true, 'an entry created before a merge gets a full grace period');
    assert.equal(seen.get('42'), 180_000);

    pruneMonsterCaches(seen, [direction, positions], 310_001, 120_000);
    assert.equal(positions.has(42), false);
    assert.equal(seen.has('42'), false);
});

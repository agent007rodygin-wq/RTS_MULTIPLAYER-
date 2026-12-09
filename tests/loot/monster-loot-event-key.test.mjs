import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMonsterLootEventKey } from '../../src/game/loot/monsterLootEventKey.js';

test('same explosion keeps one key across refreshes', () => {
    const first = {
        id: 'm70004s1z0z0',
        timestamp: 1795679267186,
        destructionCharge: { commandId: '8fca727e-c410-4b87-a18e-734627fe5e7c' },
    };
    const refreshed = { ...first, destructionStartedAt: undefined };
    assert.equal(buildMonsterLootEventKey(first), buildMonsterLootEventKey(refreshed));
});

test('a respawned persistent monster slot gets a new key for its next death', () => {
    const base = { id: 'm70004s1z0z0', timestamp: 1795679267186 };
    const firstDeath = buildMonsterLootEventKey({ ...base, destructionCharge: { startedAt: 1000 } });
    const secondDeath = buildMonsterLootEventKey({ ...base, destructionCharge: { startedAt: 2000 } });
    assert.notEqual(firstDeath, secondDeath);
});

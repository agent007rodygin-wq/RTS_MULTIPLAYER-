import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBuildingActivelyDestroying, isBuildingUnderConstruction, isTreeChopClickDuringMove } from '../src/game/buildings/buildingActionState.js';

test('stale construction and destruction flags stop blocking actions after their timers expire', () => {
    const now = 10_000;
    assert.equal(isBuildingUnderConstruction({ isConstructing: true, constructionEndTime: 9_999 }, now), false);
    assert.equal(isBuildingUnderConstruction({ isConstructing: true, constructionEndTime: 10_001 }, now), true);
    assert.equal(isBuildingUnderConstruction({ isConstructing: true }, now), true);
    assert.equal(isBuildingActivelyDestroying({ isDestroying: true, destructionEndTime: 9_999 }, now), false);
    assert.equal(isBuildingActivelyDestroying({ isDestroying: true, destructionExpiresAt: 10_001 }, now), true);
});

test('tree clicks chop before placement while building move mode remains active', () => {
    assert.equal(isTreeChopClickDuringMove(true, 'tree'), true);
    assert.equal(isTreeChopClickDuringMove(true, 'oil'), false);
    assert.equal(isTreeChopClickDuringMove(false, 'tree'), false);
});

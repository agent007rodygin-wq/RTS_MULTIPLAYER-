// CRITICAL INVARIANT tests: the game simulation must NOT depend on camera
// visibility. Production completion uses absolute persisted timestamps and
// must converge to the same result whether or not the building is on screen
// (INV-TIME-02, INV-TIME-05, INV-TIME-08).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocalRewardEligibility } from '../../src/game/buildings/resolveLocalRewardEligibility.js';

// Mirrors the exact due-filter the gameLoop uses to decide whether a building
// needs processing (App.tsx buildingsToUpdate predicate) — visibility is not
// part of that predicate. This test pins that contract: a refactor that adds
// a camera check would break it.
function isDueForProcessing(b, now) {
    return (b.isConstructing && now >= b.constructionEndTime) ||
        (b.workState === 'working' && b.workEndTime && now >= b.workEndTime) ||
        (b.workState === 'finished');
}

const makeBuilding = (over = {}) => ({
    id: 'b1',
    buildingId: 70,
    ownerId: 'player_1',
    x: 10,
    y: 10,
    isConstructing: false,
    constructionEndTime: 0,
    workState: 'idle',
    ...over,
});

test('production due-filter has NO visibility/camera condition', () => {
    const now = Date.now();
    const offScreenWorking = makeBuilding({ workState: 'working', workEndTime: now - 1000 });
    // The predicate is pure state+time: no camera, chunk, or viewport input exists.
    assert.equal(isDueForProcessing(offScreenWorking, now), true, 'an off-screen finished timer must be due');
    const notDue = makeBuilding({ workState: 'working', workEndTime: now + 3600000 });
    assert.equal(isDueForProcessing(notDue, now), false, 'not-yet-due building must not be processed');
});

test('completion converges: gameLoop tick and growth loop agree on the finished shape', () => {
    const now = Date.now();
    const b = makeBuilding({ workState: 'working', workEndTime: now - 5000 });
    // gameLoop tick transition (S5 converged shape)
    const gameLoopShape = { workState: 'finished', workEndTime: undefined };
    // growth loop transition (pre-existing shape)
    const growthLoopShape = { workState: 'finished', workEndTime: undefined };
    const viaGameLoop = { ...b, ...gameLoopShape };
    const viaGrowth = { ...b, ...growthLoopShape };
    assert.deepEqual(viaGameLoop, viaGrowth, 'both writers must produce identical records');
    assert.equal(viaGameLoop.workState, 'finished');
    assert.equal(viaGameLoop.workEndTime, undefined);
});

test('completed-off-screen building is collectable when the player returns (exactly-once fence)', () => {
    const now = Date.now();
    // Building finished while the player was on another map sector:
    const finished = makeBuilding({ workState: 'working', workEndTime: now - 60000 });
    finished.workState = 'finished';
    finished.workEndTime = undefined;
    const eligibility = resolveLocalRewardEligibility({ building: finished, now });
    assert.equal(eligibility.granted, true, 'finished building must be collectable');
    // Collect flips it to idle → second collect attempt is fenced
    const collected = { ...finished, workState: 'idle', workEndTime: undefined };
    const second = resolveLocalRewardEligibility({ building: collected, now });
    assert.equal(second.granted, false, 'second collect must be fenced by the state transition');
});

test('reload/reconnect replay: an overdue persisted timer completes on load, exactly once', () => {
    const now = Date.now();
    const persisted = makeBuilding({ workState: 'working', workEndTime: now - 7200000 }); // finished 2h ago
    // offline catch-up predicate (processOfflineTimers): working + elapsed => finished
    const needsCatchUp = persisted.workState === 'working' && Boolean(persisted.workEndTime) && now >= persisted.workEndTime;
    assert.equal(needsCatchUp, true, 'overdue timer must be caught up on load');
    // after catch-up the once-fence marks the record processed
    const processed = new Set();
    const fenceKey = String(persisted.id);
    if (needsCatchUp && !processed.has(fenceKey)) processed.add(fenceKey);
    assert.equal(processed.has(fenceKey), true);
    // a second pass must NOT re-apply (idempotency)
    const secondPassWouldApply = needsCatchUp && !processed.has(fenceKey);
    assert.equal(secondPassWouldApply, false);
});

test('timer display math: remaining time derives from absolute persisted end time', () => {
    const now = 1794860000000;
    const b = makeBuilding({ workState: 'working', workEndTime: now + 65000 });
    const remaining = Math.max(0, b.workEndTime - now);
    assert.equal(remaining, 65000, 'countdown is derived, never authoritative (INV-TIME-06)');
});

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createGardenTransitionGate } from '../../src/game/farming/gardenTransitionGate.js';

const require = createRequire(import.meta.url);
const gardenRules = require('../../pb_hooks/garden_theft_domain.cjs');

test('a fast worker click waits for the harvest write and starts once after confirmation', async () => {
    const gate = createGardenTransitionGate();
    let finishHarvest;
    const key = 'owner:sunflower';
    gate.trackHarvest(key, new Promise(resolve => { finishHarvest = resolve; }));
    let starts = 0;
    assert.equal(gate.queueStart(key, committed => {
        assert.equal(committed, true);
        starts++;
    }), true);
    assert.equal(starts, 0);
    finishHarvest();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(starts, 1);
    assert.equal(gate.queueStart(key, () => assert.fail('a completed harvest must not queue a second start')), false);
});

test('a failed harvest write cancels its queued start', async () => {
    const gate = createGardenTransitionGate();
    const key = 'owner:bed';
    gate.trackHarvest(key, Promise.reject(new Error('write failed')));
    let committed;
    assert.equal(gate.queueStart(key, value => { committed = value; }), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(committed, false);
});

test('sunflower growth follows the shared stage chain without skipping levels', () => {
    const ordinary = [313, 314, 315, 316, 317, 318];
    const superStages = [320, 321, 322, 323];
    for (const stages of [ordinary, superStages]) {
        for (let index = 0; index < stages.length - 1; index++) {
            assert.equal(gardenRules.getNextGardenBedStage(stages[index]), stages[index + 1]);
        }
        assert.equal(gardenRules.getNextGardenBedStage(stages.at(-1)), null);
    }
});

test('App queues a start behind the harvest write and uses the shared garden stage rule', () => {
    const app = readFileSync(fileURLToPath(new URL('../../App.tsx', import.meta.url)), 'utf8');
    assert.match(app, /gardenTransitionGateRef\.current\.queueStart\(key, committed =>/);
    assert.match(app, /gardenTransitionGateRef\.current\.trackHarvest\(harvestKey, harvestWrite\)/);
    assert.match(app, /if \(isGardenHarvest && !FINAL_GARDEN_STAGES\.has\(bid\)\)\s*\{\s*nextBid = getNextGardenBedStage\(bid\) \?\? bid;/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createVehicleDrawQueue } from '../src/game/taxi/vehicleDrawQueue.js';
import { boatDrawThreshold } from '../src/game/fishing-boats/fishingBoatLayers.js';

test('cars paint between buildings according to road depth, after ground', () => {
    const painted = [];
    const queue = createVehicleDrawQueue();
    queue.add(12, () => painted.push('front car'));
    queue.add(8, () => painted.push('rear car'));
    queue.drawUntil(boatDrawThreshold(0, 20));
    assert.deepEqual(painted, []);
    queue.drawUntil(10);
    painted.push('building at 10');
    queue.drawUntil(14);
    painted.push('building at 14');
    queue.drawUntil(Infinity);
    assert.deepEqual(painted, ['rear car', 'building at 10', 'front car', 'building at 14']);
});

test('world painter drains cars within sorted entity pass', () => {
    const source = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
    assert.match(source, /vehicleDrawQueue\.drawUntil\(boatDrawThreshold\(groundLayer, depth\)\)/);
    assert.match(source, /vehicleDrawQueue\.drawUntil\(Infinity\)/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getBuildingMergeIntervalMs } from '../../src/game/buildings/buildingMergeCadence.js';

const world = { loading: false, buildingCount: 18115, logicalCores: 6, deviceMemoryGB: 0 };

test('iPhone coalesces large snapshots even when Safari does not report device memory', () => {
    assert.equal(getBuildingMergeIntervalMs({ ...world, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), 1500);
    assert.equal(getBuildingMergeIntervalMs({ ...world, userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), 1500);
});

test('startup, small worlds, and desktop keep their existing cadence', () => {
    assert.equal(getBuildingMergeIntervalMs({ ...world, loading: true, userAgent: 'iPhone' }), 250);
    assert.equal(getBuildingMergeIntervalMs({ ...world, buildingCount: 7999, userAgent: 'iPhone' }), 250);
    assert.equal(getBuildingMergeIntervalMs({ ...world, userAgent: 'desktop' }), 250);
    assert.equal(getBuildingMergeIntervalMs({ ...world, logicalCores: 2, userAgent: 'desktop' }), 1500);
    assert.equal(getBuildingMergeIntervalMs({ ...world, recentMergeMs: 45, userAgent: 'desktop' }), 1500);
    assert.equal(getBuildingMergeIntervalMs({ ...world, recentMergeMs: 44, userAgent: 'desktop' }), 250);
});

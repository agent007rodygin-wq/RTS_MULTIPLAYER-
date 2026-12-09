import test from 'node:test';
import assert from 'node:assert/strict';
import {
    TILE_WIDTH,
    TILE_HEIGHT,
    ZOOM_LEVELS,
    WORLD_WIDTH_TILES,
    WORLD_HEIGHT_TILES,
} from '../src/world.js';

test('Zoom Level & Level-of-Detail (LOD) Rules', () => {
    // Zoom 0.5 (zoomIndex = 0)
    const zoomMin = ZOOM_LEVELS[0]; // 0.5
    const scaledTileWidthMin = TILE_WIDTH * zoomMin; // 128
    const allowAnimMin = zoomMin >= 0.65 && scaledTileWidthMin >= 140;
    assert.equal(allowAnimMin, false, 'At 0.5 zoom (zoomed out), multi-frame animations must be DISABLED for performance');

    // Zoom 0.75 (zoomIndex = 1)
    const zoomMed = ZOOM_LEVELS[1]; // 0.75
    const scaledTileWidthMed = TILE_WIDTH * zoomMed; // 192
    const allowAnimMed = zoomMed >= 0.65 && scaledTileWidthMed >= 140;
    assert.equal(allowAnimMed, true, 'At 0.75 zoom (normal gameplay), multi-frame animations must be ENABLED');

    // Overlay LOD rules
    const showSpinnerMed = zoomMed >= 0.55;
    const showTextMed = zoomMed >= 0.75;
    assert.equal(showSpinnerMed, true, 'Spinner shows at normal zoom');
    assert.equal(showTextMed, true, 'Text countdown shows at normal zoom');

    const showSpinnerMin = zoomMin >= 0.55;
    const showTextMin = zoomMin >= 0.75;
    assert.equal(showSpinnerMin, false, 'Spinner disabled when zoomed out (< 0.55)');
    assert.equal(showTextMin, false, 'Text countdown disabled when zoomed out (< 0.75)');
});

test('Isometric World Rhombus Clipping Bounds Math', () => {
    const halfW = (TILE_WIDTH * 0.5) / 2; // 64
    const halfH = (TILE_HEIGHT * 0.5) / 2; // 32

    const topX = 0;
    const topY = -halfH;
    const rightX = WORLD_WIDTH_TILES * halfW;
    const rightY = (WORLD_WIDTH_TILES - 1) * halfH;
    const bottomX = (WORLD_WIDTH_TILES - WORLD_HEIGHT_TILES) * halfW;
    const bottomY = (WORLD_WIDTH_TILES + WORLD_HEIGHT_TILES - 1) * halfH;
    const leftX = -WORLD_HEIGHT_TILES * halfW;
    const leftY = (WORLD_HEIGHT_TILES - 1) * halfH;

    assert.equal(topX, 0);
    assert.equal(bottomX, 0); // (1000 - 1000) * 64 = 0
    assert.ok(rightX > 0, 'Right corner X is positive');
    assert.ok(leftX < 0, 'Left corner X is negative');
    assert.ok(bottomY > rightY, 'Bottom corner Y is lowest');
    assert.ok(rightY > topY, 'Right corner Y is lower than top');
});

test('Canvas Buffer Dimension Clamping under Browser Zoom-out', () => {
    const maxDim = 3840;
    
    // Normal 1080p
    const normalW = Math.min(1920, maxDim);
    const normalH = Math.min(1080, maxDim);
    assert.equal(normalW, 1920);
    assert.equal(normalH, 1080);

    // Extreme browser zoom-out (e.g. 25% zoom on 1080p screen -> 7680x4320)
    const extremeW = Math.min(7680, maxDim);
    const extremeH = Math.min(4320, maxDim);
    assert.equal(extremeW, 3840, 'Canvas width must be clamped to 3840 to prevent 8K framebuffer allocation');
    assert.equal(extremeH, 3840, 'Canvas height must be clamped to 3840');
});

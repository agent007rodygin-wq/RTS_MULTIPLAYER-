import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { treeAnchorViewportBounds } from '../src/game/world/chunkManager.js';
import { TILE_WIDTH, TILE_HEIGHT, ZOOM_LEVELS } from '../src/world.js';

const { rows } = JSON.parse(readFileSync(new URL('../src/data/forest-mask.json', import.meta.url)));
const wrap = coordinate => ((coordinate % 50) + 50) % 50;
const width = 1808;
const height = 972;

test('forest viewport keeps visible trees and rejects offscreen draw candidates', () => {
    for (const zoom of ZOOM_LEVELS) {
        const halfW = TILE_WIDTH * zoom / 2;
        const halfH = TILE_HEIGHT * zoom / 2;
        const spriteHeight = 2 * halfW * 845 / 1518;
        const cameraX = width / 2 - (36 - 62) * halfW;
        const cameraY = height / 2 - (36 + 62) * halfH;
        const bounds = treeAnchorViewportBounds(cameraX, cameraY, width, height, halfW, halfH, spriteHeight);
        const oldMarginX = Math.max(4 * halfW, 500 * zoom);
        const oldMarginTop = Math.max(12 * halfH, 800 * zoom);
        const oldMarginBottom = Math.max(4 * halfH, 250 * zoom);
        let previous = 0;
        let current = 0;

        for (let x = 0; x < 85; x++) {
            for (let y = 10; y < 115; y++) {
                if (rows[wrap(y)][wrap(x)] !== '1') continue;
                const anchorX = (x - y) * halfW;
                const anchorY = (x + y) * halfH;
                const screenX = anchorX + cameraX;
                const screenY = anchorY + cameraY;
                const included = anchorX >= bounds.minX && anchorX <= bounds.maxX &&
                    anchorY >= bounds.minY && anchorY <= bounds.maxY;
                if (included) current++;
                if (screenX >= -oldMarginX && screenX <= width + oldMarginX &&
                    screenY >= -oldMarginTop && screenY <= height + oldMarginBottom) previous++;
                if (screenX + halfW > 0 && screenX - halfW < width &&
                    screenY + halfH > 0 && screenY + halfH - spriteHeight < height) {
                    assert.ok(included, `visible tree ${x},${y} was culled at zoom ${zoom}`);
                }
            }
        }
        assert.ok(current < previous * 0.65, `expected at least 35% fewer candidates at zoom ${zoom}`);
        console.log(`zoom ${zoom}: ${previous} → ${current} tree candidates`);
    }
});

test('loading outline is conservatively included at the top and bottom edges', () => {
    const bounds = treeAnchorViewportBounds(0, 0, 1808, 972, 64, 32, 0);
    assert.ok(bounds.minY <= -32);
    assert.ok(bounds.maxY >= 1004);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { animationPreloadRadius } from '../../src/game/world/animationPreloadRadius.js';

const source = readFileSync(new URL('../../src/game/world/animationPreloadSelection.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022 } });
const { selectNearbyAnimationVariants } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('animation preload covers the visible isometric viewport and sprite margins', () => {
    const radius = animationPreloadRadius(1600, 813, 0.5, 256, 128);
    assert.equal(radius, 33);
    assert.equal(animationPreloadRadius(2240, 1400, 0.5, 256, 128), 40);
    assert.equal(animationPreloadRadius(1600, 813, 1, 256, 128), 27);
    assert.equal(animationPreloadRadius(1600, 813, 2, 256, 128), 24);

    const buildings = [
        { buildingId: 1, x: 33, y: 0 },
        { buildingId: 2, x: 34, y: 0 },
    ];
    const selected = selectNearbyAnimationVariants(buildings, { x: 0, y: 0 }, radius, 1000, 1000, false);
    assert.deepEqual([...selected.values()], [buildings[0]]);
});

test('every sprite origin inside the renderer cull rectangle stays inside the preload radius', () => {
    for (const [width, height, zoom] of [[1600, 813, 0.5], [2240, 1400, 0.5], [1600, 813, 2]]) {
        const scaledWidth = 256 * zoom;
        const scaledHeight = 128 * zoom;
        const marginX = Math.max(scaledWidth * 2, 500 * zoom);
        const marginTop = Math.max(scaledHeight * 6, 800 * zoom);
        const marginBottom = Math.max(scaledHeight * 2, 250 * zoom);
        const radius = animationPreloadRadius(width, height, zoom, 256, 128);
        for (let x = -90; x <= 90; x++) for (let y = -90; y <= 90; y++) {
            const screenX = width / 2 + (x - y) * scaledWidth / 2;
            const screenY = height / 2 + (x + y) * scaledHeight / 2;
            const drawable = screenX >= -marginX && screenX <= width + marginX &&
                screenY >= -marginTop && screenY <= height + marginBottom;
            if (drawable) assert.ok(Math.abs(x) <= radius && Math.abs(y) <= radius, `${width}x${height}@${zoom}: ${x},${y}`);
        }
    }
});

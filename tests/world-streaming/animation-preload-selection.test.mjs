import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/world/animationPreloadSelection.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022 } });
const { selectNearbyAnimationVariants } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('animation preloads keep nearby variants and skip remote sector buildings', () => {
    const buildings = [
        { buildingId: 1, x: 50, y: 50, workState: 'idle' },
        { buildingId: 1, x: 51, y: 50, workState: 'idle' },
        { buildingId: 1, x: 51, y: 51, workState: 'working', workEndTime: 100 },
        { buildingId: 2, x: 180, y: 180, workState: 'idle' },
    ];
    const variants = selectNearbyAnimationVariants(buildings, { x: 50, y: 50 }, 74, 1000, 1000, false);
    assert.deepEqual([...variants.keys()], ['1:idle', '1:work']);
    assert.equal(variants.get('1:idle'), buildings[0]);
});

test('animation preloads include buildings across a wrapped world boundary', () => {
    const edge = { buildingId: 7, x: 2, y: 997, workState: 'idle' };
    assert.deepEqual([...selectNearbyAnimationVariants([edge], { x: 995, y: 3 }, 20, 1000, 1000, true).keys()], ['7:idle']);
    assert.equal(selectNearbyAnimationVariants([edge], { x: 995, y: 3 }, 20, 1000, 1000, false).size, 0);
});

test('animation preloads queue nearest variants first even when server records arrive out of order', () => {
    const buildings = [
        { buildingId: 1, x: 30, y: 30, workState: 'idle' },
        { buildingId: 2, x: 12, y: 10, workState: 'idle' },
        { buildingId: 1, x: 11, y: 10, workState: 'idle' },
        { buildingId: 3, x: 20, y: 20, workState: 'idle' },
    ];
    const variants = selectNearbyAnimationVariants(buildings, { x: 10, y: 10 }, 30, 1000, 1000, false);
    assert.deepEqual([...variants.keys()], ['1:idle', '2:idle', '3:idle']);
    assert.equal(variants.get('1:idle'), buildings[2]);
});

test('wrapped world distance also controls preload priority', () => {
    const buildings = [
        { buildingId: 1, x: 970, y: 970, workState: 'idle' },
        { buildingId: 2, x: 1, y: 998, workState: 'idle' },
    ];
    const variants = selectNearbyAnimationVariants(buildings, { x: 999, y: 999 }, 40, 1000, 1000, true);
    assert.deepEqual([...variants.keys()], ['2:idle', '1:idle']);
});

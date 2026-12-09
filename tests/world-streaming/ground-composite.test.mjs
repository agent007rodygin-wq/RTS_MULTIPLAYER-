import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/world/groundChunkCache.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
});
const { GroundSubChunkCache } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const entry = (key, sx, sy) => ({ key, sx, sy, originX: sx * 400, originY: sy * 300, canvas: { key } });

test('ground compositing reuses a covered view and repaints changed or newly exposed entries in depth order', () => {
    const originalDocument = globalThis.document;
    const surface = { width: 300, height: 150 };
    const layers = [];
    const resets = [];
    const output = [];
    globalThis.document = { createElement: () => Object.assign(surface, {
        getContext: () => ({
            canvas: surface,
            clearRect: (...args) => resets.push(args),
            drawImage: (...args) => layers.push(args),
        }),
    }) };
    const map = { drawImage: (...args) => output.push(args) };
    const cache = new GroundSubChunkCache();
    const road = entry('road', 0, 0);
    const rail = entry('rail', 1, 0);
    const river = entry('river', 0, 2);
    try {
        cache.draw(map, [river, road, rail], 0.8, 100, 100, 1600, 900);
        assert.deepEqual(layers.map(([canvas]) => canvas.key), ['road', 'rail', 'river']);
        assert.deepEqual(output.at(-1), [surface, -120, -120]);

        cache.draw(map, [rail, river, road], 0.8, 110, 122, 1600, 900);
        assert.equal(layers.length, 3);
        assert.deepEqual(output.at(-1), [surface, -120, -120]);

        const replacedRail = entry('new rail', 1, 0);
        cache.draw(map, [road, replacedRail, river], 0.8, 110, 122, 1600, 900);
        assert.deepEqual(layers.slice(-3).map(([canvas]) => canvas.key), ['road', 'new rail', 'river']);
        assert.equal(resets.length, 1);

        cache.draw(map, [road, replacedRail, river], 0.8, 410, 122, 1600, 900);
        assert.deepEqual(output.at(-1), [surface, 190, -98]);
        assert.equal(resets.length, 2);

        cache.draw(map, [road, replacedRail, river], 0.6, 410, 122, 1600, 900);
        assert.equal(resets.length, 3);

        cache.draw(map, [river, road, rail], 0.6, 410, 122, 3840, 2160);
        assert.deepEqual(output.slice(-3), [
            [road.canvas, 0, 0], [rail.canvas, 400, 0], [river.canvas, 0, 600],
        ]);
    } finally {
        globalThis.document = originalDocument;
    }
});

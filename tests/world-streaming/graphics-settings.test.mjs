import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

async function loadTsModule(relativePath) {
    const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

const gs = await loadTsModule('../../src/game/settings/graphicsSettings.ts');
const taxi = await loadTsModule('../../src/game/taxi/taxiService.ts');
const gcc = await loadTsModule('../../src/game/world/groundChunkCache.ts');

test('graphicsSettings presets cover Weak PC, Medium PC, Ultra PC and custom toggles', () => {
    const low = gs.getGraphicsPresetSettings('low');
    assert.equal(low.preset, 'low');
    assert.equal(low.animationsEnabled, false);
    assert.equal(low.shadowsEnabled, false);
    assert.equal(low.uiBlurEnabled, false);
    assert.equal(low.effectsEnabled, false);
    assert.equal(low.reducedTextures, true);
    assert.equal(low.mapTimersMode, 'minimal');
    assert.equal(low.nameplatesEnabled, false);
    assert.equal(low.renderScale, 0.5);
    assert.equal(low.showForeignWorkTimers, false);
    assert.equal(low.showForeignProductionAnimations, false);
    assert.equal(low.showForeignProductionCoins, true);

    const med = gs.getGraphicsPresetSettings('medium');
    assert.equal(med.preset, 'medium');
    assert.equal(med.animationsEnabled, true);
    assert.equal(med.uiBlurEnabled, false);
    assert.equal(med.mapTimersMode, 'capped');
    assert.equal(med.nameplatesEnabled, true);
    assert.equal(med.renderScale, 1);

    const ultra = gs.getGraphicsPresetSettings('ultra');
    assert.equal(ultra.preset, 'ultra');
    assert.equal(ultra.uiBlurEnabled, true);
    assert.equal(ultra.reducedTextures, false);
    assert.equal(ultra.mapTimersMode, 'full');
    assert.equal(ultra.nameplatesEnabled, true);
    assert.equal(ultra.renderScale, 1);

    const custom = gs.applyGraphicsSettingToggle(med, 'shadowsEnabled', false);
    assert.equal(custom.preset, 'custom');
    assert.equal(custom.shadowsEnabled, false);

    const restored = gs.applyGraphicsSettingToggle(custom, 'shadowsEnabled', true);
    assert.equal(restored.preset, 'medium');
});

test('graphicsSettings normalize handles legacy "high" preset and invalid fields safely', () => {
    const fallback = gs.normalizeGraphicsSettings(null);
    assert.equal(fallback.preset, 'medium');

    const legacyHigh = gs.normalizeGraphicsSettings({ preset: 'high' });
    assert.equal(legacyHigh.preset, 'medium');

    const presetOnly = gs.normalizeGraphicsSettings({ preset: 'low' });
    assert.equal(presetOnly.preset, 'low');
    assert.equal(presetOnly.renderScale, 0.5);

    const partial = gs.normalizeGraphicsSettings({ preset: 'custom', uiBlurEnabled: true, mapTimersMode: 'invalid', renderScale: 2 });
    assert.equal(partial.uiBlurEnabled, true);
    assert.equal(partial.mapTimersMode, 'capped');
    assert.equal(partial.renderScale, 1);
});

test('saved Weak PC upgrades while a custom render scale survives reload', () => {
    const low = gs.getGraphicsPresetSettings('low');
    const previous = { ...low, renderScale: 0.75, showForeignProductionAnimations: true, showForeignWorkTimers: true };
    assert.deepEqual(gs.normalizeGraphicsSettings(previous), low);
    const custom = gs.applyGraphicsSettingToggle(low, 'renderScale', 0.75);
    assert.equal(custom.preset, 'custom');
    assert.deepEqual(gs.normalizeGraphicsSettings(JSON.parse(JSON.stringify(custom))), custom);
    assert.equal(gs.applyGraphicsSettingToggle(custom, 'renderScale', 0.5).preset, 'low');
});

test('taxiOverlapDepth scalar fast-path matches positive and separated geometries', () => {
    const a = { x: 10, y: 10, heading: 0, yaw: 0, kind: 'standard' };
    const bSame = { x: 10.1, y: 10, heading: 0, yaw: 0, kind: 'standard' };
    const bFar = { x: 12, y: 10, heading: 0, yaw: 0, kind: 'standard' };
    const bAngled = { x: 10.2, y: 10.15, heading: 1, yaw: Math.PI / 4, kind: 'standard' };

    assert.ok(taxi.taxiOverlapDepth(a, bSame) > 0, 'Overlapping aligned vehicles have positive depth');
    assert.ok(taxi.taxiOverlapDepth(a, bFar) <= 0, 'Separated vehicles have non-positive depth');
    assert.ok(taxi.taxiOverlapDepth(a, bAngled) > 0, 'Overlapping rotated vehicles have positive depth');
});

test('GroundSubChunkCache bounds, LRU eviction, and context invalidation', () => {
    const bounds = gcc.computeGroundSubChunkBounds(0, 0, 64, 32);
    assert.ok(bounds.originX < 0);
    assert.ok(bounds.originY < 0);
    assert.ok(bounds.width >= 18 * 64);
    assert.ok(bounds.height >= 18 * 32);

    const cache = new gcc.GroundSubChunkCache();
    cache.ensureContext(0.5, 1);
    for (let i = 0; i < gcc.GROUND_SUBCHUNK_MAX_ENTRIES + 5; i++) {
        cache.set({
            key: `k_${i}`,
            sx: i,
            sy: 0,
            originX: 0,
            originY: 0,
            width: 10,
            height: 10,
            canvas: {},
            empty: true,
        });
    }
    assert.equal(cache.size, gcc.GROUND_SUBCHUNK_MAX_ENTRIES);
    assert.equal(cache.get('k_0'), undefined, 'oldest entry evicted');
    assert.ok(cache.get(`k_${gcc.GROUND_SUBCHUNK_MAX_ENTRIES + 4}`), 'newest entry retained');

    cache.ensureContext(0.5, 2);
    assert.equal(cache.size, 0, 'generation bump clears sub-chunk cache');
});

test('ground bitmaps survive unrelated snapshots but are invalidated on terrain and bridge changes', () => {
    const cache = new gcc.GroundSubChunkCache();
    const key = '0_0';
    const bitmap = { key, sx: 0, sy: 0, originX: 0, originY: 0, width: 10, height: 10, canvas: {}, empty: false };
    const roads = new Map([[100, { buildingId: 50001, hp: 100 }]]);
    const bridges = new Map([[101, { buildingId: 500091 }]]);
    cache.ensureContext(0.5, 1, roads, bridges);
    cache.set(bitmap);
    roads.set(100, { buildingId: 50001, hp: 99 });
    cache.ensureContext(0.5, 2, roads, bridges);
    assert.equal(cache.get(key), bitmap);

    bridges.set(101, { buildingId: 500091, isDestroying: true });
    cache.ensureContext(0.5, 3, roads, bridges);
    assert.equal(cache.get(key), undefined);

    bridges.clear();
    cache.ensureContext(0.5, 4, roads, bridges);
    cache.set(bitmap);
    roads.set(100, { buildingId: 50001, protectionEndTime: 1 });
    cache.ensureContext(0.5, 5, roads, bridges);
    assert.equal(cache.get(key), undefined);

    roads.set(100, { buildingId: 50001 });
    cache.ensureContext(0.5, 6, roads, bridges);
    cache.set(bitmap);
    roads.clear();
    cache.ensureContext(0.5, 7, roads, bridges);
    assert.equal(cache.get(key), undefined);

    cache.set(bitmap);
    cache.ensureContext(0.5, 7, roads, bridges, true);
    assert.equal(cache.get(key), undefined);

    cache.ensureContext(0.5, 8, roads, bridges);
    cache.set(bitmap);
    cache.ensureContext(0.5, 8, roads, bridges, false, true);
    assert.equal(cache.get(key), undefined, 'changing world wrapping invalidates cached terrain');
    cache.set(bitmap);
    cache.ensureContext(0.75, 8, roads, bridges, false, true);
    assert.equal(cache.get(key), undefined, 'changing zoom invalidates cached rendering scale');
});

test('ground cache tracks every co-located terrain layer independent of snapshot order', () => {
    const cache = new gcc.GroundSubChunkCache();
    const key = 'river-and-pavement';
    const bitmap = { key, sx: 0, sy: 0, originX: 0, originY: 0, width: 10, height: 10, canvas: {}, empty: false };
    const river = { buildingId: 50004 };
    const pavement = { buildingId: 50006 };
    const ground = new Map([[100, river]]);
    const bridges = new Map();
    const layers = new Map([[100, [river, pavement]]]);

    cache.ensureContext(0.5, 1, ground, bridges, false, false, layers);
    cache.set(bitmap);
    layers.set(100, [pavement, river]);
    cache.ensureContext(0.5, 2, ground, bridges, false, false, layers);
    assert.equal(cache.get(key), bitmap, 'reordered snapshot does not churn the ground bitmap');

    layers.set(100, [pavement]);
    cache.ensureContext(0.5, 3, ground, bridges, false, false, layers);
    assert.equal(cache.get(key), undefined, 'removing a co-located river invalidates the bitmap');
});

test('distant animations are opt-in and survive settings normalization', () => {
    const previous = gs.normalizeGraphicsSettings({ preset: 'medium', animationsEnabled: true });
    assert.equal(previous.distantAnimationsEnabled, false);
    const enabled = gs.applyGraphicsSettingToggle(previous, 'distantAnimationsEnabled', true);
    const saved = gs.normalizeGraphicsSettings(JSON.parse(JSON.stringify(enabled)));
    assert.equal(saved.distantAnimationsEnabled, true);
    assert.equal(saved.preset, 'custom');
    assert.equal(gs.applyGraphicsSettingToggle(saved, 'distantAnimationsEnabled', false).preset, 'medium');
});

test('distant fishing boat animation has its own saved switch', () => {
    const medium = gs.getGraphicsPresetSettings('medium');
    assert.equal(medium.distantBoatAnimationsEnabled, false);
    const enabled = gs.applyGraphicsSettingToggle(medium, 'distantBoatAnimationsEnabled', true);
    const saved = gs.normalizeGraphicsSettings(JSON.parse(JSON.stringify(enabled)));
    assert.equal(saved.distantBoatAnimationsEnabled, true);
    assert.equal(saved.distantAnimationsEnabled, false);
    assert.equal(saved.preset, 'custom');
    assert.equal(gs.applyGraphicsSettingToggle(saved, 'distantBoatAnimationsEnabled', false).preset, 'medium');
});

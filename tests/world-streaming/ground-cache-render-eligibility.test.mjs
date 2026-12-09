import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isGroundTileId } from '../../src/game/monsters/kotofeyLogic.js';
import ts from 'typescript';

const railSource = readFileSync(new URL('../../src/game/buildings/railAutotile.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(railSource, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
});
const { isRailRenderTile } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const cacheSkip = source.match(/if\s*\(\s*useGroundSubChunkCache([\s\S]*?)\)\s*\{\s*const subKey/);

test('only ground sprites rasterized by the sub-chunk cache are skipped in direct rendering', () => {
    assert.ok(cacheSkip, 'ground cache skip branch is present');
    assert.match(cacheSkip[1], /isGroundTileCacheSafe\(b\)/);
    assert.doesNotMatch(cacheSkip[1], /is(?:River|Road)Building\(b\.buildingId\)/, 'roads and rivers are drawn in depth order');
    assert.doesNotMatch(cacheSkip[1], /isGroundTileId\(b\.buildingId\)/);

    for (const id of [5000811, 5000818, 5000823, 5000824, 5000825]) {
        assert.equal(isGroundTileId(id), true, `rail decoration ${id} is a ground tile`);
        assert.equal(isRailRenderTile(id), false, `rail decoration ${id} is not rasterized as an autotile`);
    }
});

test('ground cache rasterizes all renderable layers at a co-located terrain cell', () => {
    const cacheBuild = source.match(/const groundLayers = getSpatialGroundBuildingsAt\(wx, wy\);([\s\S]*?)const tileImg = getOrLoadCachedSprite/);
    assert.ok(cacheBuild, 'cached terrain cells read their full ground-layer stack');
    assert.match(cacheBuild[1], /groundLayers\.filter/);
    assert.match(cacheBuild[1], /for\s*\(const gb of renderableGroundLayers\)/);
    assert.doesNotMatch(cacheBuild[1], /return isRiverBuilding\(gb\.buildingId\)/, 'river sprites are rendered outside chunk bitmaps');
    assert.ok(cacheBuild[1].includes('isGroundTileCacheSafe(gb)'));
    assert.match(source, /spatialGroundBuildingLayersMapRef/);
    assert.match(source, /isPavementAt[\s\S]*?groundLayers\.some\(nb => isPavementBuilding/);
    assert.match(cacheBuild[1], /tileUrl = resolvePavementSpriteUrl\(gb\)/);
    assert.doesNotMatch(cacheBuild[1], /getRoadTileUrl/, 'asphalt never enters a chunk bitmap');
    assert.match(source, /getOrLoadCachedSprite\(resolvePavementSpriteUrl\(entity\)/);
    assert.match(source, /pavementOverlapsLantern\(building\.x, building\.y[\s\S]*?pavementSpriteHasOverhang\(resolvePavementSpriteUrl\(tile\)\)/);
    assert.match(source, /isRiverBuilding\(entry\.entity\.buildingId\)\)\s*\{\s*entry\.groundLayer = 1/);
    assert.match(source, /if \(entry && !entry\.empty\)\s*\{\s*readyGroundSubChunkKeys\.add\(subKey\)/,
        'empty cache entries must not suppress newly visible ground tiles');
});

test('adjacent asphalt tiles always stay in the direct pass, including across a chunk boundary', () => {
    const start = source.indexOf('    const isGroundTileCacheSafe = useCallback(');
    const end = source.indexOf('    const hasRailNeighbor = useCallback(', start);
    const { outputText: callback } = ts.transpileModule(source.slice(start, end), {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    });
    const tiles = new Map([
        ['9,5', [{ buildingId: 50001 }]],
        ['10,5', [{ buildingId: 50001 }]],
    ]);
    const environment = {
        useCallback: fn => fn,
        isPavementBuilding: id => id === 50006,
        isRoadBuilding: id => id === 50001,
        isRailBuilding: id => id === 50008,
        isRiverBuilding: id => id === 50004,
        getSpatialGroundBuildingsAt: (x, y) => tiles.get(`${x},${y}`) ?? [],
        getSpatialBridgeAt: () => undefined,
        resolvePavementSpriteUrl: () => 'flat',
        pavementOverlapsLantern: () => false,
        groundTileCacheSafetyRef: { current: { generation: -1, byId: new Map(), pavementOverhangByTile: new Map() } },
        spatialBuildingsGenerationRef: { current: 1 },
        isWorldWrapped: false,
        GROUND_SUBCHUNK_SIZE: 10,
    };
    const eligible = new Function(...Object.keys(environment), callback + '\nreturn isGroundTileCacheSafe;')(...Object.values(environment));
    assert.equal(eligible({ id: 'road-a', buildingId: 50001, x: 9, y: 5 }), false);
    assert.equal(eligible({ id: 'road-b', buildingId: 50001, x: 10, y: 5 }), false);
    assert.equal(eligible({ id: 'road-inner', buildingId: 50001, x: 13, y: 5 }), false);
    assert.equal(eligible({ id: 'rail', buildingId: 50008, x: 15, y: 5 }), false);
    assert.equal(eligible({ id: 'pavement-near-road', buildingId: 50006, x: 11, y: 5 }), false);
    assert.equal(eligible({ id: 'pavement-inner', buildingId: 50006, x: 15, y: 5 }), true);
});

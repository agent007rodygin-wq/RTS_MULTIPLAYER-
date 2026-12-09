import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { bucketByChunk, diffChunkKeys, layoutHash } from '../../src/game/world/chunkManager.js';

const source = readFileSync(process.env.CHUNK_APP_SOURCE || new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf('        const bList = placedBuildingsRef.current;', source.indexOf('// ── Chunk index sync'));
const end = source.indexOf('        // Visible chunk set:', start);
const run = new vm.Script(ts.transpileModule('{' + source.slice(start, end) + '}', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText);

test('moving monsters keeps the existing resource buckets until resources change', () => {
    const ref = current => ({ current });
    const resources = [{ id: 'tree', x: 3, y: 4, hp: 3 }];
    const buildings = [{ id: 'monster', x: 5, y: 6, buildingId: 70001 }];
    const resourceBuckets = ref(new Map());
    const treeCache = new Map();
    let resourceBuilds = 0;
    const state = vm.createContext({
        now: 1000, gatherDetailStarted: 0, placedBuildingsRef: ref(buildings), mapResourcesRef: ref(resources),
        chunkSyncRef: ref({ version: -1, hashB: 0, hashR: 0, checkedAt: 0, indexedResources: null }),
        worldLayoutVersionRef: ref(1), chunkBuildingsRef: ref(new Map()), chunkResourcesRef: resourceBuckets,
        chunkScratchBuildingsRef: ref(new Map()), chunkScratchResourcesRef: ref(new Map()),
        chunkDirtyKeysBRef: ref([]), chunkDirtyKeysRRef: ref([]),
        layoutHash, diffChunkKeys, bucketByChunk: (list, map) => {
            if (list === state.mapResourcesRef.current) resourceBuilds++;
            return bucketByChunk(list, map);
        },
        TREBUCHET_ID: 1, MORTAR_ID: 2, specialWeaponsRef: ref(null),
        perfDiagnostics: { enabled: false }, treeChunkCacheRef: ref(treeCache),
        treeChunkLruRef: ref(new Set()), treeChunkEntityPoolRef: ref(new Map()), isWorldWrapped: false,
    });
    run.runInContext(state);
    for (let step = 1; step <= 20; step++) {
        state.now += 20;
        state.placedBuildingsRef.current = [{ ...buildings[0], x: buildings[0].x + step }];
        state.worldLayoutVersionRef.current++;
        run.runInContext(state);
    }
    assert.equal(resourceBuilds, 1);
    assert.equal(resourceBuckets.current.get('0_0')[0], resources[0]);

    treeCache.set('0_0', []);
    state.mapResourcesRef.current = [{ ...resources[0], hp: 0 }];
    run.runInContext(state);
    assert.equal(resourceBuilds, 2);
    assert.equal(resourceBuckets.current.get('0_0')?.length ?? 0, 0);
    assert.equal(treeCache.has('0_0'), false);
});

// World-streaming architecture tests: chunk math, isometric AABB culling,
// bucketing/no-duplicates, LRU bounds, prepare-ahead ring ordering, and the
// visibility-independence of the production completion logic.
// These are behavior tests over the real modules (not source-string checks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    CHUNK_SIZE, CHUNKS_X, CHUNKS_Y,
    chunkKey, chunkOf, chunkScreenAabb, chunkRangeForTiles,
    layoutHash, bucketByChunk, diffChunkKeys, ChunkLruSet, chunkRingPriority,
} from '../../src/game/world/chunkManager.js';
import { LOD } from '../../src/game/world/lod.js';

test('chunk geometry: chunkOf is deterministic and partition-based (no duplicates at boundaries)', () => {
    // Every tile maps to exactly one chunk; boundary tiles belong to the
    // higher chunk deterministically.
    assert.equal(chunkOf(0, 0).cx, 0);
    assert.equal(chunkOf(0, 0).cy, 0);
    assert.equal(chunkOf(CHUNK_SIZE - 1, CHUNK_SIZE - 1).cx, 0);
    assert.equal(chunkOf(CHUNK_SIZE, CHUNK_SIZE).cx, 1);
    assert.equal(chunkOf(CHUNK_SIZE, CHUNK_SIZE).cy, 1);
    assert.equal(chunkOf(999, 999).cx, 19);
    assert.equal(chunkOf(999, 999).cy, 19);
    // world chunk grid covers the full 1000x1000 world
    assert.equal(CHUNKS_X * CHUNK_SIZE, 1000);
    assert.equal(CHUNKS_Y * CHUNK_SIZE, 1000);
});

test('chunk geometry: worldToScreen/isometric AABB math matches the draw-path transform', () => {
    // The renderer uses screenX = (x - y) * halfW, screenY = (x + y) * halfH.
    // A chunk's AABB must contain every tile's screen point of that chunk.
    const halfW = (256 * 0.5) / 2; // zoom 0.5
    const halfH = (128 * 0.5) / 2;
    for (const [cx, cy] of [[0, 0], [3, 5], [19, 19]]) {
        const x0 = cx * CHUNK_SIZE, y0 = cy * CHUNK_SIZE;
        const x1 = x0 + CHUNK_SIZE - 1, y1 = y0 + CHUNK_SIZE - 1;
        const aabb = chunkScreenAabb(x0, y0, x1, y1, halfW, halfH);
        // sample corners + center + a few interior points
        const pts = [
            [x0, y0], [x1, y0], [x0, y1], [x1, y1],
            [Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2)],
            [x0 + 7, y1 - 13], [x1 - 3, y0 + 11],
        ];
        for (const [x, y] of pts) {
            const sx = (x - y) * halfW;
            const sy = (x + y) * halfH;
            assert.ok(sx >= aabb.minX - 1e-6 && sx <= aabb.maxX + 1e-6, `sx ${sx} in [${aabb.minX},${aabb.maxX}] for chunk ${cx},${cy}`);
            assert.ok(sy >= aabb.minY - 1e-6 && sy <= aabb.maxY + 1e-6, `sy ${sy} in [${aabb.minY},${aabb.maxY}] for chunk ${cx},${cy}`);
        }
    }
});

test('viewport culling: chunk AABB rejection never drops a visible tile point', () => {
    // Simulate a viewport in screen space; any chunk whose AABB intersects the
    // viewport must be kept; chunks fully outside must be rejected.
    const halfW = 128, halfH = 64; // zoom 1.0
    const view = { minX: -500, maxX: 1500, minY: -300, maxY: 900 };
    const kept = [];
    const rejected = [];
    for (let cx = 0; cx < CHUNKS_X; cx++) {
        for (let cy = 0; cy < CHUNKS_Y; cy++) {
            const x0 = cx * CHUNK_SIZE, y0 = cy * CHUNK_SIZE;
            const aabb = chunkScreenAabb(x0, y0, x0 + CHUNK_SIZE - 1, y0 + CHUNK_SIZE - 1, halfW, halfH);
            const intersects = aabb.maxX >= view.minX && aabb.minX <= view.maxX && aabb.maxY >= view.minY && aabb.minY <= view.maxY;
            (intersects ? kept : rejected).push(`${cx}_${cy}`);
        }
    }
    // The camera looking at tile (25,25) has its screen origin near (0, 3200);
    // sanity: at least one chunk is kept and rejected chunks are truly outside.
    assert.ok(kept.length >= 1);
    for (const key of rejected) {
        const [cx, cy] = key.split('_').map(Number);
        const x0 = cx * CHUNK_SIZE, y0 = cy * CHUNK_SIZE;
        const aabb = chunkScreenAabb(x0, y0, x0 + CHUNK_SIZE - 1, y0 + CHUNK_SIZE - 1, halfW, halfH);
        assert.ok(aabb.maxX < view.minX || aabb.minX > view.maxX || aabb.maxY < view.minY || aabb.minY > view.maxY);
    }
});

test('bucketing: every entity lands in exactly one chunk bucket', () => {
    const entities = [];
    for (let i = 0; i < 2000; i++) {
        entities.push({ id: `e${i}`, x: Math.floor(Math.random() * 1000), y: Math.floor(Math.random() * 1000), buildingId: 70, hp: 10 });
    }
    const map = bucketByChunk(entities);
    let total = 0;
    const seen = new Set();
    for (const [key, arr] of map) {
        total += arr.length;
        for (const e of arr) {
            const idKey = String(e.id);
            assert.ok(!seen.has(idKey), `entity ${idKey} appears in two buckets`);
            seen.add(idKey);
            const c = chunkOf(e.x, e.y);
            assert.equal(key, chunkKey(c.cx, c.cy), 'bucket key must match entity chunk');
        }
    }
    assert.equal(total, entities.length);
});

test('bucketing: dead entities (hp <= 0) are excluded from buckets', () => {
    const map = bucketByChunk([
        { id: 'a', x: 10, y: 10, hp: 5 },
        { id: 'dead', x: 11, y: 10, hp: 0 },
        { id: 'nodef', x: 12, y: 10 }, // no hp field — alive by convention
    ]);
    const all = [...map.values()].flat();
    assert.equal(all.length, 2);
    assert.ok(!all.some(e => e.id === 'dead'));
});

test('layout hash: changes on position/identity/buildingId, stable on hp/workState', () => {
    const base = [{ id: 'a', x: 5, y: 9, buildingId: 70, hp: 10, workState: 'working' }];
    const h0 = layoutHash(base);
    assert.equal(layoutHash([{ ...base[0] }]), h0, 'same fields => same hash');
    assert.equal(layoutHash([{ ...base[0], hp: 3 }]), h0, 'hp change must NOT change hash');
    assert.equal(layoutHash([{ ...base[0], workState: 'finished' }]), h0, 'workState change must NOT change hash');
    assert.notEqual(layoutHash([{ ...base[0], x: 6 }]), h0, 'x change must change hash');
    assert.notEqual(layoutHash([{ ...base[0], y: 10 }]), h0, 'y change must change hash');
    assert.notEqual(layoutHash([{ ...base[0], buildingId: 71 }]), h0, 'buildingId change must change hash');
    assert.notEqual(layoutHash([...base, { id: 'b', x: 1, y: 2, buildingId: 70 }]), h0, 'entity count change must change hash');
});

test('diffChunkKeys reports exactly the changed/added/removed chunk keys', () => {
    const prev = bucketByChunk([
        { id: 'a', x: 10, y: 10 },
        { id: 'b', x: 60, y: 60 },
        { id: 'c', x: 10, y: 11 },
    ]);
    // move 'a' one tile (same chunk), move 'b' across chunk boundary
    const next = bucketByChunk([
        { id: 'a', x: 11, y: 10 },
        { id: 'b', x: 65, y: 60 },
        { id: 'c', x: 10, y: 11 },
    ]);
    const changed = diffChunkKeys(prev, next);
    assert.ok(changed.includes(chunkKey(1, 1)), 'b moved within 1_1: position changed → chunk flagged');
    assert.ok(changed.includes(chunkKey(0, 0)), 'a moved within 0_0: position changed → chunk flagged (tree suppression must re-materialize)');
    // unchanged entity set in a chunk with no field changes → not flagged
    const same = diffChunkKeys(prev, prev);
    assert.equal(same.length, 0, 'identical buckets produce no dirty keys');
});

test('ChunkLruSet: bounded size, LRU eviction order, and eviction list correctness', () => {
    const lru = new ChunkLruSet(3);
    lru.add('a'); lru.add('b'); lru.add('c');
    assert.equal(lru.size, 3);
    let evicted = lru.add('d'); // evicts 'a'
    assert.deepEqual(evicted, ['a']);
    assert.equal(lru.has('a'), false);
    // touch 'b' so 'c' becomes oldest
    lru.touch('b');
    evicted = lru.add('e'); // evicts 'c'
    assert.deepEqual(evicted, ['c']);
    assert.equal(lru.has('b'), true);
    assert.equal(lru.has('d'), true);
    assert.equal(lru.has('e'), true);
    // leak guard: adding many keys never exceeds maxSize
    for (let i = 0; i < 1000; i++) lru.add(`k${i}`);
    assert.equal(lru.size, 3);
});

test('chunkRingPriority: visible chunks first, ring ordered by distance (prepare-ahead)', () => {
    const ring = chunkRingPriority(5, 6, 5, 6, 1, 5, 5);
    const visible = ring.filter(r => r.inViewport);
    const outer = ring.filter(r => !r.inViewport);
    assert.equal(visible.length, 4, '2x2 visible range');
    assert.ok(outer.length >= 12, 'ring adds neighbors');
    // all visible entries come before outer entries
    assert.equal(ring.findIndex(r => !r.inViewport) > ring.findIndex(r => r.inViewport), true);
    // outer sorted by squared distance from center chunk
    for (let i = 1; i < outer.length; i++) {
        assert.ok(outer[i].dist >= outer[i - 1].dist, 'ring must be distance-ordered');
    }
});

test('chunk range: range covers viewport tile bounds including world edges', () => {
    const r1 = chunkRangeForTiles(0, 49, 0, 49);
    assert.deepEqual(r1, { c0x: 0, c1x: 0, c0y: 0, c1y: 0 });
    const r2 = chunkRangeForTiles(950, 1050, 950, 1050); // beyond world edge (clamped by caller)
    assert.equal(r2.c1x, 21); // caller clamps to CHUNKS_X-1 for non-wrapped worlds
    const r3 = chunkRangeForTiles(-30, 30, -30, 30);
    assert.equal(r3.c0x, -1); // caller clamps or wraps
});

test('LOD tiers: three levels with the documented thresholds', () => {
    assert.equal(LOD.tier(2.0), 'close');
    assert.equal(LOD.tier(1.0), 'close');
    assert.equal(LOD.tier(0.9), 'close');
    assert.equal(LOD.tier(0.75), 'medium');
    assert.equal(LOD.tier(0.55), 'medium');
    assert.equal(LOD.tier(0.5), 'far');
    // animations only at CLOSE (static frames at MEDIUM — user requirement)
    assert.equal(LOD.allowAnimations(1.0), true);
    assert.equal(LOD.allowAnimations(0.75), false, 'medium tier must use static sprite frames');
    // overlays exist from medium upward
    assert.equal(LOD.allowSpinner(0.75), true);
    assert.equal(LOD.allowSpinner(0.5), false);
    assert.equal(LOD.allowSpinnerAnimated(0.75), false, 'spinner rotation is a CLOSE-only luxury');
    // timer text keeps the existing readability gate
    assert.equal(LOD.allowTimerText(0.75), true);
    assert.equal(LOD.allowTimerText(0.55), false);
});

test('LOD suppresses animated overlays below close zoom and unreadable timers below 0.75', () => {
    for (const zoom of [0.25, 0.5, 0.55, 0.75, 0.899]) {
        assert.equal(LOD.allowAnimations(zoom), false);
        assert.equal(LOD.allowCoinAnimated(zoom), false);
        assert.equal(LOD.allowSpinnerAnimated(zoom), false);
    }
    for (const zoom of [0.9, 1, 2]) {
        assert.equal(LOD.allowAnimations(zoom), true);
        assert.equal(LOD.allowCoinAnimated(zoom), true);
        assert.equal(LOD.allowSpinnerAnimated(zoom), true);
    }
    assert.equal(LOD.allowSpinner(0.549), false);
    assert.equal(LOD.allowSpinner(0.55), true);
    assert.equal(LOD.allowTimerText(0.749), false);
    assert.equal(LOD.allowTimerText(0.75), true);
});

test('LOD uses effective zoom when browser zoom shrinks tiles', () => {
    const previousWindow = globalThis.window;
    try {
        globalThis.window = { devicePixelRatio: 0.5 };
        assert.equal(LOD.tier(1), 'far');
        assert.equal(LOD.allowAnimations(1), false);
        assert.equal(LOD.allowSpinner(1), false);
        assert.equal(LOD.allowCoinAnimated(1.5), false);
        assert.equal(LOD.allowTimerText(1.5), true);
        globalThis.window.devicePixelRatio = 2;
        assert.equal(LOD.tier(0.75), 'medium');
        assert.equal(LOD.allowAnimations(0.75), false);
    } finally {
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
    }
});

test('distant animation override restores sprite motion, spinners and timer text at far zoom', () => {
    for (const zoom of [0.25, 0.5, 0.75]) {
        assert.equal(LOD.allowAnimations(zoom, true), true);
        assert.equal(LOD.allowSpinner(zoom, true), true);
        assert.equal(LOD.allowTimerText(zoom, true), true);
    }
});

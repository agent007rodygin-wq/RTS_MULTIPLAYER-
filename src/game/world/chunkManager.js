// Chunk-based world index for the render pipeline.
//
// OWNERSHIP (INV-STATE-03): this is a DERIVED CACHE over the authoritative
// arrays (placedBuildingsRef / mapResourcesRef / forest mask). It never owns
// data; every bucket can be rebuilt from the source arrays at any time. A
// layout-version counter bumped by mutation events keeps rebuilds cheap, and
// an allocation-free layout hash (auto-heal, sampled every ~500ms) guarantees
// a missed bump cannot leave a stale index visible for more than one sample.
//
// Geometry: chunk = floor(tileX / CHUNK_SIZE), floor(tileY / CHUNK_SIZE).
// Isometric screen AABB of a chunk is computed exactly from the rhombus
// corners, so a chunk is skipped only when its whole screen footprint is
// outside the viewport — no naive per-tile scanning.

export const CHUNK_SIZE = 50; // tiles; viewport at zoom 0.5 is ~47x32 tiles
export const CHUNKS_X = 20;   // 1000 / 50
export const CHUNKS_Y = 20;

export function chunkKey(cx, cy) {
    return `${cx}_${cy}`;
}

export function chunkOf(x, y) {
    return { cx: Math.floor(x / CHUNK_SIZE), cy: Math.floor(y / CHUNK_SIZE) };
}

// Exact isometric screen-space AABB for a rectangle of tiles [x0..x1]x[y0..y1].
// screenX = (x - y) * halfW ; screenY = (x + y) * halfH  (camera-relative).
export function chunkScreenAabb(x0, y0, x1, y1, halfW, halfH) {
    return {
        minX: (x0 - y1) * halfW,
        maxX: (x1 - y0) * halfW,
        minY: (x0 + y0) * halfH,
        maxY: (x1 + y1) * halfH,
    };
}

// Chunk range intersecting an inclusive tile range. Handles tile bounds that
// fall outside the world (clamped), used before wrapped-coordinate mapping.
export function chunkRangeForTiles(minTX, maxTX, minTY, maxTY) {
    const c0x = Math.floor(minTX / CHUNK_SIZE);
    const c1x = Math.floor(maxTX / CHUNK_SIZE);
    const c0y = Math.floor(minTY / CHUNK_SIZE);
    const c1y = Math.floor(maxTY / CHUNK_SIZE);
    return { c0x, c1x, c0y, c1y };
}

// Allocation-free FNV-1a style layout hash over (id, x, y, buildingId) of
// every entity. A change in position/identity/type changes the hash;
// hp/workState changes do NOT affect it (buckets don't depend on those
// fields). buildingId is included so upgrade transformations (e.g. a building
// becoming a trebuchet) are detected by the 500ms auto-heal.
export function layoutHash(list) {
    let h = 0x811c9dc5;
    for (let i = 0; i < list.length; i++) {
        const e = list[i];
        h = (h ^ (e.x | 0)) >>> 0;
        h = (h * 0x01000193) >>> 0;
        h = (h ^ (e.y | 0)) >>> 0;
        h = (h * 0x01000193) >>> 0;
        const idNum = Number(e.id);
        const id = Number.isFinite(idNum) ? idNum : i;
        h = (h ^ (id | 0)) >>> 0;
        h = (h * 0x01000193) >>> 0;
        const bid = Number(e.buildingId) | 0;
        h = (h ^ bid) >>> 0;
        h = (h * 0x01000193) >>> 0;
        // alive bit: hp transitions (death/repair) must invalidate the 500ms
        // hash-heal even when no layout-version bump fires nearby
        const alive = (e.hp === undefined || e.hp > 0) ? 1 : 0;
        h = (h ^ alive) >>> 0;
        h = (h * 0x01000193) >>> 0;
    }
    return h >>> 0;
}

// Bucket an array of tile-positioned entities into per-chunk arrays.
// Entities with hp <= 0 are excluded (same rule the draw path enforced).
// `extraKey` allows monster/host indexes to coexist without conflicts.
export function bucketByChunk(list, out = new Map()) {
    for (const [, arr] of out) arr.length = 0;
    for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.hp !== undefined && e.hp <= 0) continue;
        const cx = Math.floor(e.x / CHUNK_SIZE);
        const cy = Math.floor(e.y / CHUNK_SIZE);
        const key = `${cx}_${cy}`;
        let arr = out.get(key);
        if (!arr) {
            arr = [];
            out.set(key, arr);
        }
        arr.push(e);
    }
    return out;
}

// Entity key for layout diffing: only identity+position matter.
const sameLayout = (a, b) => a === b || (String(a.id) === String(b.id) && String(a.x) === String(b.x) && String(a.y) === String(b.y));

// Which chunk keys differ between two bucket maps (per-chunk dirty detection).
export function diffChunkKeys(prevMap, nextMap, out = []) {
    out.length = 0;
    for (const key of prevMap.keys()) {
        if (!nextMap.has(key)) out.push(key);
    }
    for (const key of nextMap.keys()) {
        if (!prevMap.has(key)) out.push(key);
    }
    for (const key of nextMap.keys()) {
        if (!prevMap.has(key)) continue;
        const a = prevMap.get(key);
        const b = nextMap.get(key);
        if (a.length !== b.length) {
            out.push(key);
            continue;
        }
        let same = true;
        for (let i = 0; i < a.length; i++) {
            if (!sameLayout(a[i], b[i])) {
                same = false;
                break;
            }
        }
        if (!same) out.push(key);
    }
    return out;
}

// LRU set of chunk keys with bounded size (memory-leak guard for per-chunk
// caches such as materialized virtual trees).
export class ChunkLruSet {
    constructor(maxSize) {
        this.maxSize = Math.max(1, maxSize | 0);
        this.map = new Map(); // key -> insertion counter (Map preserves order)
        this.evicted = [];
    }
    has(key) {
        return this.map.has(key);
    }
    touch(key) {
        if (this.map.has(key)) {
            const v = this.map.get(key);
            this.map.delete(key);
            this.map.set(key, v);
        }
    }
    add(key) {
        this.evicted.length = 0;
        if (this.map.has(key)) {
            this.touch(key);
            return this.evicted;
        }
        this.map.set(key, this.map.size);
        while (this.map.size > this.maxSize) {
            const oldest = this.map.keys().next().value;
            this.map.delete(oldest);
            this.evicted.push(oldest);
        }
        return this.evicted;
    }
    delete(key) {
        this.map.delete(key);
    }
    get size() {
        return this.map.size;
    }
}

// Build the list of chunk keys in a ring around the visible range,
// ordered by distance from the camera chunk (used for prepare-ahead priority).
export function chunkRingPriority(c0x, c1x, c0y, c1y, ring, centerX, centerY) {
    const out = [];
    const seen = new Set();
    for (let cx = c0x - ring; cx <= c1x + ring; cx++) {
        for (let cy = c0y - ring; cy <= c1y + ring; cy++) {
            const key = `${cx}_${cy}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const inViewport = cx >= c0x && cx <= c1x && cy >= c0y && cy <= c1y;
            const dx = cx - centerX;
            const dy = cy - centerY;
            const dist = dx * dx + dy * dy;
            out.push({ key, cx, cy, inViewport, dist });
        }
    }
    // visible chunks first (closest first), then the ring by distance
    out.sort((a, b) => {
        if (a.inViewport !== b.inViewport) return a.inViewport ? -1 : 1;
        return a.dist - b.dist;
    });
    return out;
}

// A procedural tree is one tile wide and anchored at the tile's bottom.
// Also cover the loading outline and allow for edge antialiasing.
export function treeAnchorViewportBounds(cameraX, cameraY, width, height, halfW, halfH, spriteHeight) {
    const padding = 2;
    return {
        minX: -cameraX - halfW - padding,
        maxX: width - cameraX + halfW + padding,
        minY: -cameraY - halfH - padding,
        maxY: height - cameraY + Math.max(halfH, spriteHeight - halfH) + padding,
    };
}

// Offscreen sub-chunk bitmap cache for static ground-layer tiles (roads, rails, rivers).
// Groups 10x10 tile blocks into cached offscreen canvases so hundreds of per-frame
// ground drawImage calls collapse into ~4-12 sub-chunk blits during idle & panning.

export const GROUND_SUBCHUNK_SIZE = 10;
export const GROUND_SUBCHUNK_MAX_ENTRIES = 32;

const COMPOSITE_PADDING = 220;
const MAX_COMPOSITE_PIXELS = 6_000_000;

export interface GroundSubChunkBounds {
    originX: number;
    originY: number;
    width: number;
    height: number;
}

export interface GroundSubChunkEntry {
    key: string;
    sx: number;
    sy: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
    canvas: HTMLCanvasElement;
    empty: boolean;
}

export function computeGroundSubChunkBounds(
    sx: number,
    sy: number,
    halfW: number,
    halfH: number
): GroundSubChunkBounds {
    const tx0 = sx * GROUND_SUBCHUNK_SIZE;
    const ty0 = sy * GROUND_SUBCHUNK_SIZE;
    const tx1 = tx0 + GROUND_SUBCHUNK_SIZE - 1;
    const ty1 = ty0 + GROUND_SUBCHUNK_SIZE - 1;

    // Exact isometric screen bounds of tile centers [tx0..tx1] x [ty0..ty1],
    // Padded for the upper transparent area of pavement sprites as well as
    // river overhang and subpixel bleed.
    const padX = Math.ceil(halfW * 1.45) + 4;
    const padY = Math.ceil(halfH * 1.6) + 4;

    const minX = Math.floor((tx0 - ty1) * halfW - padX);
    const maxX = Math.ceil((tx1 - ty0) * halfW + padX);
    const minY = Math.floor((tx0 + ty0) * halfH - padY);
    const maxY = Math.ceil((tx1 + ty1) * halfH + padY);

    return {
        originX: minX,
        originY: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
    };
}

type GroundLayoutTile = {
    buildingId: number | string;
    isConstructing?: boolean;
    isDestroying?: boolean;
    shieldHp?: number;
    protectionEndTime?: number;
};

type GroundComposite = {
    context: CanvasRenderingContext2D;
    entries: readonly GroundSubChunkEntry[];
    x: number;
    y: number;
    zoom: number;
};

export class GroundSubChunkCache {
    private composite: GroundComposite | undefined;
    private cache = new Map<string, GroundSubChunkEntry>();
    private activeZoom = -1;
    private activeGen = -1;
    private activeWrapped = false;
    private activeDeletion = false;
    private layout: Map<number, number | string> | null = null;

    public ensureContext(
        zoom: number,
        generation: number,
        ground?: ReadonlyMap<number, GroundLayoutTile>,
        bridges?: ReadonlyMap<number, GroundLayoutTile>,
        pendingDeletion = false,
        wrapped = false,
        groundLayers?: ReadonlyMap<number, readonly GroundLayoutTile[]>,
    ): void {
        const sameView = this.activeZoom === zoom && this.activeWrapped === wrapped;
        if (sameView && this.activeGen === generation && this.activeDeletion === pendingDeletion) return;

        const previous = this.layout;
        this.layout = null;
        this.activeZoom = zoom;
        this.activeGen = generation;
        this.activeWrapped = wrapped;
        this.activeDeletion = pendingDeletion;
        if (!ground || !bridges || pendingDeletion) {
            this.cache.clear();
            return;
        }

        const layout = new Map<number, number | string>();
        for (const [coord, tile] of ground) {
            if (tile.isConstructing || tile.isDestroying || tile.shieldHp || tile.protectionEndTime) {
                this.cache.clear();
                return;
            }
            layout.set(coord, tile.buildingId);
        }
        if (groundLayers) {
            for (const [coord, layers] of groundLayers) {
                if (layers.some(tile => tile.isConstructing || tile.isDestroying || tile.shieldHp || tile.protectionEndTime)) {
                    this.cache.clear();
                    return;
                }
                // Include co-located terrain layers in cache invalidation. Order is
                // normalized so realtime snapshot ordering cannot churn the cache.
                const ids = layers.map(tile => String(tile.buildingId)).sort();
                layout.set(coord, ids.join(','));
            }
        }
        // The live spatial indexes omit destroyed tiles. Health and production updates
        // on live tiles do not affect the bitmap. Bridges can change neighbor sprites.
        for (const [coord, bridge] of bridges) {
            if (bridge.isConstructing || bridge.isDestroying) {
                this.cache.clear();
                return;
            }
            layout.set(-coord - 1, bridge.buildingId);
        }
        this.layout = layout;
        if (!sameView || !previous || previous.size !== layout.size) {
            this.cache.clear();
            return;
        }
        for (const [coord, type] of layout) {
            if (previous.get(coord) !== type) {
                this.cache.clear();
                return;
            }
        }
    }

    public draw(
        context: CanvasRenderingContext2D,
        entries: GroundSubChunkEntry[],
        zoom: number,
        left: number,
        top: number,
        viewWidth: number,
        viewHeight: number,
    ): void {
        if (entries.length === 0) {
            this.composite = undefined;
            return;
        }

        entries.sort((a, b) => (a.sx + a.sy) - (b.sx + b.sy));
        const width = Math.ceil(viewWidth + 2 * COMPOSITE_PADDING);
        const height = Math.ceil(viewHeight + 2 * COMPOSITE_PADDING);
        if (entries.length >= 3 && width * height <= MAX_COMPOSITE_PIXELS) {
            if (!this.composite) {
                const canvas = document.createElement('canvas');
                const offscreen = canvas.getContext('2d');
                if (offscreen) this.composite = { context: offscreen, entries: [], x: 0, y: 0, zoom };
            }

            const composite = this.composite;
            if (composite) {
                const canvas = composite.context.canvas;
                const reusable = composite.zoom === zoom && canvas.width === width && canvas.height === height &&
                    left >= composite.x && top >= composite.y &&
                    left + viewWidth <= composite.x + width && top + viewHeight <= composite.y + height &&
                    entries.length === composite.entries.length &&
                    entries.every((entry, index) => entry === composite.entries[index]);

                if (!reusable) {
                    if (canvas.width !== width || canvas.height !== height) {
                        canvas.width = width;
                        canvas.height = height;
                    } else {
                        composite.context.clearRect(0, 0, width, height);
                    }

                    composite.x = Math.floor(left) - COMPOSITE_PADDING;
                    composite.y = Math.floor(top) - COMPOSITE_PADDING;
                    composite.zoom = zoom;
                    composite.entries = entries;
                    for (const entry of entries) {
                        composite.context.drawImage(entry.canvas, entry.originX - composite.x, entry.originY - composite.y);
                    }
                }

                context.drawImage(canvas, composite.x, composite.y);
                return;
            }
        }

        for (const entry of entries) {
            context.drawImage(entry.canvas, entry.originX, entry.originY);
        }
    }

    public get(key: string): GroundSubChunkEntry | undefined {
        const hit = this.cache.get(key);
        if (hit) {
            // Touch for LRU ordering
            this.cache.delete(key);
            this.cache.set(key, hit);
        }
        return hit;
    }

    public set(entry: GroundSubChunkEntry): void {
        if (this.cache.has(entry.key)) {
            this.cache.delete(entry.key);
        }
        this.cache.set(entry.key, entry);
        while (this.cache.size > GROUND_SUBCHUNK_MAX_ENTRIES) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey === undefined) break;
            this.cache.delete(oldestKey);
        }
    }

    public clear(): void {
        this.cache.clear();
    }

    public get size(): number {
        return this.cache.size;
    }
}

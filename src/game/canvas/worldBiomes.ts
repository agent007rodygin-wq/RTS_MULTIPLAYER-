import { WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES, ZONE_SIZE, wrapCoord } from '../../world.js';

type Biome = 'snow' | 'desert';
type Point = readonly [x: number, y: number];
type Asset = HTMLImageElement | HTMLCanvasElement;
type Assets = Record<string, Asset | undefined>;
type Bounds = {left: number; top: number; right: number; bottom: number};

const outlines: Record<Biome, Point[]> = {
    desert: [
        [.82, 1.11], [.98, .96], [1.43, .77], [1.78, .88],
        [2.31, .76], [2.71, .85], [2.97, .98], [2.99, 1.38],
        [2.94, 1.89], [2.93, 2.52], [2.93, 2.96], [2.61, 3.17],
        [2.19, 3.09], [1.95, 2.95], [1.92, 2.52], [1.79, 2.16],
        [1.28, 2.13], [.87, 1.96], [.74, 1.64],
    ],
    snow: [
        [3.03, 3.67], [3.30, 3.52], [3.67, 3.61], [4.03, 3.35],
        [4.41, 3.22], [4.69, 3.35], [4.86, 3.66], [4.81, 4.06],
        [4.92, 4.42], [4.73, 4.72], [4.34, 4.87], [3.98, 4.75],
        [3.52, 4.85], [3.11, 4.62], [2.88, 4.28], [2.86, 3.96],
    ],
};
const URLS = {
    snow: {ground: '/Grid/biomes/snow-ground.webp', forest: '/Grid/biomes/snow-forest.webp'},
    desert: {ground: '/Grid/biomes/desert-ground.webp', forest: '/Grid/biomes/desert-forest.webp'},
} as const;

export const BIOME_ASSETS = Object.values(URLS).flatMap(({ground, forest}) => [ground, forest]);

function contains(points: Point[], x: number, y: number) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[j], [bx, by] = points[i];
        if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
    }
    return inside;
}

const regions = (Object.entries(outlines) as [Biome, Point[]][]).map(([biome, outline]) => {
    const points = outline.map(([x, y]): Point => [x * ZONE_SIZE, y * ZONE_SIZE]);
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const bounds = {left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys)};
    // Add small irregularities along the edge without changing the main contours.
    const coastline = points.flatMap(([x, y], index) => {
        const [nextX, nextY] = points[(index + 1) % points.length];
        const length = Math.hypot(nextX - x, nextY - y);
        const count = Math.max(1, Math.ceil(length / 2));
        return Array.from({length: count}, (_, i): Point => {
            const progress = i / count;
            const ripple = Math.sin(progress * Math.PI) * (.34 * Math.sin(i * .9) + .31 * Math.cos(i * .33));
            return [x + (nextX - x) * progress + ripple * (nextY - y) / length,
                y + (nextY - y) * progress - ripple * (nextX - x) / length];
        });
    });
    return {biome, points, bounds, coastline, paths: new Map<number, Path2D>()};
});

const biomeCache = new Uint8Array(WORLD_WIDTH_TILES * WORLD_HEIGHT_TILES);
export function biomeAt(x: number, y: number): Biome | undefined {
    const wx = wrapCoord(Math.floor(x), WORLD_WIDTH_TILES);
    const wy = wrapCoord(Math.floor(y), WORLD_HEIGHT_TILES);
    const index = wy * WORLD_WIDTH_TILES + wx;
    if (!biomeCache[index]) {
        const region = regions.find(({points, bounds}) => wx >= bounds.left && wx <= bounds.right &&
            wy >= bounds.top && wy <= bounds.bottom && contains(points, wx, wy));
        biomeCache[index] = region?.biome === 'snow' ? 2 : region?.biome === 'desert' ? 3 : 1;
    }
    return biomeCache[index] === 2 ? 'snow' : biomeCache[index] === 3 ? 'desert' : undefined;
}

export function biomeForestSprite(x: number, y: number, assets: Assets, fallback?: Asset): Asset | undefined {
    const biome = biomeAt(x, y);
    const sprite = biome ? assets[URLS[biome].forest] : undefined;
    return ready(sprite) ? sprite : fallback;
}

const ready = (asset?: Asset): asset is Asset => Boolean(asset &&
    ('naturalWidth' in asset ? asset.complete && asset.naturalWidth : asset.width));

const patterns = new WeakMap<CanvasRenderingContext2D, Map<string, {asset: Asset; pattern: CanvasPattern}>>();
function groundPattern(context: CanvasRenderingContext2D, url: string, asset: Asset, halfW: number, halfH: number) {
    let cache = patterns.get(context);
    if (!cache) patterns.set(context, cache = new Map());
    const key = `${url}:${halfW}`;
    const record = cache.get(key);
    if (record?.asset === asset) return record.pattern;
    const tile = document.createElement('canvas');
    const w = tile.width = Math.round(halfW * 2), h = tile.height = Math.round(halfH * 2);
    const painter = tile.getContext('2d');
    if (!painter) return null;
    painter.drawImage(asset, 0, 0, w, h);
    for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) painter.drawImage(asset, x, y, w, h);
    painter.beginPath();
    painter.moveTo(w / 2, 0); painter.lineTo(w, h / 2); painter.lineTo(w / 2, h); painter.lineTo(0, h / 2);
    painter.closePath();
    painter.strokeStyle = 'rgba(255, 255, 255, .14)';
    painter.stroke();
    const pattern = context.createPattern(tile, 'repeat');
    if (pattern) cache.set(key, {asset, pattern});
    return pattern;
}

function projectedPath(region: typeof regions[number], halfW: number, halfH: number) {
    const cached = region.paths.get(halfW);
    if (cached) return cached;
    const path = new Path2D();
    region.coastline.forEach(([x, y], i) => {
        const sx = (x - y) * halfW, sy = (x + y) * halfH;
        if (i === 0) path.moveTo(sx, sy);
        else path.lineTo(sx, sy);
    });
    path.closePath();
    region.paths.set(halfW, path);
    return path;
}

function visibleCopies(bounds: Bounds, viewport: Bounds, wrapped: boolean, padding: number,
    draw: (dx: number, dy: number) => void) {
    const minX = wrapped ? Math.ceil((viewport.left - padding - bounds.right) / WORLD_WIDTH_TILES) : 0;
    const maxX = wrapped ? Math.floor((viewport.right + padding - bounds.left) / WORLD_WIDTH_TILES) : 0;
    const minY = wrapped ? Math.ceil((viewport.top - padding - bounds.bottom) / WORLD_HEIGHT_TILES) : 0;
    const maxY = wrapped ? Math.floor((viewport.bottom + padding - bounds.top) / WORLD_HEIGHT_TILES) : 0;
    if (!wrapped && (bounds.right < viewport.left - padding || bounds.left > viewport.right + padding ||
        bounds.bottom < viewport.top - padding || bounds.top > viewport.bottom + padding)) return;
    for (let col = minX; col <= maxX; col++) for (let row = minY; row <= maxY; row++) {
        draw(col * WORLD_WIDTH_TILES, row * WORLD_HEIGHT_TILES);
    }
}

export function drawBiomeGround(context: CanvasRenderingContext2D, assets: Assets, halfW: number, halfH: number,
    viewport: Bounds, wrapped: boolean) {
    for (const region of regions) {
        const url = URLS[region.biome].ground;
        const asset = assets[url];
        if (!ready(asset)) continue;
        visibleCopies(region.bounds, viewport, wrapped, 2, (dx, dy) => {
            const pattern = groundPattern(context, url, asset, halfW, halfH);
            if (!pattern) return;
            const path = projectedPath(region, halfW, halfH);
            context.save();
            context.translate((dx - dy) * halfW, (dx + dy) * halfH);
            context.strokeStyle = pattern;
            context.lineJoin = 'round';
            // A narrow stepped alpha feather lets the two textures share the border tile.
            const alpha = context.globalAlpha;
            for (const [width, opacity] of [[1.30, .20], [.86, .35], [.43, .55]]) {
                context.lineWidth = halfH * width;
                context.globalAlpha = alpha * opacity;
                context.stroke(path);
            }
            context.globalAlpha = alpha;
            context.fillStyle = pattern;
            context.fill(path);
            context.restore();
        });
    }
}

const desertRegion = regions.find(region => region.biome === 'desert')!;
const snowLayers = [
    {count: 70, radius: .78, fall: 17, wind: 10, alpha: .44},
    {count: 54, radius: 1.24, fall: 28, wind: 17, alpha: .59},
    {count: 32, radius: 1.89, fall: 44, wind: 25, alpha: .79},
];

export function drawBiomeSnow(context: CanvasRenderingContext2D, viewW: number, viewH: number,
    cameraX: number, cameraY: number, halfW: number, halfH: number,
    viewport: Bounds, wrapped: boolean, now: number) {
    const weatherMask = new Path2D();
    if (wrapped) {
        weatherMask.rect(0, 0, viewW, viewH);
    } else {
        weatherMask.moveTo(cameraX, cameraY - halfH);
        weatherMask.lineTo(cameraX + WORLD_WIDTH_TILES * halfW, cameraY + (WORLD_WIDTH_TILES - 1) * halfH);
        weatherMask.lineTo(cameraX + (WORLD_WIDTH_TILES - WORLD_HEIGHT_TILES) * halfW,
            cameraY + (WORLD_WIDTH_TILES + WORLD_HEIGHT_TILES - 1) * halfH);
        weatherMask.lineTo(cameraX - WORLD_HEIGHT_TILES * halfW, cameraY + (WORLD_HEIGHT_TILES - 1) * halfH);
        weatherMask.closePath();
    }
    visibleCopies(desertRegion.bounds, viewport, wrapped, 0, (dx, dy) => {
        const offsetX = (dx - dy) * halfW + cameraX;
        const offsetY = (dx + dy) * halfH + cameraY;
        weatherMask.addPath(projectedPath(desertRegion, halfW, halfH), new DOMMatrix().translate(offsetX, offsetY));
    });
    context.save();
    context.clip(weatherMask, 'evenodd');

    const t = now / 1000;
    const density = Math.max(.30, Math.min(1, viewW * viewH / 1_100_000));
    const alpha = context.globalAlpha;
    context.fillStyle = '#f8fbff';
    for (const [index, layer] of snowLayers.entries()) {
        context.globalAlpha = layer.alpha * alpha;
        context.beginPath();
        for (let i = 0; i < layer.count * density; i++) {
            const phase = i + index * 83;
            const seedX = (phase * .61803398875) % 1;
            const seedY = (phase * .75487766625) % 1;
            const x = ((seedX * (viewW + 24) + t * layer.wind + 5 * Math.sin(t * 1.1 + phase)) % (viewW + 24)
                + viewW + 24) % (viewW + 24) - 12;
            const y = (seedY * (viewH + 24) + t * layer.fall) % (viewH + 24) - 12;
            const radius = layer.radius * (.77 + .31 * seedX);
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, 2 * Math.PI);
        }
        context.fill();
    }
    context.restore();
}

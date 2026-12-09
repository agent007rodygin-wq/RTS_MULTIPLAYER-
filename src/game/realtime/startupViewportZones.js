import { TILE_WIDTH, TILE_HEIGHT, ZONE_SIZE, WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES } from '../../world.js';

/** Sectors intersecting the actual render viewport, including the renderer's sprite overhang margins. */
export function getStartupViewportZones({ cameraX, cameraY, width, height, zoom, wrapped = false }) {
    if (![cameraX, cameraY, width, height, zoom].every(Number.isFinite) || width <= 0 || height <= 0 || zoom <= 0) return [];
    const marginX = Math.max(TILE_WIDTH * zoom * 2, 500 * zoom);
    const marginTop = Math.max(TILE_HEIGHT * zoom * 6, 800 * zoom);
    const marginBottom = Math.max(TILE_HEIGHT * zoom * 2, 250 * zoom);
    const corners = [[-marginX, -marginTop], [width + marginX, -marginTop], [width + marginX, height + marginBottom], [-marginX, height + marginBottom]].map(([sx, sy]) => {
        const ix = (sx - cameraX) / (TILE_WIDTH * zoom / 2);
        const iy = (sy - cameraY) / (TILE_HEIGHT * zoom / 2);
        return { x: (iy + ix) / 2, y: (iy - ix) / 2 };
    });
    const minX = Math.floor(Math.min(...corners.map(p => p.x)) / ZONE_SIZE);
    const maxX = Math.floor(Math.max(...corners.map(p => p.x)) / ZONE_SIZE);
    const minY = Math.floor(Math.min(...corners.map(p => p.y)) / ZONE_SIZE);
    const maxY = Math.floor(Math.max(...corners.map(p => p.y)) / ZONE_SIZE);
    // Separating axes: world X/Y and the two unique viewport edge normals.
    const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, ...corners.slice(0, 2).map((p, i) => ({ x: -(corners[i + 1].y - p.y), y: corners[i + 1].x - p.x }))];
    const zones = new Set();
    const cols = WORLD_WIDTH_TILES / ZONE_SIZE, rows = WORLD_HEIGHT_TILES / ZONE_SIZE;
    for (let zx = minX; zx <= maxX; zx++) for (let zy = minY; zy <= maxY; zy++) {
        if (!wrapped && (zx < 0 || zy < 0 || zx >= cols || zy >= rows)) continue;
        const square = [{ x: zx * ZONE_SIZE, y: zy * ZONE_SIZE }, { x: (zx + 1) * ZONE_SIZE, y: zy * ZONE_SIZE }, { x: (zx + 1) * ZONE_SIZE, y: (zy + 1) * ZONE_SIZE }, { x: zx * ZONE_SIZE, y: (zy + 1) * ZONE_SIZE }];
        const intersects = axes.every(axis => {
            const a = corners.map(p => p.x * axis.x + p.y * axis.y);
            const b = square.map(p => p.x * axis.x + p.y * axis.y);
            return Math.max(...a) >= Math.min(...b) && Math.max(...b) >= Math.min(...a);
        });
        if (intersects) zones.add(`${((zx % cols) + cols) % cols}_${((zy % rows) + rows) % rows}`);
    }
    return [...zones].sort();
}

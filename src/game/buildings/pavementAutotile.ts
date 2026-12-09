export const PAVEMENT_BUILDING_ID = 50006;

const PAVEMENT_BUILDING_IDS = new Set<number>([
    50006,
    500061,
    50007,
    500072,
    500073,
    500074,
    500075,
    500076,
    500077,
    500078,
    500079,
    5000720,
    5000721,
    5000722,
    5000723,
    5000724,
    5000725,
]);

export function isPavementBuilding(buildingId: number | string | null | undefined): boolean {
    if (buildingId === null || buildingId === undefined || buildingId === '') return false;
    return PAVEMENT_BUILDING_IDS.has(Number(buildingId));
}

const PAVEMENT_BASE_PATH = '/buildings/Дороги/new tiles roade/pavement';

/**
 * Isometric 4-neighbor autotile table indexed by bitmask:
 *   bit 0 (1): NE / TR neighbor at (x, y - 1)
 *   bit 1 (2): SE / BR neighbor at (x + 1, y)
 *   bit 2 (4): SW / BL neighbor at (x, y + 1)
 *   bit 3 (8): NW / TL neighbor at (x - 1, y)
 *
 * Filenames preserve original Gnomograd `35<NE><SW><NW><SE>.png` format.
 */
export const PAVEMENT_TILES_BY_MASK: readonly string[] = [
    `${PAVEMENT_BASE_PATH}/350000.png`, // 0: isolated flat cobblestone square
    `${PAVEMENT_BASE_PATH}/351000.png`, // 1: NE dead-end with lantern
    `${PAVEMENT_BASE_PATH}/350001.png`, // 2: SE dead-end with lantern
    `${PAVEMENT_BASE_PATH}/351001.png`, // 3: NE + SE bend with lantern
    `${PAVEMENT_BASE_PATH}/350100.png`, // 4: SW dead-end with lantern
    `${PAVEMENT_BASE_PATH}/351100.png`, // 5: NE + SW straight
    `${PAVEMENT_BASE_PATH}/350101.png`, // 6: SE + SW bend with lantern
    `${PAVEMENT_BASE_PATH}/351101.png`, // 7: NE + SE + SW T-junction with lantern
    `${PAVEMENT_BASE_PATH}/350010.png`, // 8: NW dead-end with lantern
    `${PAVEMENT_BASE_PATH}/351010.png`, // 9: NE + NW bend
    `${PAVEMENT_BASE_PATH}/350011.png`, // 10: SE + NW straight
    `${PAVEMENT_BASE_PATH}/351011.png`, // 11: NE + SE + NW T-junction with lantern
    `${PAVEMENT_BASE_PATH}/350110.png`, // 12: SW + NW bend with lantern
    `${PAVEMENT_BASE_PATH}/351110.png`, // 13: NE + SW + NW T-junction with lantern
    `${PAVEMENT_BASE_PATH}/350111.png`, // 14: SE + SW + NW T-junction with lantern
    `${PAVEMENT_BASE_PATH}/351111.png`, // 15: flat four-way crossroads
] as const;

export const ALL_PAVEMENT_ASSET_URLS: string[] = [...PAVEMENT_TILES_BY_MASK];

export function getPavementTileMask(
    x: number,
    y: number,
    isPavementAt: (nx: number, ny: number) => boolean
): number {
    let mask = 0;
    if (isPavementAt(x, y - 1)) mask |= 1; // NE / TR
    if (isPavementAt(x + 1, y)) mask |= 2; // SE / BR
    if (isPavementAt(x, y + 1)) mask |= 4; // SW / BL
    if (isPavementAt(x - 1, y)) mask |= 8; // NW / TL
    return mask;
}

export function getPavementTileUrl(
    x: number,
    y: number,
    isPavementAt: (nx: number, ny: number) => boolean
): string {
    return PAVEMENT_TILES_BY_MASK[getPavementTileMask(x, y, isPavementAt)];
}

// These sprites have visible pixels above the top of the ground diamond.
const FLAT_PAVEMENT_URLS = new Set([0, 5, 9, 10, 15].map(mask => PAVEMENT_TILES_BY_MASK[mask]));

export function pavementSpriteHasOverhang(url: string): boolean {
    return !FLAT_PAVEMENT_URLS.has(url);
}

// Source-pixel positions of the built-in lantern in each 241x229 pavement
// sprite. The remaining masks have no lantern. Keep the base tile in the
// ground pass and repaint only this silhouette above the world sprites.
const LANTERN_GEOMETRY: Record<string, { centerX: number; topY: number }> = {
    '350001.png': { centerX: 73, topY: 20 },
    '350010.png': { centerX: 168, topY: 70 },
    '350100.png': { centerX: 170, topY: 21 },
    '350101.png': { centerX: 121, topY: 1 },
    '350110.png': { centerX: 209, topY: 46 },
    '350111.png': { centerX: 169, topY: 20 },
    '351000.png': { centerX: 70, topY: 69 },
    '351001.png': { centerX: 31, topY: 44 },
    '351011.png': { centerX: 70, topY: 70 },
    '351101.png': { centerX: 69, topY: 21 },
    '351110.png': { centerX: 170, topY: 69 },
};

export function getPavementLanternGeometry(url: string) {
    return LANTERN_GEOMETRY[url.slice(url.lastIndexOf('/') + 1)] ?? null;
}

export function drawPavementLanternOverlay(
    ctx: CanvasRenderingContext2D,
    image: HTMLImageElement | HTMLCanvasElement,
    url: string,
    x: number, y: number, width: number, height: number,
): void {
    const geometry = getPavementLanternGeometry(url);
    if (!geometry) return;
    const { centerX, topY } = geometry;
    const sx = width / 241;
    const sy = height / 229;
    const points: [number, number][] = [
        [centerX - 24, topY - 3], [centerX + 24, topY - 3],
        [centerX + 24, topY + 31], [centerX + 10, topY + 31],
        [centerX + 10, topY + 116], [centerX - 10, topY + 116],
        [centerX - 10, topY + 31], [centerX - 24, topY + 31],
    ];
    ctx.save();
    ctx.beginPath();
    points.forEach(([px, py], index) => {
        if (index === 0) ctx.moveTo(x + px * sx, y + py * sy);
        else ctx.lineTo(x + px * sx, y + py * sy);
    });
    ctx.closePath();
    ctx.clip();
    const cropX = Math.max(0, centerX - 24);
    const cropY = Math.max(0, topY - 3);
    const cropWidth = Math.min(241 - cropX, 48);
    const cropHeight = Math.min(229 - cropY, topY + 116 - cropY);
    ctx.drawImage(image, cropX, cropY, cropWidth, cropHeight,
        x + cropX * sx, y + cropY * sy, cropWidth * sx, cropHeight * sy);
    ctx.restore();
}

// A pavement sprite is at most 241x229 at a 240x120 tile size. Only
// these tile offsets can overlap its screen rectangle in isometric space.
const OVERLAPPING_PAVEMENT_OFFSETS: [number, number][] = [];
for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
        if (Math.abs(dx - dy) <= 2 && Math.abs(dx + dy) <= 3) {
            OVERLAPPING_PAVEMENT_OFFSETS.push([dx, dy]);
        }
    }
}

export function pavementOverlapsLantern(x: number, y: number, hasOverhangAt: (x: number, y: number) => boolean): boolean {
    return OVERLAPPING_PAVEMENT_OFFSETS.some(([dx, dy]) => hasOverhangAt(x + dx, y + dy));
}

type Box = readonly [number, number, number, number];

// Crown rectangles in the 280x168 river sprites. Water, sand, trunks and
// crocodiles stay in the ground pass; only leaves can overlap foreground art.
const CROWNS: Record<string, readonly Box[]> = {
    '330001.png': [[94, 0, 166, 40]],
    '330010.png': [[114, 70, 186, 108]],
    '330100.png': [[179, 29, 249, 73]],
    '330101.png': [[39, 19, 111, 61], [165, 22, 237, 63]],
    '330110.png': [[131, 1, 203, 55], [131, 57, 204, 107]],
    '330111.png': [[158, 13, 230, 59]],
    '331000.png': [[31, 40, 102, 78]],
    '331001.png': [[86, 2, 158, 44], [73, 67, 146, 109]],
    '331010.png': [[31, 46, 102, 81], [168, 53, 240, 96]],
    '331011.png': [[68, 63, 139, 104]],
    '331101.png': [[67, 6, 138, 55]],
    '331110.png': [[162, 53, 233, 94]],
    '331111.png': [[117, 20, 187, 67]],
};

export type RiverPalmCanopy = { image: HTMLCanvasElement; x: number; y: number; width: number; height: number };
const canopyCache = new WeakMap<HTMLImageElement, Map<string, RiverPalmCanopy[]>>();

export function getRiverPalmCanopies(image: HTMLImageElement, url: string): RiverPalmCanopy[] {
    const name = url.slice(url.lastIndexOf('/') + 1);
    const boxes = CROWNS[name];
    if (!boxes || image.naturalWidth !== 280 || image.naturalHeight !== 168) return [];
    let byName = canopyCache.get(image);
    if (!byName) { byName = new Map(); canopyCache.set(image, byName); }
    const cached = byName.get(name);
    if (cached) return cached;
    const result: RiverPalmCanopy[] = [];
    for (const [left, top, right, bottom] of boxes) {
        const width = right - left;
        const height = bottom - top;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) continue;
        ctx.drawImage(image, left, top, width, height, 0, 0, width, height);
        try {
            const pixels = ctx.getImageData(0, 0, width, height);
            const green = new Uint8Array(width * height);
            for (let i = 0; i < green.length; i++) {
                const offset = i * 4;
                const r = pixels.data[offset];
                const g = pixels.data[offset + 1];
                const b = pixels.data[offset + 2];
                green[i] = pixels.data[offset + 3] > 20 && g > 55 && g > r * 1.08 && g > b * 1.04 ? 1 : 0;
            }
            // Keep antialiasing and warm highlights one pixel around each leaf.
            for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
                const i = y * width + x;
                if (green[i]) continue;
                let nearLeaf = false;
                for (let dy = -1; dy <= 1 && !nearLeaf; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy;
                    if (nx >= 0 && nx < width && ny >= 0 && ny < height && green[ny * width + nx]) {
                        nearLeaf = true; break;
                    }
                }
                if (!nearLeaf) pixels.data[i * 4 + 3] = 0;
            }
            ctx.putImageData(pixels, 0, 0);
            result.push({ image: canvas, x: left, y: top, width, height });
        } catch { /* Keep the river's original ground sprite if pixels cannot be read. */ }
    }
    byName.set(name, result);
    return result;
}

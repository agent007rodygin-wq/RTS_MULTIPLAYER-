// Limits decoded canvas copies by backing pixels instead of entry count.
// An evicted copy can be recreated from its source image when needed again.
export class CanvasPixelLruCache {
    constructor(maxPixels) {
        this.maxPixels = maxPixels;
        this.bySource = new Map();
        this.entries = new Set();
        this.clock = 0;
        this.pixels = 0;
    }

    get(source, width) {
        const entry = this.bySource.get(source)?.get(width);
        if (!entry) return undefined;
        entry.lastUsed = ++this.clock;
        return entry.canvas;
    }

    set(source, width, canvas) {
        const pixelCount = canvas.width * canvas.height;
        if (pixelCount <= 0 || pixelCount > this.maxPixels) return;
        let widths = this.bySource.get(source);
        if (!widths) {
            widths = new Map();
            this.bySource.set(source, widths);
        }
        const previous = widths.get(width);
        if (previous) {
            this.entries.delete(previous);
            this.pixels -= previous.pixels;
        }
        const entry = { source, width, canvas, pixels: pixelCount, lastUsed: ++this.clock };
        widths.set(width, entry);
        this.entries.add(entry);
        this.pixels += pixelCount;
        while (this.pixels > this.maxPixels) {
            let oldest;
            for (const candidate of this.entries) {
                if (!oldest || candidate.lastUsed < oldest.lastUsed) oldest = candidate;
            }
            if (!oldest) break;
            this.entries.delete(oldest);
            this.pixels -= oldest.pixels;
            const sourceWidths = this.bySource.get(oldest.source);
            sourceWidths?.delete(oldest.width);
            if (sourceWidths?.size === 0) this.bySource.delete(oldest.source);
        }
    }

    get backingPixels() { return this.pixels; }
    get size() { return this.entries.size; }
}

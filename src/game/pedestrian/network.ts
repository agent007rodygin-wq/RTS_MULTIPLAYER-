export type Point = { x: number; y: number };
export type Surface = 'pavement' | 'road' | undefined;
const steps = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
export const nodeTile = (p: Point): Point => ({ x: Math.floor(p.x / 2), y: Math.floor(p.y / 2) });
// Four sidewalk corners per tile. Keep footpoints inside the curb, away from asphalt centres.
export const nodeWorld = (p: Point): Point => {
    const tile = nodeTile(p);
    return { x: tile.x + (p.x - tile.x * 2 ? .4 : -.4), y: tile.y + (p.y - tile.y * 2 ? .4 : -.4) };
};
export function createSidewalkNetwork(surface: (x: number, y: number) => Surface) {
    const cache = new Map<string, Surface>();
    const at = (p: Point) => {
        const key = `${p.x},${p.y}`;
        if (!cache.has(key)) cache.set(key, surface(p.x, p.y));
        return cache.get(key);
    };
    const canStep = (a: Point, b: Point) => {
        if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) return false;
        const ta = nodeTile(a), tb = nodeTile(b);
        if (!at(ta) || !at(tb)) return false;
        if ((ta.x !== tb.x || ta.y !== tb.y) && (at(ta) === 'pavement' || at(tb) === 'pavement')) return true;
        const dx = b.x - a.x;
        // On straight roads, travel along the two sidewalks only. Cross at T/X junctions.
        for (const tile of [ta, tb]) {
            if (at(tile) !== 'road') continue;
            const roads = steps.filter(d => at({ x: tile.x + d.x, y: tile.y + d.y }) === 'road');
            if (roads.length >= 3) continue;
            const alongX = roads.some(d => d.x !== 0);
            const alongY = roads.some(d => d.y !== 0);
            if (alongX && !alongY && !dx) return false;
            if (alongY && !alongX && dx) return false;
            // A bend connects its perimeter; isolated road tiles do not create crossings.
            if (!roads.length) return false;
        }
        return true;
    };
    const isRoadCrossing = (a: Point, b: Point) => {
        const ta = nodeTile(a), tb = nodeTile(b);
        return ta.x === tb.x && ta.y === tb.y && at(ta) === 'road';
    };
    return {
        walkable: (x: number, y: number) => Boolean(at(nodeTile({ x, y }))),
        canStep,
        nodeWorld,
        isRoadCrossing,
    };
}

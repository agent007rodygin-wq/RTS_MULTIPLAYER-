const EDGES = [
    {dx: 0, dy: -1, out: 1, back: 4},
    {dx: 1, dy: 0, out: 2, back: 8},
    {dx: 0, dy: 1, out: 4, back: 1},
    {dx: -1, dy: 0, out: 8, back: 2},
];

const key = (x, y) => `${x},${y}`;

function platforms(tiles, {x, y, width = 1, height = 1}) {
    const result = new Set();
    function add(a, b) {
        const tile = tiles.get(key(a, b));
        if (tile) result.add(tile);
    }
    for (let column = x; column < x + width; column++) {
        add(column, y - 1);
        add(column, y + height);
    }
    for (let row = y; row < y + height; row++) {
        add(x - 1, row);
        add(x + width, row);
    }
    return result;
}

function findLeg(tiles, origin, destinations) {
    const queue = [origin];
    const previous = new Map([[origin, null]]);
    for (let index = 0; index < queue.length; index++) {
        const tile = queue[index];
        if (destinations.has(tile)) {
            const path = [];
            for (let cursor = tile; cursor; cursor = previous.get(cursor)) path.push(cursor);
            return path.reverse();
        }
        for (const {dx, dy, out, back} of EDGES) {
            if (!(tile.mask & out)) continue;
            const next = tiles.get(key(tile.x + dx, tile.y + dy));
            if (!next || !(next.mask & back) || previous.has(next)) continue;
            previous.set(next, tile);
            queue.push(next);
        }
    }
    return null;
}

/**
 * @param {{x:number,y:number,mask:number}[]} rails Active rails with masks in map coordinate order.
 * @param {{x:number,y:number,width?:number,height?:number}} station
 * @param {{x:number,y:number,width?:number,height?:number}[]} destinations Ordered building footprints.
 * @returns {{path:{x:number,y:number}[],stops:number[]}|null} Stop indices include the return to the station.
 */
export function planRailTrip(rails, station, destinations) {
    if (!destinations.length) return null;
    const tiles = new Map(rails.map(tile => [key(tile.x, tile.y), tile]));
    const platformsByStop = destinations.map(destination => platforms(tiles, destination));
    if (platformsByStop.some(stop => !stop.size)) return null;

    let best = null;
    for (const platform of platforms(tiles, station)) {
        const path = [platform];
        const stops = [];
        for (const stop of [...platformsByStop, new Set([platform])]) {
            const leg = findLeg(tiles, path.at(-1), stop);
            if (!leg) break;
            path.push(...leg.slice(1));
            stops.push(path.length - 1);
        }
        if (stops.length === destinations.length + 1 && (!best || path.length < best.path.length)) {
            best = {path: path.map(({x, y}) => ({x, y})), stops};
        }
    }
    return best;
}

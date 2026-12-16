import { railBridgeAxis, isRailBridge } from './railBridge.js';

const FIXED_PORTS = new Map([
    [500093, 10], [500094, 5], [500097, 10], [500098, 5], [500101, 10], [500102, 5],
    [5000811, 11], [5000812, 14], [5000813, 13], [5000814, 7],
    [5000815, 11], [5000816, 14], [5000817, 13], [5000818, 7],
    [5000823, 15], [5000824, 9], [5000825, 6],
]);

const SIDES = [
    [0, -1, 1],
    [1, 0, 2],
    [0, 1, 4],
    [-1, 0, 8],
];
const key = (x, y) => `${(x+1000)%1000},${(y+1000)%1000}`;

export function fixedRailPorts(id) {
    const type = Number(id);
    return isRailBridge(type) ? (railBridgeAxis(type) === 'x' ? 10 : 5) : FIXED_PORTS.get(type);
}

function isRail(id) {
    return [500093,500094,500097,500098,500101,500102].includes(id) || isRailBridge(id) || id === 50008 || (id >= 500081 && id <= 500089) ||
        (id >= 5000810 && id <= 5000825);
}

/**
 * Match ordinary rail autotiling and preserve the drawn ports of static pieces.
 * @param {{buildingId:number|string,x:number,y:number,hp?:number,isConstructing?:boolean,isDestroying?:boolean}[]} buildings
 */
export function buildRailTiles(buildings) {
    const active = buildings.filter(building =>
        isRail(Number(building.buildingId)) && Number.isInteger(building.x) &&
        Number.isInteger(building.y) && !building.isConstructing &&
        !building.isDestroying && (building.hp == null || building.hp > 0)
    );
    const cells = new Map(active.map(({x,y,buildingId}) => [key(x,y), buildingId]));
    return active.map(({x,y,buildingId}) => {
        const mask = fixedRailPorts(buildingId) ?? SIDES.reduce((ports, [dx,dy,bit]) => {
            const neighbor = cells.get(key(x+dx,y+dy));
            const reverse = ((bit << 2) | (bit >> 2)) & 15;
            return neighbor != null && (fixedRailPorts(neighbor) == null || (fixedRailPorts(neighbor) & reverse))
                ? ports | bit : ports;
        }, 0);
        return {x,y,mask};
    });
}

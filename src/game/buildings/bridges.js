import { isRailBridge, railBridgeAxis } from '../railway/railBridge.js';
import { getCardinalNeighborTiles } from '../../world.js';

export const BRIDGE_NE_ID = 500091;
export const BRIDGE_NW_ID = 500092;

export const CROSSING_NE_ID = 500093;
export const CROSSING_NW_ID = 500094;

export const PAVEMENT_BRIDGE_NE_ID = 500095;
export const PAVEMENT_BRIDGE_NW_ID = 500096;
export const PAVEMENT_CROSSING_NE_ID = 500097;
export const PAVEMENT_CROSSING_NW_ID = 500098;

export const METAL_BRIDGE_NE_ID = 500099;
export const METAL_BRIDGE_NW_ID = 500100;
export const METAL_CROSSING_NE_ID = 500101;
export const METAL_CROSSING_NW_ID = 500102;

export { RAIL_BRIDGE_NE_ID, RAIL_BRIDGE_NW_ID, PAVEMENT_RAIL_BRIDGE_NE_ID,
    PAVEMENT_RAIL_BRIDGE_NW_ID, METAL_RAIL_BRIDGE_NE_ID, METAL_RAIL_BRIDGE_NW_ID, isRailBridge } from '../railway/railBridge.js';

export function isPavementConnector(id) {
    return [PAVEMENT_BRIDGE_NE_ID, PAVEMENT_BRIDGE_NW_ID, PAVEMENT_CROSSING_NE_ID, PAVEMENT_CROSSING_NW_ID].includes(Number(id));
}

export function isMetalConnector(id) {
    return [METAL_BRIDGE_NE_ID, METAL_BRIDGE_NW_ID, METAL_CROSSING_NE_ID, METAL_CROSSING_NW_ID].includes(Number(id));
}

export function isRailCrossing(id) {
    return [CROSSING_NE_ID, CROSSING_NW_ID, PAVEMENT_CROSSING_NE_ID, PAVEMENT_CROSSING_NW_ID, METAL_CROSSING_NE_ID, METAL_CROSSING_NW_ID].includes(Number(id));
}

export function bridgeAxis(id) {
    const type = Number(id);
    return [BRIDGE_NE_ID, CROSSING_NE_ID, PAVEMENT_BRIDGE_NE_ID, PAVEMENT_CROSSING_NE_ID, METAL_BRIDGE_NE_ID, METAL_CROSSING_NE_ID].includes(type) ? 'y'
        : [BRIDGE_NW_ID, CROSSING_NW_ID, PAVEMENT_BRIDGE_NW_ID, PAVEMENT_CROSSING_NW_ID, METAL_BRIDGE_NW_ID, METAL_CROSSING_NW_ID].includes(type) ? 'x'
        : railBridgeAxis(type);
}

export function bridgeBanks(id, x, y) {
    const axis = bridgeAxis(id);
    if (!axis) return [];
    const dx = axis === 'x' ? 1 : 0;
    const dy = axis === 'y' ? 1 : 0;
    return [{x: x - dx, y: y - dy}, {x: x + dx, y: y + dy}];
}

export function bridgeAllowsEdge(id, from, to) {
    const axis = bridgeAxis(id);
    if (!axis) return true;
    return axis === 'x' ? from.y === to.y : from.x === to.x;
}

export function isOpenBridge(building) {
    return Boolean(bridgeAxis(building?.buildingId) && !building.isConstructing &&
        !building.isDestroying && (building.hp === undefined || building.hp > 0));
}

export function canMonsterCrossBridges(monster) {
    const owner = String(monster.ownerId ?? '');
    return monster.monsterWalkBridges === true && owner !== '' && !['0', '-1', 'monster'].includes(owner);
}

// Undefined delegates non-bridge moves to the caller's existing terrain rules.
function completeMonsterSpan(bridge, occupantsAt, isRoad) {
    const axis = bridgeAxis(bridge.buildingId), step = axis === 'x' ? [1,0] : [0,1];
    for (const sign of [-1,1]) {
        let bank = false;
        for (let n=1;n<=1000;n++) {
            const x=bridge.x+step[0]*sign*n, y=bridge.y+step[1]*sign*n;
            const rows=occupantsAt(x,y);
            if (rows.some(row => isOpenBridge(row) && !isRailCrossing(row.buildingId) &&
                !isRailBridge(row.buildingId) && bridgeAxis(row.buildingId)===axis &&
                Math.floor((Number(row.buildingId)-BRIDGE_NE_ID)/2) ===
                Math.floor((Number(bridge.buildingId)-BRIDGE_NE_ID)/2))) continue;
            bank=rows.some(row => isRoad(row) && (row.hp===undefined || row.hp>0));
            break;
        }
        if (!bank) return false;
    }
    return true;
}

export function monsterBridgeStep(monster, from, to, occupantsAt, isRoad, wrapped) {
    const destination = occupantsAt(to.x, to.y);
    const bridge = destination.find(building => bridgeAxis(building.buildingId) && !isRailCrossing(building.buildingId) && !isRailBridge(building.buildingId));
    const departure = occupantsAt(from.x, from.y).find(building => isOpenBridge(building) && !isRailCrossing(building.buildingId) && !isRailBridge(building.buildingId));
    if (departure && !bridgeAllowsEdge(departure.buildingId, from, to)) return false;
    if (bridge) {
        return canMonsterCrossBridges(monster) && isOpenBridge(bridge) &&
            completeMonsterSpan(bridge,occupantsAt,isRoad) &&
            bridgeAllowsEdge(bridge.buildingId, from, to) &&
            destination.every(building => building === bridge || [50004, 500040].includes(Number(building.buildingId)) ||
                String(building.id) === String(monster.id) || building.hp === 0);
    }

    const live = destination.filter(building => building.hp === undefined || building.hp > 0);
    if (!live.length || !live.every(isRoad)) return undefined;
    if (departure) return completeMonsterSpan(departure,occupantsAt,isRoad);
    if (!canMonsterCrossBridges(monster)) return undefined;
    const adjacent = getCardinalNeighborTiles(to.x, to.y, wrapped);
    return adjacent.some(tile => occupantsAt(tile.x, tile.y).some(building =>
        isOpenBridge(building) && !isRailCrossing(building.buildingId) && !isRailBridge(building.buildingId) &&
        completeMonsterSpan(building,occupantsAt,isRoad) && bridgeAllowsEdge(building.buildingId, to, tile))) || undefined;
}

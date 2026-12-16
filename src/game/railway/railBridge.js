export const RAIL_BRIDGE_NE_ID = 5000826;
export const RAIL_BRIDGE_NW_ID = 5000827;
export const PAVEMENT_RAIL_BRIDGE_NE_ID = 5000828;
export const PAVEMENT_RAIL_BRIDGE_NW_ID = 5000829;
export const METAL_RAIL_BRIDGE_NE_ID = 5000830;
export const METAL_RAIL_BRIDGE_NW_ID = 5000831;

export function isRailBridge(id) {
    return Number(id) >= RAIL_BRIDGE_NE_ID && Number(id) <= METAL_RAIL_BRIDGE_NW_ID && Number.isInteger(Number(id));
}

export function railBridgeAxis(id) {
    const type = Number(id);
    if (!isRailBridge(type)) return undefined;
    return type === RAIL_BRIDGE_NE_ID || type === PAVEMENT_RAIL_BRIDGE_NE_ID || type === METAL_RAIL_BRIDGE_NE_ID ? 'y' : 'x';
}

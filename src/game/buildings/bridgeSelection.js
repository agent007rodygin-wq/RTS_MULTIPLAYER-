import { BRIDGE_NE_ID, BRIDGE_NW_ID, CROSSING_NE_ID, CROSSING_NW_ID,
 PAVEMENT_BRIDGE_NE_ID, PAVEMENT_BRIDGE_NW_ID, PAVEMENT_CROSSING_NE_ID,
 PAVEMENT_CROSSING_NW_ID, RAIL_BRIDGE_NE_ID, RAIL_BRIDGE_NW_ID,
 PAVEMENT_RAIL_BRIDGE_NE_ID, PAVEMENT_RAIL_BRIDGE_NW_ID,
 METAL_BRIDGE_NE_ID, METAL_BRIDGE_NW_ID, METAL_CROSSING_NE_ID,
 METAL_CROSSING_NW_ID, METAL_RAIL_BRIDGE_NE_ID, METAL_RAIL_BRIDGE_NW_ID, bridgeAxis } from './bridges.js';
export const bridgePairs = [
 [BRIDGE_NE_ID,BRIDGE_NW_ID], [CROSSING_NE_ID,CROSSING_NW_ID],
 [RAIL_BRIDGE_NE_ID,RAIL_BRIDGE_NW_ID],
 [PAVEMENT_BRIDGE_NE_ID,PAVEMENT_BRIDGE_NW_ID],
 [PAVEMENT_CROSSING_NE_ID,PAVEMENT_CROSSING_NW_ID],
 [PAVEMENT_RAIL_BRIDGE_NE_ID,PAVEMENT_RAIL_BRIDGE_NW_ID],
 [METAL_BRIDGE_NE_ID,METAL_BRIDGE_NW_ID],
 [METAL_CROSSING_NE_ID,METAL_CROSSING_NW_ID],
 [METAL_RAIL_BRIDGE_NE_ID,METAL_RAIL_BRIDGE_NW_ID],
];
export const bridgeMenuOrder = bridgePairs.map(pair=>pair[0]);
export function bridgeMenuId(id) { return bridgePairs.find(pair=>pair.includes(Number(id)))?.[0]; }
export function rotatedBridgeId(id) { const pair=bridgePairs.find(pair=>pair.includes(Number(id)));return pair?.[pair[0]===Number(id)?1:0]; }
export function bridgeSpanComplete(bridge, at, groundAt, bridgeAt, acceptsGround, maxCells=1000, wrap=false) {
 const axis=bridgeAxis(bridge?.buildingId);if(!axis)return false;
 const step=axis==='x'?[1,0]:[0,1];
 const norm=v=>wrap?((v%maxCells)+maxCells)%maxCells:v;
 for(const sign of [-1,1]) {
  let end=false;
  for(let n=1;n<=maxCells;n++) {
   const x=norm(at.x+step[0]*n*sign),y=norm(at.y+step[1]*n*sign);
   const neighbor=bridgeAt(x,y);
   if(neighbor && bridgeAxis(neighbor.buildingId)===axis &&
      bridgeMenuId(neighbor.buildingId)===bridgeMenuId(bridge.buildingId) &&
      neighbor.isConstructing!==true && neighbor.isDestroying!==true && (neighbor.hp===undefined || neighbor.hp>0)) continue;
   const ground=groundAt(x,y);
   end=!!ground && acceptsGround(ground,bridge,n,sign);
   break;
  }
  if(!end)return false;
 }
 return true;
}

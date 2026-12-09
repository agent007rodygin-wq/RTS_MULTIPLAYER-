import {BONE_STEWARD_ID} from './monsterIds.js';
import {getCardinalNeighborTiles,WORLD_WIDTH_TILES,WORLD_HEIGHT_TILES} from '../../world.js';
import {isRoadOrPavementId,isRoadCapableCustomMonster} from './kotofeyLogic.js';
export const OWNED_STACK_DELAY_MS=3000;
export function isOwnedMobileMonster(monster) {
    const id=Number(monster?.buildingId),owner=String(monster?.ownerId||'');
    return Number.isInteger(id)&&id>=70001&&id<=BONE_STEWARD_ID&&Boolean(owner&&!['0','-1','monster'].includes(owner));
}
export function canPlaceOnOwnedRoad(buildingId,ownerId,tile) {
    const id=Number(buildingId);
    const isMonster=isRoadCapableCustomMonster(id)||(Number.isInteger(id)&&id>=70001&&id<=BONE_STEWARD_ID);
    const tileOwner=String(tile?.ownerId??tile?.data?.ownerId??'');
    const currentOwner=String(ownerId??'');
    const tileBId=tile?.buildingId??tile?.data?.buildingId;
    return isMonster&&Boolean(currentOwner)&&tileOwner===currentOwner&&
        isRoadOrPavementId(tileBId)&&(tile.hp===undefined||tile.hp>0)&&!tile.isDestroying;
}
/** Pure host-side planner. Observations track continuous overlap, never mutate records. */
export function planOwnedMonsterSeparation({ownerId,buildings,observations,previousPositions,isHost,blockedResources,forestBlocked,isRiverBlocked,isWrappedWorld,now,separateStacks=true,maxMoves=6}) {
    const groups = new Map();
    const owner = String(ownerId);
    for (const building of buildings) {
        if (String(building.ownerId) !== owner || !isOwnedMobileMonster(building) ||
            building.isDestroying || building.isConstructing || (building.hp !== undefined && building.hp <= 0)) continue;

        const tile = `${building.x},${building.y}`;
        let members = groups.get(tile);
        if (!members) {
            members = [];
            groups.set(tile, members);
        }
        members.push(building);
    }
    if (!groups.size) {
        observations.clear();
        return [];
    }

    // Only the monster tiles and their cardinal neighbors can affect this plan.
    const byTile = new Map();
    for (const [tile, [monster]] of groups) {
        if (!byTile.has(tile)) byTile.set(tile, []);
        for (const neighbor of getCardinalNeighborTiles(monster.x, monster.y, isWrappedWorld)) {
            const key = `${neighbor.x},${neighbor.y}`;
            if (!byTile.has(key)) byTile.set(key, []);
        }
    }
    for (const building of buildings) {
        if (building.hp !== undefined && building.hp <= 0) continue;
        const occupants = byTile.get(`${building.x},${building.y}`);
        if (occupants) occupants.push(building);
    }
    const active=new Set(),reserved=new Set(),moves=[];
    for(const [tile,members] of groups){
        const hasSolidOccupant = byTile.get(tile).some(building =>
            !isOwnedMobileMonster(building) && !isRoadOrPavementId(building.buildingId));
        if (!hasSolidOccupant && (!separateStacks || members.length < 2)) continue;
        for(const member of members){const id=String(member.id);active.add(id);const observed=observations.get(id);if(!observed||observed.tile!==tile)observations.set(id,{tile,since:now});}
        const sorted=[...members].sort((a,b)=>Number(isHost(a))-Number(isHost(b))||(a.lastMoveTime||0)-(b.lastMoveTime||0)||String(a.id).localeCompare(String(b.id)));
        // A valid shared tile keeps one monster. A building tile keeps none.
        for (const monster of (hasSolidOccupant ? sorted : sorted.slice(1))) {
            if(moves.length>=maxMoves)break;
            if(!isHost(monster)||now-observations.get(String(monster.id)).since<OWNED_STACK_DELAY_MS)continue;
            const candidates=getCardinalNeighborTiles(monster.x,monster.y,isWrappedWorld).filter(move=>{
                if(move.x<0||move.y<0||move.x>=WORLD_WIDTH_TILES||move.y>=WORLD_HEIGHT_TILES)return false;
                const key=`${move.x},${move.y}`;
                if(reserved.has(key)||blockedResources.has(key))return false;
                if(isRiverBlocked && isRiverBlocked(move.x, move.y))return false;
                const occupants=byTile.get(key)||[];
                const ownRoad=occupants.length>0&&occupants.every(b=>isRoadOrPavementId(b.buildingId)&&String(b.ownerId)===String(ownerId)&&!b.isDestroying);
                if(occupants.length&&!ownRoad)return false;
                return ownRoad||!forestBlocked(move.x,move.y);
            });
            const previous=previousPositions.get(String(monster.id));
            const chosen=candidates.find(m=>!previous||m.x!==previous.x||m.y!==previous.y)||candidates[0];
            if(!chosen)continue;
            reserved.add(`${chosen.x},${chosen.y}`);moves.push({monster,...chosen});
        }
    }
    for(const id of observations.keys())if(!active.has(id))observations.delete(id);
    return moves;
}

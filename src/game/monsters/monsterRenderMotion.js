import {getWrappedDelta,WORLD_WIDTH_TILES,WORLD_HEIGHT_TILES} from '../../world.js';
// Walking describes the last real tile transition, independently of facing/attacking.
export function observeMonsterRenderMotion(previous,entity,now,isWrappedWorld,startOnObservation=false){
 const x=Number(entity.x),y=Number(entity.y);
 if(previous&&previous.x===x&&previous.y===y)return previous;
 if(!previous)return {x,y,startedAt:0,direction:null};
 const dx=getWrappedDelta(previous.x,x,WORLD_WIDTH_TILES,isWrappedWorld);
 const dy=getWrappedDelta(previous.y,y,WORLD_HEIGHT_TILES,isWrappedWorld);
 if(Math.abs(dx)+Math.abs(dy)!==1)return {x,y,startedAt:0,direction:previous.direction};
 const timestamp=Number(entity.lastMoveTime||entity.data?.lastMoveTime||0);
 return {x,y,startedAt:!startOnObservation&&timestamp>0?Math.min(now,timestamp):now,direction:{dx,dy}};
}

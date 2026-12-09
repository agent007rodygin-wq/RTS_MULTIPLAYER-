import { LOD } from '../world/lod.js';

const sameCell = (a,b)=>a.x===b.x && a.y===b.y;
const castDurationMs=2380;
const motionRefreshMs=500;
const activeRefreshMs=2000;
const idleRefreshMs=4000;

/**
 * Poll more often while a server-timestamped movement or cast is being played
 * back. The display clock intentionally trails the server, so keep fast polling
 * through that playback window as well as the event itself.
 * @param {Array<{phase?:string,to?:Cell,departedAt?:number,arrivesAt?:number,castStartedAt?:number}>} boats
 * @param {number} serverNow
 * @param {number} playbackDelay
 */
export function fishingBoatRefreshDelay(boats,serverNow,playbackDelay=1100) {
    const visualNow=serverNow-playbackDelay;
    const animating=boats.some(boat=>
        (boat.to&&boat.departedAt&&boat.arrivesAt&&boat.departedAt<=serverNow&&boat.arrivesAt>=visualNow) ||
        (boat.castStartedAt&&boat.castStartedAt<=serverNow&&boat.castStartedAt+castDurationMs>=visualNow)
    );
    // The server can start a cast or a new crossing immediately after arrival.
    // Keep polling through that handoff so the delayed playback has the next
    // segment before it reaches the end of the current one.
    const recentlyArrived=boats.some(boat=>
        ['auto','manual','returning'].includes(boat.phase) && boat.arrivesAt &&
        serverNow>=boat.arrivesAt && serverNow-boat.arrivesAt<4000
    );
    if(animating||recentlyArrived)return motionRefreshMs;
    return boats.some(boat=>['auto','manual','returning'].includes(boat.phase))?activeRefreshMs:idleRefreshMs;
}

export function shouldAnimateFishingBoat(zoom,animationsEnabled,allowDistant) {
    return Boolean(allowDistant || (animationsEnabled && LOD.allowAnimations(zoom)));
}

/**
 * @typedef {{x:number,y:number}} Cell
 * @typedef {{x:number,y:number,heading?:number,from?:Cell,to?:Cell,departedAt?:number,arrivesAt?:number,forecast?:Segment[]}} Motion
 * @typedef {{from:Cell,to:Cell,start:number,end:number,heading:number}} Segment
 */

/** @param {Segment[]} history @param {Motion} boat */
export function rememberBoatSegment(history,boat) {
    const last=history[history.length-1];
    if(!boat.from||!boat.to||!boat.departedAt||!boat.arrivesAt||boat.arrivesAt<=boat.departedAt) {
        return last&&!sameCell(last.to,boat)?[]:history;
    }
    if(last&&last.start>=boat.departedAt)return history;
    const heading=boat.heading??(boat.to.x>boat.from.x?3:boat.to.x<boat.from.x?7:boat.to.y>boat.from.y?5:1);
    const recent=last&&sameCell(last.to,boat.from)?history.slice(-3):[];
    return [...recent,{from:boat.from,to:boat.to,start:boat.departedAt,end:boat.arrivesAt,heading}];
}

/** @param {Segment[]} history @param {Motion} boat @param {number} time */
export function sampleBoatMotion(history,boat,time) {
    if(!history.length)return {x:boat.x,y:boat.y,heading:boat.heading??3,moving:false};
    for(const segment of history) {
        if(time>=segment.end)continue;
        const t=Math.max(0,(time-segment.start)/(segment.end-segment.start));
        return {x:segment.from.x+(segment.to.x-segment.from.x)*t,
            y:segment.from.y+(segment.to.y-segment.from.y)*t,heading:segment.heading,moving:time>=segment.start};
    }
    const last=history[history.length-1];
    for(const segment of boat.forecast || []) {
        if(time<segment.start)break;
        if(time>=segment.end)continue;
        const t=(time-segment.start)/(segment.end-segment.start);
        return {x:segment.from.x+(segment.to.x-segment.from.x)*t,
            y:segment.from.y+(segment.to.y-segment.from.y)*t,heading:segment.heading,moving:true};
    }
    const forecastEnd=boat.forecast?.at(-1);
    if(forecastEnd && time>=forecastEnd.end)
        return {...forecastEnd.to,heading:forecastEnd.heading,moving:false};
    return {...last.to,heading:last.heading,moving:false};
}

// A route packet can arrive after the playback clock has passed its start.
// Cap only that correction; ordinary 2.2s tile crossings still track the
// server timestamp exactly because they move below this cap.
export function approachBoatMotion(previous,target,elapsedMs) {
    const dx=target.x-previous.x,dy=target.y-previous.y;
    const distance=Math.hypot(dx,dy);
    if(distance>4||elapsedMs>1000)return target;
    const step=Math.min(distance,Math.max(0,elapsedMs)*1.35/1000);
    if(distance<=step)return target;
    return {x:previous.x+dx*step/distance,y:previous.y+dy*step/distance,
        heading:target.heading,moving:true};
}

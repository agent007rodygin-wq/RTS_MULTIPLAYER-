const {
    automaticFish,boatRules,chooseFishingPath,planReturn,holdCount,catchFish,saleValue,
}=require('./fishing_boat_domain.cjs');
const stepMs=2200;
const retryMs=3000;
const castMs=2380;
const key=cell=>cell.x+','+cell.y;
const adjacent=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;

function startAuto(boat,now) {
    return {...boat,phase:'auto',nextAt:now,voyage:{nextCatchAt:Math.max(now,boat.lastCastAt)+boatRules.autoCooldownMs}};
}

function requestReturn(boat,now) {
    return {...boat,phase:'returning',nextAt:now,voyage:{resumeAuto:false}};
}

function movementStep(boat,river,to,now) {
    if (boat.phase!=='manual' || boat.placement!=='water' ||
        boat.voyage.to || boat.nextAt>now ||
        !river.tiles.has(key(boat.position)) || !river.tiles.has(key(to)) || !adjacent(boat.position,to)) return null;
    return embark(boat,to,now);
}

function tryManualCast(boat,river,now,strength,random) {
    if (boat.phase!=='manual' || boat.placement!=='water' || boat.voyage.to || boat.nextAt>now ||
        !river.tiles.has(key(boat.position)) ||
        now<boat.lastCastAt+boatRules.manualCooldownMs && boat.lastCastAt>0) return null;
    const biteChance=.35+Math.max(0,Math.min(1,strength))*.48;
    const fish=random()<biteChance?'goldfish':null;
    return {fish,boat:{...boat,lastCastAt:now,nextAt:now+castMs,
        voyage:{...boat.voyage,castStartedAt:now,castEndsAt:now+castMs}}};
}

function embark(boat,to,now) {
    const heading=to.x>boat.position.x?3:to.x<boat.position.x?7:to.y>boat.position.y?5:1;
    return {...boat,nextAt:now+stepMs,voyage:{...boat.voyage,heading,from:boat.position,to,departedAt:now,arrivesAt:now+stepMs}};
}

function pause(boat,now) {
    return {...boat,phase:'waiting',nextAt:now+retryMs,
        voyage:{nextCatchAt:boat.voyage.nextCatchAt,resumeAuto:boat.voyage.resumeAuto,
            resumePhase:boat.phase==='waiting'?boat.voyage.resumePhase:boat.phase}};
}

function advanceVoyage(input,river,now,random) {
    let boat=input;
    let sale=0;
    let caught=null;
    if (boat.placement!=='water' || boat.nextAt>now || boat.phase==='idle') return {boat,sale,caught};
    const eventAt=boat.nextAt || now;
    if (boat.phase==='manual' && !boat.voyage.to) {
        return {boat:boat.nextAt?{...boat,nextAt:0}:boat,sale,caught};
    }
    if (!river.tiles.has(key(boat.position))) return {boat:pause(boat,now),sale,caught};
    if(boat.phase==='waiting'){
        const resume=boat.voyage.resumePhase;
        const nextCatchAt=resume==='auto'?now+boatRules.autoCooldownMs:0;
        boat={...boat,phase:resume,nextAt:now,voyage:{...boat.voyage,nextCatchAt}};
    }
    if (boat.voyage.to) {
        if (!river.tiles.has(key(boat.voyage.to)) || !adjacent(boat.position,boat.voyage.to)) {
            return {boat:pause(boat,now),sale,caught};
        }
        boat={...boat,position:boat.voyage.to,voyage:{...boat.voyage,to:null,from:null}};
    }
    if (boat.phase==='manual') return {boat:{...boat,nextAt:0},sale,caught};
    if (boat.phase==='auto' && eventAt>=boat.voyage.nextCatchAt) {
        const cargo=catchFish(boat.cargo,boat.capacity,automaticFish);
        if (cargo) {
            caught=automaticFish;
            boat={...boat,cargo,lastCastAt:eventAt,voyage:{...boat.voyage,
                nextCatchAt:eventAt+boatRules.autoCooldownMs,castStartedAt:eventAt,castEndsAt:eventAt+castMs}};
        }
    }
    if (boat.phase==='auto' && holdCount(boat.cargo)>=boat.capacity) {
        boat={...boat,phase:'returning',voyage:{...boat.voyage,resumeAuto:true,path:null}};
    }
    if (boat.phase==='returning') {
        const cached=boat.voyage.path;
        const last=cached?.length ? cached[cached.length-1] : null;
        const docks=river.docks || [];
        const hasValidCached=Boolean(
            cached?.length && last && river.tiles.has(key(cached[0])) && adjacent(boat.position,cached[0]) &&
            docks.some(d=>d.x===last.x && d.y===last.y)
        );
        const path=hasValidCached ? [boat.position,...cached] : planReturn(river,boat.position);
        if (!path) return {boat:pause(boat,now),sale,caught};
        if (path.length>1) {
            const nextBoat=embark(boat,path[1],eventAt);
            return {boat:{...nextBoat,voyage:{...nextBoat.voyage,path:path.slice(2)}},sale,caught};
        }
        sale=saleValue(boat.cargo);
        const empty={...boat,cargo:{},phase:'idle',nextAt:0,voyage:{}};
        return {boat:boat.voyage.resumeAuto?startAuto(empty,eventAt):empty,sale,caught};
    }
    if (caught) return {boat:{...boat,nextAt:eventAt+castMs},sale,caught};
    const cached=boat.voyage.path;
    const path=cached?.length && river.tiles.has(key(cached[0])) && adjacent(boat.position,cached[0])
        ? [boat.position,...cached] : chooseFishingPath(river,boat.position,random);
    if (!path) return {boat:pause(boat,now),sale,caught};
    if(path.length===1) return {boat:{...boat,nextAt:boat.voyage.nextCatchAt},sale,caught};
    boat={...boat,voyage:{...boat.voyage,path:path.slice(2)}};
    return {boat:embark(boat,path[1],eventAt),sale,caught};
}

// These are display-only segments from the route already committed in voyage.
// Stop before the next possible catch, where the server may change the route.
function visualRoute(boat) {
    const voyage=boat.voyage || {};
    if(boat.phase!=='auto' || !voyage.to || !Number.isFinite(voyage.arrivesAt) ||
        !Array.isArray(voyage.path)) return [];
    const result=[];
    let from=voyage.to;
    let departedAt=voyage.arrivesAt;
    for(const to of voyage.path.slice(0,3)) {
        if(!to || !Number.isInteger(to.x) || !Number.isInteger(to.y) ||
            !adjacent(from,to) || departedAt>=Number(voyage.nextCatchAt)) break;
        result.push({from,to,start:departedAt,end:departedAt+stepMs,
            heading:to.x>from.x?3:to.x<from.x?7:to.y>from.y?5:1});
        from=to;
        departedAt+=stepMs;
    }
    return result;
}
module.exports={startAuto,requestReturn,movementStep,tryManualCast,advanceVoyage,visualRoute};

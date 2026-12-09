function loadStyle(cargo) {
    if (!cargo || !Object.values(cargo).some(function(amount) { return amount > 0; })) return null;
    if (cargo[10008] > 0) return 'oil';
    if (cargo[10009] > 0) return 'fuel';
    if (cargo[10001] > 0 || cargo[10002] > 0 || cargo[10035] > 0) return 'wood';
    return 'ore';
}

function projectVisibleTrip(trip, bounds, now) {
    if (trip.phase !== 'travelling' && trip.phase !== 'processing') return null;
    const route = trip.route;
    const start = trip.stopIndex > 0 ? route.stops[trip.stopIndex - 1] : 0;
    const end = route.stops[trip.stopIndex];
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end >= route.path.length) return null;
    const startAt = route.legStartedAt;
    const nextAt = trip.nextAt;
    function headAt(time) {
        const progress = trip.phase === 'processing' ? 1 :
            Math.max(0, Math.min(1, (time - startAt) / Math.max(1, nextAt - startAt)));
        return start + progress * (end - start);
    }
    const loads = trip.manifest.slice(0,128).map(loadStyle);
    const lo = Math.max(0, Math.floor(headAt(now - 2000) - loads.length * .77) - 2);
    const hi = Math.min(route.path.length - 1, Math.ceil(headAt(now + 8000)) + 2);
    const path = [];
    let visible = false;
    for (let i = lo; i <= hi; i++) {
        const {x,y} = route.path[i];
        path.push({x,y});
        const u=x-y, v=x+y;
        if (u >= bounds.minU && u <= bounds.maxU && v >= bounds.minV && v <= bounds.maxV) visible = true;
    }
    if (!visible) return null;
    return {id:trip.id,phase:trip.phase,startAt,nextAt,start,end,offset:lo,path,loads};
}

module.exports = {projectVisibleTrip:projectVisibleTrip};

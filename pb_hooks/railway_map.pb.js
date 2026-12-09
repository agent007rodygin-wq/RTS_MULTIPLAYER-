routerAdd('POST','/api/basingse/railway/map',function(e) {
    const bounds = (e.requestInfo().body || {}).bounds;
    if (!bounds || !['minU','maxU','minV','maxV'].every(function(key) {
        return Number.isFinite(bounds[key]) && Math.abs(bounds[key]) <= 10000;
    }) || bounds.minU > bounds.maxU || bounds.minV > bounds.maxV) {
        throw new BadRequestError('INVALID_RAILWAY_VIEW');
    }
    const now = Date.now();
    const {projectVisibleTrip} = require(__hooks + '/railway_map_utils.cjs');
    const trains = [];
    let after = '';
    for (;;) {
        const page = e.app.findRecordsByFilter('railway_trips',
            'id > {:after} && (phase = "travelling" || phase = "processing")',
            '+id', 128, 0, {after:after});
        for (const record of page) {
            const projected = projectVisibleTrip({
                id:record.id, phase:record.getString('phase'), stopIndex:Number(record.get('stopIndex')),
                nextAt:Number(record.get('nextAt')), route:JSON.parse(record.getString('route')),
                manifest:JSON.parse(record.getString('manifest')),
            },bounds,now);
            if (projected) trains.push(projected);
        }
        if (page.length < 128) break;
        after=page[page.length-1].id;
    }
    return e.json(200,{trains:trains,now:now});
},$apis.requireAuth('users'),$apis.bodyLimit(1024));

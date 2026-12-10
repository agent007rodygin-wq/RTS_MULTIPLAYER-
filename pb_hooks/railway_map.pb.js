routerAdd('POST','/api/basingse/railway/map',function(e) {
    const bounds = (e.requestInfo().body || {}).bounds;
    if (!bounds || !['minU','maxU','minV','maxV'].every(function(key) {
        return Number.isFinite(bounds[key]) && Math.abs(bounds[key]) <= 10000;
    }) || bounds.minU > bounds.maxU || bounds.minV > bounds.maxV) {
        throw new BadRequestError('INVALID_RAILWAY_VIEW');
    }
    const now = Date.now();
    const {projectVisibleTrip} = require(__hooks + '/railway_map_utils.cjs');
    const store = typeof e.app.store === 'function' ? e.app.store() : null;
    const cacheKey = 'railway_map_active_trips_v1';
    const cacheAtKey = 'railway_map_active_trips_at_v1';
    let tripRows = store && (now - (Number(store.get(cacheAtKey)) || 0)) < 1500
        ? store.get(cacheKey)
        : null;
    if (!Array.isArray(tripRows)) {
        tripRows = [];
        let after = '';
        for (;;) {
            const page = e.app.findRecordsByFilter('railway_trips',
                'id > {:after} && (phase = "travelling" || phase = "processing")',
                '+id', 128, 0, {after:after});
            for (const record of page) {
                tripRows.push({
                    id: record.id,
                    phase: record.getString('phase'),
                    stopIndex: Number(record.get('stopIndex')),
                    nextAt: Number(record.get('nextAt')),
                    route: JSON.parse(record.getString('route')),
                    manifest: JSON.parse(record.getString('manifest')),
                });
            }
            if (page.length < 128) break;
            after = page[page.length-1].id;
        }
        if (store) {
            store.set(cacheKey, tripRows);
            store.set(cacheAtKey, now);
        }
    }
    const trains = [];
    for (let i = 0; i < tripRows.length; i++) {
        const projected = projectVisibleTrip(tripRows[i], bounds, now);
        if (projected) trains.push(projected);
    }
    return e.json(200,{trains:trains,now:now});
},$apis.requireAuth('users'),$apis.bodyLimit(1024));

routerAdd('POST','/api/basingse/fishing-boats/map',function(e) {
    const bounds=(e.requestInfo().body||{}).bounds;
    if(!bounds || !['minX','maxX','minY','maxY'].every(key=>Number.isFinite(bounds[key]) && Math.abs(bounds[key])<=10000) ||
        bounds.minX>bounds.maxX || bounds.minY>bounds.maxY) throw new BadRequestError('INVALID_FISHING_VIEW');
    const world=require(__hooks+'/fishing_boat_world.cjs');
    const ops=require(__hooks+'/fishing_boat_operations.cjs');
    const domain=require(__hooks+'/fishing_boat_domain.cjs');
    const voyage=require(__hooks+'/fishing_boat_voyage.cjs');
    const now=Date.now();
    const visible=[];
    let after='';
    let water;
    let settledInRequest=0;
    const store=(typeof e.app.store === 'function') ? e.app.store() : null;
    const globalKey='fishing_boat_map_global_at';
    for(;;){
        const page=e.app.findRecordsByFilter('fishing_boats',
            'placement = "water" && x >= {:minX} && x <= {:maxX} && y >= {:minY} && y <= {:maxY} && id > {:after}',
            '+id',100,0,{...bounds,after:after});
        for(const candidate of page){
            let boat=candidate;
            let state=ops.read(boat);
            const isDue=(state.nextAt>0 && state.nextAt<=now && state.phase!=='idle') || (Number(boat.get('attackAt'))>0 && Number(boat.get('attackAt'))<=now);
            const globalAllowed=!store || (now - (Number(store.get(globalKey))||0)) >= 5000;
            if(isDue && settledInRequest < 1 && globalAllowed){
                const lockKey='fishing_boat_map_lock_'+candidate.id;
                const prevLock=store ? (Number(store.get(lockKey))||0) : 0;
                if(!prevLock || (now - prevLock) >= 15000){
                    if(store) {
                        store.set(lockKey,now);
                        store.set(globalKey,now);
                    }
                    try{
                        settledInRequest++;
                        const preRiver=store ? domain.mapRiverFromPosition(water||(water=ops.riverTiles(e.app)),state.position) : null;
                        require(__hooks+'/fishing_transaction_timing.cjs').timedTransaction(e.app,'map',function(tx,profile){
                            boat=tx.findRecordById('fishing_boats',candidate.id);
                            require(__hooks+'/fishing_boat_damage.cjs').settleAttack(tx,boat,now);
                            state=ops.read(boat);
                            if(!require(__hooks+'/fishing_transaction_timing.cjs').navigationDue(state,now))return;
                            const navigationAt=Date.now();
                            const {port,river,yardChanged}=ops.resolveNavigation(tx,boat,preRiver||water||(water=ops.riverTiles(tx,profile)),profile);
                            profile.navigationMs=Date.now()-navigationAt;
                            const next=ops.settle(tx,boat,state,river,port,now,__hooks);
                            if(next!==state || yardChanged)tx.save(boat);
                            state=next;
                        });
                    }finally{
                        if(store) store.remove(lockKey);
                    }
                }
            }
            if(state.placement!=='water')continue;
            const owner=boat.getString('ownerId')===e.auth.id;
            const move=state.voyage;
            visible.push({id:boat.id,owner:owner,x:state.position.x,y:state.position.y,hp:Number(boat.get('hp')),
                phase:state.phase,attackAt:Number(boat.get('attackAt')),from:move.from,to:move.to,heading:move.heading,
                departedAt:move.departedAt,arrivesAt:move.arrivesAt,castStartedAt:move.castStartedAt,castEndsAt:move.castEndsAt,
                forecast:voyage.visualRoute(state),
                ...(owner?{load:domain.holdCount(state.cargo),capacity:state.capacity,
                    lastSale:world.jsonField(boat,'lastSale')}:{}),
            });
        }
        if(page.length<100)break;
        after=page[page.length-1].id;
    }
    return e.json(200,{now:now,boats:visible});
},$apis.requireAuth('users'),$apis.bodyLimit(1024));

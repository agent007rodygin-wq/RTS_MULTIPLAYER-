routerAdd('POST','/api/basingse/fishing-boats/navigate',function(e) {
    const input=e.requestInfo().body || {};
    if (!['status','auto','manual','recall','move','cast'].includes(input.action) ||
        typeof input.boatId!=='string' || input.boatId.length>100 || !input.boatId) {
        throw new BadRequestError('INVALID_FISHING_NAVIGATION');
    }
    if (input.action==='move' && (!Number.isInteger(input.x)||!Number.isInteger(input.y))) {
        throw new BadRequestError('INVALID_FISHING_DESTINATION');
    }
    const owner=e.auth.id;
    const world=require(__hooks+'/fishing_boat_world.cjs');
    const domain=require(__hooks+'/fishing_boat_domain.cjs');
    const voyage=require(__hooks+'/fishing_boat_voyage.cjs');
    const ops=require(__hooks+'/fishing_boat_operations.cjs');
    const water=ops.riverTiles(e.app);
    let response;
    require(__hooks+'/fishing_transaction_timing.cjs').timedTransaction(e.app,'navigate',function(tx,profile) {
        const [record]=tx.findRecordsByFilter('fishing_boats','ownerId = {:owner} && id = {:id}',
            '',1,0,{owner:owner,id:input.boatId});
        if(!record) throw new ForbiddenError('FISHING_BOAT_FORBIDDEN');
        const now=Date.now();
        const player=tx.findRecordById('users',owner);
        const account=world.jsonField(player,'data');
        if(Math.max(Number(player.get('banEndTime'))||0,Number(account.banEndTime)||0)>now) {
            throw new ForbiddenError('FISHING_ACCOUNT_FORBIDDEN');
        }
        const execute = () => {
            require(__hooks+'/fishing_boat_damage.cjs').settleAttack(tx,record,now);
            const navigationAt=Date.now();
            const {port,river,yardChanged}=ops.resolveNavigation(tx,record,water,profile);
            profile.navigationMs=Date.now()-navigationAt;
            const initial=ops.read(record);
            let state=ops.settle(tx,record,initial,river,port,now,__hooks);
            let caught=null;
            let fry=null;
            if(input.action!=='status'){
                if(state.placement!=='water')throw new ApiError(409,'FISHING_BOAT_NOT_IN_WATER');
                if(['auto','manual','recall'].includes(input.action)){
                    // A change of mode at mid-tile keeps the already committed water crossing.
                    const crossing=state.voyage.to ? {from:state.voyage.from,to:state.voyage.to,
                        departedAt:state.voyage.departedAt,arrivesAt:state.voyage.arrivesAt} : {};
                    const arrivedAt=state.voyage.arrivesAt && state.voyage.to ? state.voyage.arrivesAt : now;
                    if(input.action==='auto' && state.phase!=='auto')state=voyage.startAuto(state,now);
                    if(input.action==='manual' && state.phase!=='manual')state={...state,phase:'manual',nextAt:0,voyage:{}};
                    if(input.action==='recall' && state.phase!=='returning')state=voyage.requestReturn(state,now);
                    if(crossing.to)state={...state,nextAt:arrivedAt,voyage:{...state.voyage,...crossing}};
                }else if(input.action==='move') {
                    if(state.phase!=='manual' || state.voyage.to || state.nextAt>now) {
                        throw new ApiError(409,'FISHING_MOVE_NOT_READY');
                    }
                    const next=voyage.movementStep(state,river,{x:input.x,y:input.y},now);
                    if(!next)throw new ApiError(409,'FISHING_CANNOT_MOVE');
                    state=next;
                }else{
                    const result=voyage.tryManualCast(state,river,now,ops.sonar(river,state.position,now).strength,Math.random);
                    if(!result)throw new ApiError(409,'FISHING_CANNOT_CAST');
                    state=result.boat;
                    caught=result.fish;
                    if(caught) fry=require(__hooks+'/aquarium_operations.cjs').createFry(tx,owner,record.id,now);
                }
            }
            if(state!==initial)ops.write(record,state);
            if(state!==initial || yardChanged)tx.save(record);
            return {...world.boatView(record,domain),voyage:state.voyage,sonar:ops.sonar(river,state.position,now),
                caught:caught,fry,salePrice:Math.floor(domain.boatRules.price*7/10),hasReachableShipyard:Boolean(port),serverNow:now,lastSale:world.jsonField(record,'lastSale')};
        };
        response=input.action==='cast'
            ? require(__hooks+'/aquarium_operations.cjs').operation(tx,owner,input.operationId,
                JSON.stringify(['cast',record.id]),execute)
            : execute();
    });
    return e.json(200,response);
},$apis.requireAuth('users'),$apis.bodyLimit(1024));

cronAdd('fishing-boat-voyages','* * * * *',function() {
    const now=Date.now();
    const lockKey='fishing_boat_voyages_lock_at';
    const prevLock=Number($app.store().get(lockKey))||0;
    if(prevLock>0 && (now-prevLock)<120000)return;
    $app.store().set(lockKey,now);
    try{
        const due=$app.findRecordsByFilter('fishing_boats',
            'placement = "water" && ((nextAt > 0 && nextAt <= {:now} && phase != "idle") || (attackAt > 0 && attackAt <= {:now}))',
            '+nextAt',8,0,{now:now});
        if(!due.length)return;
        const ops=require(__hooks+'/fishing_boat_operations.cjs');
        const world=require(__hooks+'/fishing_boat_world.cjs');
        const domain=require(__hooks+'/fishing_boat_domain.cjs');
        const water=ops.riverTiles($app);
        for(const item of due){
            if((Date.now()-now)>1200)break;
            try{
                const preRiver=domain.mapRiverFromPosition(water,world.tile(item));
                require(__hooks+'/fishing_transaction_timing.cjs').timedTransaction($app,'cron',function(tx,profile) {
                    const boat=tx.findRecordById('fishing_boats',item.id);
                    require(__hooks+'/fishing_boat_damage.cjs').settleAttack(tx,boat,now);
                    const state=ops.read(boat);
                    if(!require(__hooks+'/fishing_transaction_timing.cjs').navigationDue(state,now))return;
                    const navigationAt=Date.now();
                    const {port,river,yardChanged}=ops.resolveNavigation(tx,boat,preRiver,profile);
                    profile.navigationMs=Date.now()-navigationAt;
                    if(ops.settle(tx,boat,state,river,port,now,__hooks)!==state || yardChanged)tx.save(boat);
                });
            }catch(error){
                console.error('Fishing voyage failed',item.id,String(error));
            }
        }
    }finally{
        $app.store().remove(lockKey);
    }
});

routerAdd('POST','/api/basingse/fishing-boats/sell',function(e) {
    const input=e.requestInfo().body || {};
    if (typeof input.boatId!=='string' || !input.boatId || input.boatId.length>100 ||
        typeof input.requestId!=='string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestId)) {
        throw new BadRequestError('INVALID_FISHING_SALE');
    }
    const ownerId=e.auth.id;
    const world=require(__hooks+'/fishing_boat_world.cjs');
    const domain=require(__hooks+'/fishing_boat_domain.cjs');
    let result;
    e.app.runInTransaction(function(tx) {
        const [previous]=tx.findRecordsByFilter('fishing_boat_commands',
            'ownerId = {:ownerId} && requestId = {:requestId}','',1,0,{ownerId,requestId:input.requestId});
        if (previous) {
            result=world.jsonField(previous,'response');
            if (result.soldBoatId!==input.boatId) throw new BadRequestError('INVALID_FISHING_SALE');
            return;
        }
        const [boat]=tx.findRecordsByFilter('fishing_boats','ownerId = {:ownerId} && id = {:id}',
            '',1,0,{ownerId,id:input.boatId});
        if (!boat) throw new ForbiddenError('FISHING_BOAT_FORBIDDEN');
        const player=tx.findRecordById('users',ownerId);
        const account=world.jsonField(player,'data');
        const now=Date.now();
        if (Math.max(Number(player.get('banEndTime'))||0,Number(account.banEndTime)||0)>now) {
            throw new ForbiddenError('FISHING_ACCOUNT_FORBIDDEN');
        }
        const coins=Math.floor(domain.boatRules.price*7/10);
        const gold=Number(player.get('gold'))+coins;
        if (!Number.isSafeInteger(gold)) throw new ApiError(409,'FISHING_BALANCE_INVALID');
        account.gold=gold;
        player.set('gold',gold);
        player.set('data',account);
        require(__hooks+'/economy_audit.js').saveAccount(tx,player,'fishing.sell-boat',ownerId);
        tx.delete(boat);
        result={soldBoatId:boat.id,coins,serverNow:now};
        const receipt=new Record(tx.findCollectionByNameOrId('fishing_boat_commands'));
        receipt.set('ownerId',ownerId);
        receipt.set('requestId',input.requestId);
        receipt.set('response',result);
        tx.save(receipt);
    });
    return e.json(200,result);
},$apis.requireAuth('users'),$apis.bodyLimit(1024));

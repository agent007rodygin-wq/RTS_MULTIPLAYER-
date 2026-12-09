routerAdd('GET','/api/basingse/aquarium/fry',function(e) {
    const ops=require(__hooks+'/aquarium_operations.cjs');
    const scope=(e.requestInfo().query || {}).scope;
    const owner=e.auth.id;
    const rows=scope==='market'
        ? e.app.findRecordsByFilter('fishing_fry','status="listed"','-caughtAt',100,0)
        : e.app.findRecordsByFilter('fishing_fry','ownerId={:owner} && (status="inventory" || status="listed")','-caughtAt',0,0,{owner});
    return e.json(200,{items:rows.map(row=>ops.fryView(row,owner))});
},$apis.requireAuth('users'));

routerAdd('POST','/api/basingse/aquarium/fry',function(e) {
    const ops=require(__hooks+'/aquarium_operations.cjs');
    const input=e.requestInfo().body || {};
    if (!['sell','list','cancel','buy','transfer'].includes(input.action) ||
        typeof input.fishId!=='string' || !input.fishId || input.fishId.length>100)
        throw new BadRequestError('AQUARIUM_COMMAND');
    let result;
    e.app.runInTransaction(tx=>{result=ops.fryCommand(tx,e.auth.id,input,Date.now(),__hooks);});
    return e.json(200,result);
},$apis.requireAuth('users'),$apis.bodyLimit(2048));

routerAdd('POST','/api/basingse/aquarium/state',function(e) {
    const input=e.requestInfo().body || {};
    if (typeof input.buildingId!=='string' || !input.buildingId || input.buildingId.length>100)
        throw new BadRequestError('AQUARIUM_BUILDING_REQUIRED');
    const ops=require(__hooks+'/aquarium_operations.cjs');
    const rules=require(__hooks+'/aquarium_rules.cjs');
    const world=require(__hooks+'/fishing_boat_world.cjs');
    let result;
    e.app.runInTransaction(tx=>{
        const now=Date.now();
        const row=ops.aquarium(tx,e.auth.id,input.buildingId,now);
        const execute=()=>{
            const state=rules.settle(world.jsonField(row,'state'),now);
            if(input.action!=='open') {
                const error=rules.act(state,input,now);
                if(error) throw new ApiError(409,error);
            }
            return ops.write(tx,row,state);
        };
        result=input.action==='open' ? execute()
            : ops.operation(tx,e.auth.id,input.operationId,
                JSON.stringify(['aquarium',input.buildingId,input.action,input.petId,input.foodId]),execute);
    });
    return e.json(200,result);
},$apis.requireAuth('users'),$apis.bodyLimit(2048));

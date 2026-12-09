routerAdd('POST','/api/basingse/fishing-boats/attack',function(e) {
    const input=e.requestInfo().body || {};
    const weapons=require(__hooks+'/explosion_utils.js').weapons;
    const weapon=Number.isSafeInteger(input.resourceId)?weapons[input.resourceId]:null;
    const quantity=input.quantity;
    if(!weapon||!Number.isSafeInteger(quantity)||quantity<1||typeof input.boatId!=='string'||
        !input.boatId||input.boatId.length>100||typeof input.requestId!=='string'||
        !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestId)) throw new BadRequestError('INVALID_FISHING_ATTACK');
    const owner=e.auth.id;
    const world=require(__hooks+'/fishing_boat_world.cjs');
    let result;
    e.app.runInTransaction(function(tx){
        const filter={owner:owner,request:input.requestId};
        const [receipt]=tx.findRecordsByFilter('fishing_boat_commands',
            'ownerId = {:owner} && requestId = {:request}','',1,0,filter);
        if(receipt){result=world.jsonField(receipt,'response');return;}
        const boat=tx.findRecordById('fishing_boats',input.boatId);
        const now=Date.now();
        if(boat.getString('placement')!=='water'||boat.getString('ownerId')===owner||Number(boat.get('attackAt'))) {
            throw new ApiError(409,'FISHING_ATTACK_UNAVAILABLE');
        }
        const player=tx.findRecordById('users',owner);
        const account=world.jsonField(player,'data');
        if(Math.max(Number(player.get('banEndTime'))||0,Number(account.banEndTime)||0)>now) {
            throw new ForbiddenError('FISHING_ACCOUNT_FORBIDDEN');
        }
        const inventory=JSON.parse(player.getString('inventory')||'null')||account.inventory||{};
        const costGold=weapon.goldPerItem*quantity;
        const costEnergy=weapon.energyPerItem*quantity;
        const end=now+Math.max(1000,weapon.timePerItem*quantity*1000);
        const hp=Number(boat.get('hp'));
        const damage=Math.max(weapon.minDamage,Math.round(hp*weapon.baseDamageRatio))*quantity;
        if (![costGold,costEnergy,end,damage].every(Number.isSafeInteger))throw new BadRequestError('INVALID_FISHING_ATTACK');
        if (Number(player.get('gold'))<costGold||Number(player.get('energy'))<costEnergy||
            (Number(inventory[input.resourceId])||0)<quantity)throw new ApiError(409,'FISHING_ATTACK_INSUFFICIENT_RESOURCES');
        inventory[input.resourceId]-=quantity;
        const balances={gold:Number(player.get('gold'))-costGold,energy:Number(player.get('energy'))-costEnergy,inventory};
        for(const [key,value] of Object.entries(balances))player.set(key,value);
        player.set('data',{...account,...balances});
        require(__hooks+'/economy_audit.js').saveAccount(tx,player,'explosion.charge',owner);
        boat.set('attackAt',end);
        boat.set('attack',{damage,initiatorId:owner,resourceId:input.resourceId});
        tx.save(boat);
        result={attackAt:end};
        const replay=new Record(tx.findCollectionByNameOrId('fishing_boat_commands'));
        replay.set('ownerId',owner);
        replay.set('requestId',input.requestId);
        replay.set('response',result);
        tx.save(replay);
    });
    return e.json(200,result);
},$apis.requireAuth('users'),$apis.bodyLimit(1024));

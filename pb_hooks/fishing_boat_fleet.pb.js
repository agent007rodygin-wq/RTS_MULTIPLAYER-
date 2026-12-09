routerAdd('POST','/api/basingse/fishing-boats/fleet',function(e) {
    const input=e.requestInfo().body || {};
    const allowed=['status','buy','upgrade-yard','upgrade-boat','launch','store'];
    if (!allowed.includes(input.action) || typeof input.shipyardId!=='string' ||
        !input.shipyardId || input.shipyardId.length>100) throw new BadRequestError('INVALID_SHIPYARD_COMMAND');
    const mutation=input.action!=='status';
    if (mutation && (typeof input.requestId!=='string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestId))) {
        throw new BadRequestError('INVALID_SHIPYARD_REQUEST_ID');
    }

    const ownerId=e.auth.id;
    const domain=require(__hooks+'/fishing_boat_domain.cjs');
    const world=require(__hooks+'/fishing_boat_world.cjs');
    let result;
    e.app.runInTransaction(function(tx) {
        const receiptFilter={ownerId:ownerId,requestId:input.requestId || ''};
        if (mutation) {
            const [receipt]=tx.findRecordsByFilter('fishing_boat_commands',
                'ownerId = {:ownerId} && requestId = {:requestId}','',1,0,receiptFilter);
            if (receipt) {
                result=world.jsonField(receipt,'response');
                return;
            }
        }
        const yardBuilding=world.findOwnedYard(tx,input.shipyardId,ownerId);
        const [savedYard]=tx.findRecordsByFilter('fishing_yards',
            'ownerId = {:ownerId} && buildingId = {:buildingId}','',1,0,{ownerId:ownerId,buildingId:yardBuilding.id});
        let yard=savedYard;
        let level=yard?Number(yard.get('level')):1;
        const ownerFilter={ownerId:ownerId};
        const ownerBoats=tx.findRecordsByFilter('fishing_boats','ownerId = {:ownerId}','+created,+id',0,0,ownerFilter);
        const upgradedYards=tx.findRecordsByFilter('fishing_yards','ownerId = {:ownerId} && level = 2',
            '',0,0,ownerFilter);
        // Only a currently usable owned shipyard can provide the expanded account limit.
        const expanded=upgradedYards.some(function(item){
            const [record]=tx.findRecordsByFilter('buildings','id = {:id} && ownerId = {:ownerId} && buildingId = "7980003"',
                '',1,0,{id:item.getString('buildingId'),ownerId:ownerId});
            return world.available(record);
        });
        let cap=domain.boatRules.fleetSize[expanded?1:0];
        const docks=world.dockTiles(tx,yardBuilding);
        const dock=docks[0];

        function canStore(boat) {
            if (boat.getString('placement')!=='water') return false;
            if (boat.getString('phase')==='waiting') return true;
            if (boat.getString('phase')!=='idle') return false;
            const position=world.tile(boat);
            const lastPort=world.jsonField(boat,'lastSale').port;
            return docks.some(tile=>tile.x===position.x && tile.y===position.y) ||
                Boolean(lastPort && Math.abs(lastPort.x-position.x)+Math.abs(lastPort.y-position.y)===1);
        }

        if (mutation) {
            const player=tx.findRecordById('users',ownerId);
            const account=world.jsonField(player,'data');
            const now=Date.now();
            if (Math.max(Number(player.get('banEndTime'))||0,Number(account.banEndTime)||0)>now) {
                throw new ForbiddenError('FISHING_ACCOUNT_FORBIDDEN');
            }
            function charge(cost) {
                const gold=Number(player.get('gold'));
                if (!Number.isSafeInteger(gold) || gold<cost) throw new ApiError(409,'FISHING_INSUFFICIENT_COINS');
                account.gold=gold-cost;
                player.set('gold',account.gold);
                player.set('data',account);
                require(__hooks+'/economy_audit.js').saveAccount(tx,player,'fishing.'+input.action,ownerId);
            }
            function ensureYard(nextLevel) {
                if (!yard) {
                    yard=new Record(tx.findCollectionByNameOrId('fishing_yards'));
                    yard.set('ownerId',ownerId);
                    yard.set('buildingId',yardBuilding.id);
                }
                yard.set('level',nextLevel);
                tx.save(yard);
            }
            if (input.action==='buy') {
                if (ownerBoats.length>=cap) throw new ApiError(409,'FISHING_FLEET_FULL');
                charge(domain.boatRules.price);
                if (!yard) ensureYard(level);
                const boat=new Record(tx.findCollectionByNameOrId('fishing_boats'));
                boat.set('ownerId',ownerId);
                boat.set('yard',yard.id);
                boat.set('hp',domain.boatRules.health);
                boat.set('capacity',domain.boatRules.capacity);
                boat.set('cargo',{});
                world.placeBoat(boat,dock);
                tx.save(boat);
                ownerBoats.push(boat);
            } else if (input.action==='upgrade-yard') {
                if (level>=2) throw new ApiError(409,'FISHING_YARD_ALREADY_UPGRADED');
                charge(domain.boatRules.shipyardUpgradePrice);
                level=2;
                ensureYard(level);
                cap=domain.boatRules.fleetSize[1];
            } else {
                const boat=typeof input.boatId==='string' && yard && ownerBoats.find(
                    candidate=>candidate.id===input.boatId && candidate.getString('yard')===yard.id);
                if (!boat) throw new ForbiddenError('FISHING_BOAT_FORBIDDEN');
                if (input.action==='upgrade-boat') {
                    const capacity=Number(boat.get('capacity'));
                    if (!Number.isSafeInteger(capacity+1)) throw new ApiError(409,'FISHING_CAPACITY_INVALID');
                    charge(domain.boatRules.upgradePrice);
                    boat.set('capacity',capacity+1);
                } else if (input.action==='store') {
                    if (!canStore(boat)) throw new ApiError(409,'FISHING_BOAT_NOT_READY_TO_STORE');
                    world.placeBoat(boat,null);
                } else {
                    if (boat.getString('placement')!=='shipyard') throw new ApiError(409,'FISHING_BOAT_ALREADY_LAUNCHED');
                    if (!dock) throw new ApiError(409,'FISHING_NO_WATER');
                    world.placeBoat(boat,dock);
                }
                tx.save(boat);
            }
        }

        const boats=yard?ownerBoats.filter(boat=>boat.getString('yard')===yard.id):[];
        result={
            shipyardId:yardBuilding.id,level:level,fleetCount:ownerBoats.length,fleetLimit:cap,
            hasWater:Boolean(dock), boats:boats.map(boat=>({...world.boatView(boat,domain),canStore:canStore(boat)})),
        };
        if (mutation) {
            const receipt=new Record(tx.findCollectionByNameOrId('fishing_boat_commands'));
            receipt.set('ownerId',ownerId);
            receipt.set('requestId',input.requestId);
            receipt.set('response',result);
            tx.save(receipt);
        }
    });
    return e.json(200,result);
},$apis.requireAuth('users'),$apis.bodyLimit(2048));

routerAdd('GET','/api/basingse/fishing-boats/catalog',function(e) {
    const domain=require(__hooks+'/fishing_boat_domain.cjs');
    return e.json(200,{fish:domain.catalog});
},$apis.requireAuth('users'));

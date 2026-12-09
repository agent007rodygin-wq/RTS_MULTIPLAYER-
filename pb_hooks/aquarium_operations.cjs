const world = require('./fishing_boat_world.cjs');
const rules = require('./aquarium_rules.cjs');
const {catalog} = require('./fishing_boat_domain.cjs');
const GOLD_FISH = catalog.find(fish => fish.id === 'goldfish');
const FRY_NAME = 'Малёк золотой рыбки';

function first(tx, collection, filter, params) {
    return tx.findRecordsByFilter(collection, filter, '', 1, 0, params)[0];
}

function record(tx, collection, fields) {
    const row = new Record(tx.findCollectionByNameOrId(collection));
    for (const key of Object.keys(fields)) row.set(key, fields[key]);
    tx.save(row);
    return row;
}

function operation(tx, ownerId, operationId, signature, effect) {
    if (typeof operationId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(operationId)) {
        throw new BadRequestError('AQUARIUM_OPERATION_ID');
    }
    const previous = first(tx, 'aquarium_commands', 'ownerId={:ownerId} && operationId={:operationId}', {ownerId, operationId});
    if (previous) {
        if (previous.getString('signature') !== signature) throw new ApiError(409, 'AQUARIUM_OPERATION_CONFLICT');
        return world.jsonField(previous, 'result');
    }
    const result = effect();
    record(tx, 'aquarium_commands', {ownerId, operationId, signature, result});
    return result;
}

function fryView(row, ownerId) {
    return {id:row.id, speciesKey:row.getString('speciesKey'), name:FRY_NAME,
        caughtAt:Number(row.get('caughtAt')), price:Number(row.get('price')),
        status:row.getString('status'), mine:row.getString('ownerId')===ownerId};
}

function createFry(tx, ownerId, boatId, now) {
    return fryView(record(tx, 'fishing_fry', {ownerId, boatId, speciesKey:GOLD_FISH.id,
        status:'inventory', caughtAt:now, price:0}), ownerId);
}

function ownedBuilding(tx, ownerId, buildingId) {
    const building = tx.findRecordsByFilter('buildings',
        'ownerId={:ownerId} && buildingId="7980008" && (id={:id} || gameId={:id})',
        '', 50, 0, {ownerId,id:buildingId});
    if (!building.some(world.available)) throw new ApiError(403,'AQUARIUM_BUILDING_REQUIRED');
}

function aquarium(tx, ownerId, buildingId, now) {
    ownedBuilding(tx, ownerId, buildingId);
    let row = first(tx,'aquariums','ownerId={:ownerId}',{ownerId});
    if (!row) row = record(tx, 'aquariums', {ownerId,state:{coins:200,crystals:0,level:1,xp:0,
        purchasedSlots:0,foodStock:{worms:0,brine:0,algae:0,fry:0},pets:[],lastSettledAt:now,lastFreeFoodAt:0,revision:0}});
    return row;
}

function capacity(state) {
    return 6 + Math.floor((state.level-1)/5)*2 + state.purchasedSlots;
}

function write(tx, row, state) {
    state.revision++;
    row.set('state',state);
    tx.save(row);
    return {...state,capacity:capacity(state),slotPrice:rules.slotPrice(state)};
}

function credit(tx, owner, delta, action, hooks) {
    const player = tx.findRecordById('users',owner);
    const next = Number(player.get('gold') || 0) + delta;
    if (next < 0 || !Number.isSafeInteger(next)) throw new ApiError(409,'AQUARIUM_GOLD_UNAVAILABLE');
    const data = world.jsonField(player,'data');
    data.gold = next;
    player.set('gold',next);
    player.set('data',data);
    require(hooks+'/economy_audit.js').saveAccount(tx,player,action,owner);
}

function fryCommand(tx, owner, input, now, hooks) {
    return operation(tx,owner,input.operationId,JSON.stringify(['fry',input.action,input.fishId,input.buildingId,input.price]),()=>{
        const fry = first(tx,'fishing_fry','id={:id}',{id:input.fishId});
        if (!fry) throw new ApiError(404,'AQUARIUM_FISH_UNAVAILABLE');
        const seller = fry.getString('ownerId');
        const status = fry.getString('status');
        if (input.action === 'buy') {
            const price = Number(fry.get('price'));
            if (status!=='listed' || seller===owner || price!==input.price || !Number.isSafeInteger(price) || price<=0)
                throw new ApiError(409,'AQUARIUM_LISTING_CHANGED');
            credit(tx,owner,-price,'fishing.fry.market.buy',hooks);
            credit(tx,seller,price,'fishing.fry.market.sell',hooks);
            fry.set('ownerId',owner);
            fry.set('price',0);
            fry.set('status','inventory');
        } else {
            if (seller!==owner || status!==(input.action==='cancel'?'listed':'inventory') ||
                fry.getString('speciesKey')!==GOLD_FISH.id) throw new ApiError(409,'AQUARIUM_FISH_UNAVAILABLE');
            switch(input.action) {
                case 'cancel':
                    fry.set('price',0);
                    fry.set('status','inventory');
                    break;
                case 'list':
                    if (!Number.isSafeInteger(input.price) || input.price<=0) throw new BadRequestError('AQUARIUM_PRICE');
                    fry.set('price',input.price);
                    fry.set('status','listed');
                    break;
                case 'sell':
                    credit(tx,owner,GOLD_FISH.price,'fishing.fry.sell',hooks);
                    fry.set('status','sold');
                    break;
                case 'transfer': {
                    const row = aquarium(tx,owner,input.buildingId,now);
                    const state = rules.settle(world.jsonField(row,'state'),now);
                    if (state.pets.length>=capacity(state)) throw new ApiError(409,'AQUARIUM_FULL');
                    state.discoveredGoldfish=true;
                    state.pets.push({id:fry.id,sourceFishId:fry.id,speciesKey:GOLD_FISH.id,sp:0,rarity:'common',
                        name:FRY_NAME,lifeStage:'juvenile',visualKey:'baby_fish',tintProfile:'golden',
                        growth:0,sat:70,mood:70,born:now,arrivedAt:now,lastUpdated:now,coinAcc:0,petCd:0});
                    write(tx,row,state);
                    fry.set('status','transferred');
                    break;
                }
                default: throw new BadRequestError('AQUARIUM_COMMAND');
            }
        }
        tx.save(fry);
        return fryView(fry,owner);
    });
}

module.exports = {operation,createFry,fryView,fryCommand,aquarium,capacity,write};

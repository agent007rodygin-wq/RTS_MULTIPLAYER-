const domain=require('./fishing_boat_domain.cjs');
const world=require('./fishing_boat_world.cjs');
const itemIds=new Map([[domain.automaticFish,25000],...domain.catalog.map(fish=>[fish.id,fish.itemId])]);

function settleAttack(tx,boat,now) {
    const end=Number(boat.get('attackAt'));
    if(!end||end>now)return false;
    const charge=world.jsonField(boat,'attack');
    const hp=Number(boat.get('hp'));
    boat.set('attackAt',0);
    boat.set('attack',{});
    if(boat.getString('placement')!=='water'||!Number.isSafeInteger(charge.damage)||charge.damage<=0) {
        tx.save(boat);
        return true;
    }
    if(charge.damage<hp) {
        boat.set('hp',hp-charge.damage);
        tx.save(boat);
        return true;
    }
    const crossing=world.jsonField(boat,'voyage');
    const position=crossing.to && Number(crossing.arrivesAt)<=end ? crossing.to : world.tile(boat);
    const cargo=world.jsonField(boat,'cargo');
    const owner=tx.findRecordById('users',boat.getString('ownerId'));
    domain.saleValue(cargo); // validates species and quantities before creating any drop
    const ownerName=owner.getString('name');
    const zoneId=Math.floor(position.x/200)+'_'+Math.floor(position.y/200);
    const collection=tx.findCollectionByNameOrId('dropped_items');
    for(const [fish,amount] of Object.entries(cargo)){
        if(amount===0)continue;
        const itemId=itemIds.get(fish);
        const drop=new Record(collection);
        drop.set('itemId',String(itemId));
        drop.set('zoneId',zoneId);
        drop.set('data',{x:position.x,y:position.y,itemId,amount,zoneId,ownerName});
        tx.save(drop);
    }
    boat.set('cargo',{});
    boat.set('hp',domain.boatRules.health);
    boat.set('lastSale',{});
    world.placeBoat(boat,null);
    tx.save(boat);
    return true;
}

module.exports={settleAttack};

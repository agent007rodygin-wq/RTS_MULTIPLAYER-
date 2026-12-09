function jsonField(record,field) {
    return JSON.parse(record.getString(field) || '{}') || {};
}

function available(record) {
    if (!record) return false;
    const data = jsonField(record,'data');
    const hp = Number(record.get('maxHp')) > 0 ? Number(record.get('hp')) : data.hp;
    return !record.get('isConstructing') && !record.get('isDestroying') &&
        !data.isConstructing && !data.isUpgrading && !data.isDestroying && !data.isDestroyed &&
        !data.isDead && (hp == null || hp > 0);
}

function tile(record) {
    return {x:Number(record.get('x')),y:Number(record.get('y'))};
}

function dockTiles(tx,yard) {
    const {x,y} = tile(yard);
    const nearby = tx.findRecordsByFilter('buildings',
        '(buildingId = "50004" || buildingId = "500040") && x >= {:left} && x <= {:right} && y >= {:top} && y <= {:bottom}',
        'id',50,0,{left:x-1,right:x+1,top:y-1,bottom:y+1});
    return nearby.filter(available).map(tile).filter(water=>Math.abs(water.x-x)+Math.abs(water.y-y)===1);
}

function findOwnedYard(tx,id,ownerId) {
    const [record] = tx.findRecordsByFilter('buildings',
        'ownerId = {:ownerId} && buildingId = "7980003" && (id = {:id} || gameId = {:id})',
        '',1,0,{ownerId:ownerId,id:id});
    if (!available(record)) throw new ApiError(409,'SHIPYARD_UNAVAILABLE');
    return record;
}

function placeBoat(boat,dock) {
    boat.set('placement',dock?'water':'shipyard');
    boat.set('phase','idle');
    boat.set('x',dock?dock.x:0);
    boat.set('y',dock?dock.y:0);
    boat.set('nextAt',0);
    boat.set('voyage',{});
}

function boatView(boat,domain) {
    const cargo=jsonField(boat,'cargo');
    return {id:boat.id, placement:boat.getString('placement'), phase:boat.getString('phase'),
        x:Number(boat.get('x')), y:Number(boat.get('y')), hp:Number(boat.get('hp')),
        capacity:Number(boat.get('capacity')), load:domain.holdCount(cargo), cargo:cargo,
        cargoValue:domain.saleValue(cargo), nextAt:Number(boat.get('nextAt')),
        lastCastAt:Number(boat.get('lastCastAt'))};
}

module.exports={jsonField,available,tile,dockTiles,findOwnedYard,placeBoat,boatView};

// Every arrival changes the wagon manifest and building/account in one transaction.
function advanceTrip(tx, trip, now, hooks) {
    var phase = trip.getString('phase');
    if (['travelling','processing'].indexOf(phase) < 0 || Number(trip.get('nextAt')) > now) return;
    var train = tx.findRecordById('railway_trains', trip.getString('trainId'));
    var ownerId = train.getString('ownerId');
    var route = JSON.parse(trip.getString('route'));
    var index = Number(trip.get('stopIndex'));
    var target = route.targets[index];
    var station = tx.findRecordsByFilter('buildings', 'id = {:id} && ownerId = {:owner}', '', 1, 0,
        {id:train.getString('stationId'),owner:ownerId})[0];

    function block(reason) {
        trip.set('phase','blocked');
        trip.set('blockedReason',reason);
        trip.set('nextAt',0);
        tx.save(trip);
    }

    function readBuilding(record) {
        if (!record) return null;
        var data = JSON.parse(record.getString('data') || '{}') || {};
        var hp = Number(record.get('maxHp')) > 0 ? Number(record.get('hp')) : data.hp;
        if (record.get('isConstructing') || record.get('isDestroying') ||
            data.isConstructing || data.isUpgrading || data.isDestroying || data.isDestroyed ||
            data.isDead || (hp != null && hp <= 0)) return null;
        return data;
    }

    if (!readBuilding(station) || Number(station.get('buildingId')) !== 7980000) return block('station-unavailable');
    var domain = require(hooks + '/railway_domain.cjs');
    var edge = index > 0 ? route.stops[index-1] : 0;
    var leg = route.path.slice(edge,route.stops[index]+1);
    if (!leg.length) return block('route-changed');
    var xs = leg.map(function(cell) {return cell.x;});
    var ys = leg.map(function(cell) {return cell.y;});
    var rails = tx.findRecordsByFilter('buildings',
        'ownerId = {:owner} && buildingId ~ {:prefix} && x >= {:x1} && x <= {:x2} && y >= {:y1} && y <= {:y2}',
        '', 0, 0, {owner:ownerId,prefix:'50008',x1:Math.min.apply(null,xs),x2:Math.max.apply(null,xs),
            y1:Math.min.apply(null,ys),y2:Math.max.apply(null,ys)});
    var tiles = domain.buildRailTiles(rails.filter(readBuilding).map(function(record) {
        return {x:Number(record.get('x')),y:Number(record.get('y')),buildingId:Number(record.get('buildingId'))};
    }));
    var masks = new Map(tiles.map(function(cell) {return [cell.x+','+cell.y,cell.mask];}));
    for (var i=0;i<leg.length;i++) {
        var cell = leg[i];
        var key = cell.x+','+cell.y;
        if (!masks.has(key)) return block('route-changed');
        if (i===0) continue;
        var prev = leg[i-1];
        var bit = cell.x>prev.x ? 2 : cell.x<prev.x ? 8 : cell.y>prev.y ? 4 : 1;
        var opposite = ((bit << 2) | (bit >> 2)) & 15;
        if (!(masks.get(prev.x+','+prev.y) & bit) || !(masks.get(key) & opposite)) return block('route-changed');
    }

    var wagons = JSON.parse(trip.getString('manifest'));
    var cycleEndsAt = Number(trip.get('cycleEndsAt'));
    var request = {kind:'station'};
    var record, data, buildingId, endTime;
    var last = leg[leg.length-1];
    if (!target && Math.abs(Number(station.get('x'))-last.x)+Math.abs(Number(station.get('y'))-last.y)!==1) {
        return block('station-moved');
    }
    if (target) {
        record = tx.findRecordsByFilter('buildings', 'id = {:id} && ownerId = {:owner}', '', 1, 0,
            {id:target.id,owner:ownerId})[0];
        data = readBuilding(record);
        if (!data || Number(record.get('x')) !== target.x || Number(record.get('y')) !== target.y) {
            return block('production-unavailable');
        }
        buildingId = Number(record.get('buildingId'));
        var recipe = domain.findRailwayProduction(buildingId);
        if (!recipe) return block('production-unavailable');
        var state = record.getString('workState') || data.workState || 'idle';
        endTime = Number(record.get('workEndTime') || data.workEndTime || 0);
        var ready = state==='finished' || (state==='working' && endTime>0 && endTime<=now);
        var batch = ready ? domain.rollRailwayProduction(recipe) : {};
        request = {kind:target.kind,state:state,ready:ready,batch:batch,
            cycleEndsAt:Number(data.railwayCycleEndsAt || endTime),recipe:recipe.consumes,durationMs:recipe.durationMs};
    }

    var decision = domain.arriveAtRailStop({wagons:wagons,phase:phase,cycleEndsAt:cycleEndsAt},request,now);
    if (decision.status==='blocked') return block(decision.reason);
    if (decision.status==='waiting') {
        trip.set('nextAt',Math.max(now+1000,decision.readyAt));
        tx.save(trip);
        return;
    }
    if (decision.status==='start') {
        data.workState='working';
        data.workEndTime=decision.readyAt;
        data.railwayCycleEndsAt=decision.readyAt;
        record.set('workState','working');
        record.set('workEndTime',decision.readyAt);
        record.set('data',data);
        tx.save(record);
        trip.set('phase','processing');
        trip.set('manifest',decision.wagons);
        trip.set('cycleEndsAt',decision.readyAt);
        trip.set('nextAt',decision.readyAt);
        tx.save(trip);
        return;
    }
    if (decision.status==='collect') {
        var claims = require(hooks + '/railway_production_utils.cjs');
        if (!claims.claimReadyProduction(tx,ownerId,record.id,buildingId,endTime,now)) return block('batch-changed');
        trip.set('manifest',decision.wagons);
    }
    if (decision.status==='deliver') {
        var player = tx.findRecordById('users',ownerId);
        var account = JSON.parse(player.getString('data') || '{}') || {};
        var inventory = JSON.parse(player.getString('inventory') || 'null') || account.inventory || {};
        for (var id of Object.keys(decision.cargo)) {
            var amount = (Number(inventory[id]) || 0) + decision.cargo[id];
            if (!Number.isSafeInteger(amount) || amount<0) return block('inventory-overflow');
            inventory[id]=amount;
        }
        account.inventory=inventory;
        player.set('inventory',inventory);
        player.set('data',account);
        require(hooks + '/economy_audit.js').saveAccount(tx,player,'railway.delivery',ownerId);
        trip.set('manifest',decision.wagons);
        trip.set('phase','delivered');
        trip.set('nextAt',0);
        tx.save(trip);
        return;
    }
    route.legStartedAt=now;
    trip.set('route',route);
    trip.set('stopIndex',index+1);
    trip.set('phase','travelling');
    trip.set('cycleEndsAt',0);
    trip.set('nextAt',now+Math.max(1,route.stops[index+1]-route.stops[index])*domain.RAILWAY_TILE_MS);
    tx.save(trip);
}

module.exports={advanceTrip:advanceTrip};

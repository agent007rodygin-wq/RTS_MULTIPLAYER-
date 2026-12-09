routerAdd('POST', '/api/basingse/railway/route/{action}', function(e) {
    var action = e.request.pathValue('action');
    if (action !== 'plan' && action !== 'start') throw new NotFoundError();
    var input = e.requestInfo().body || {};
    function isId(value) {
        return typeof value === 'string' && value.length > 0 && value.length <= 100;
    }
    if (!isId(input.stationId) || !Array.isArray(input.stops) || !input.stops.length || input.stops.length > 32) {
        throw new BadRequestError('INVALID_RAILWAY_ROUTE');
    }
    var seen = new Set();
    for (var stop of input.stops) {
        if (!stop || !isId(stop.id) || seen.has(stop.id) ||
            (stop.kind !== 'pickup' && stop.kind !== 'process')) {
            throw new BadRequestError('INVALID_RAILWAY_STOP');
        }
        seen.add(stop.id);
    }

    var domain = require(__hooks + '/railway_domain.cjs');
    var plan;
    e.app.runInTransaction(function(tx) {
        var ownerId = e.auth.id;
        function ownedBuilding(id) {
            var record;
            try {
                record = tx.findRecordById('buildings', id);
            } catch (_) {
                record = tx.findFirstRecordByFilter('buildings', 'gameId = {:id} && ownerId = {:ownerId}', {id:id,ownerId:ownerId});
            }
            if (record.getString('ownerId') !== ownerId) throw new ForbiddenError('RAILWAY_BUILDING_FORBIDDEN');
            return record;
        }
        function tile(record) {
            var data = JSON.parse(record.getString('data') || '{}') || {};
            var hp = Number(record.get('maxHp')) > 0 ? Number(record.get('hp')) : data.hp;
            return {
                x:Number(record.get('x')), y:Number(record.get('y')),
                buildingId:Number(record.get('buildingId')), hp:hp,
                isConstructing:Boolean(record.get('isConstructing') || data.isConstructing || data.isUpgrading),
                isDestroying:Boolean(record.get('isDestroying') || data.isDestroying || data.isDestroyed || data.isDead),
            };
        }
        function validateBuilding(record) {
            if (record.isConstructing || record.isDestroying || (record.hp != null && record.hp <= 0)) {
                throw new ApiError(409,'RAILWAY_BUILDING_UNAVAILABLE');
            }
        }
        var stationRecord = ownedBuilding(input.stationId);
        var station = tile(stationRecord);
        if (station.buildingId !== 7980000) throw new ForbiddenError('RAILWAY_STATION_FORBIDDEN');
        validateBuilding(station);
        var targets = input.stops.map(function(stop) {
            var record = ownedBuilding(stop.id);
            var target = tile(record);
            validateBuilding(target);
            var production = domain.findRailwayProduction(target.buildingId);
            if (!production || (stop.kind === 'process' && !production.consumes.length)) {
                throw new BadRequestError('RAILWAY_PRODUCTION_UNSUPPORTED');
            }
            return {id:record.id,x:target.x,y:target.y,kind:stop.kind,name:production.name};
        });
        if (new Set(targets.map(function(target) {return target.id;})).size !== targets.length) {
            throw new BadRequestError('DUPLICATE_RAILWAY_STOP');
        }

        var railRecords = [];
        var pageSize = 500;
        for (var offset = 0; ; offset += pageSize) {
            var page = tx.findRecordsByFilter('buildings', 'ownerId = {:ownerId} && buildingId ~ {:prefix}',
                'id', pageSize, offset, {ownerId:ownerId,prefix:'50008'});
            railRecords.push.apply(railRecords,page);
            if (page.length < pageSize) break;
        }
        var route = domain.planRailTrip(domain.buildRailTiles(railRecords.map(tile)), station, targets);
        if (!route) throw new ApiError(409,'RAILWAY_ROUTE_DISCONNECTED');
        const now = Date.now();
        const player = tx.findRecordById('users', ownerId);
        const account = JSON.parse(player.getString('data') || '{}') || {};
        if (Math.max(Number(player.get('banEndTime')) || 0, Number(account.banEndTime) || 0) > now) {
            throw new ForbiddenError('RAILWAY_ACCOUNT_FORBIDDEN');
        }
        plan = {stationId:stationRecord.id,targets:targets,path:route.path,stops:route.stops};
        if (action === 'plan') return;
        const [train] = tx.findRecordsByFilter('railway_trains', 'stationId = {:station} && ownerId = {:owner}',
            '', 1, 0, {station:stationRecord.id,owner:ownerId});
        if (!train) throw new ApiError(409,'RAILWAY_TRAIN_REQUIRED');
        const [active] = tx.findRecordsByFilter('railway_trips', 'trainId = {:train} && phase != "delivered"',
            '', 1, 0, {train:train.id});
        if (active) throw new ApiError(409,'RAILWAY_TRIP_ACTIVE');
        const wagons = Number(train.get('wagons'));
        if (!Number.isSafeInteger(wagons) || wagons < 3 || wagons > 128) throw new ApiError(409,'INVALID_WAGON_COUNT');
        const trip = new Record(tx.findCollectionByNameOrId('railway_trips'));
        const nextAt = now + Math.max(1, route.stops[0]) * domain.RAILWAY_TILE_MS;
        trip.set('trainId',train.id);
        trip.set('phase','travelling');
        trip.set('stopIndex',0);
        trip.set('nextAt',nextAt);
        var manifest = Array(wagons).fill(null);
        if (input.takeFuel === true) {
            var fuel = 0;
            for (var target of targets) {
                if (target.kind !== 'process') continue;
                var targetRecord = tx.findRecordById('buildings',target.id);
                var recipe = domain.findRailwayProduction(Number(targetRecord.get('buildingId')));
                for (var ingredient of recipe.consumes) {
                    if (ingredient.id === 10009) fuel += ingredient.amount;
                }
            }
            if (fuel > 0) {
                var inventory = JSON.parse(player.getString('inventory') || 'null') || account.inventory || {};
                if ((Number(inventory[10009]) || 0) < fuel) throw new ApiError(409,'RAILWAY_FUEL_MISSING');
                inventory[10009] -= fuel;
                account.inventory = inventory;
                player.set('inventory',inventory);
                player.set('data',account);
                require(__hooks + '/economy_audit.js').saveAccount(tx,player,'railway.fuel',ownerId);
                manifest[0] = {10009:fuel};
            }
        }
        trip.set('manifest',manifest);
        trip.set('route',{...plan, legStartedAt:now});
        tx.save(trip);
        plan = {...plan,tripId:trip.id,phase:'travelling',nextAt:nextAt};
    });
    return e.json(200,plan);
}, $apis.requireAuth('users'), $apis.bodyLimit(8192));

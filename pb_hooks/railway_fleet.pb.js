routerAdd('POST', '/api/basingse/railway/fleet', function(e) {
    var input = e.requestInfo().body || {};
    var stationId = input.stationId;
    var action = input.action;
    if (typeof stationId !== 'string' || !stationId || stationId.length > 100 ||
        ['status', 'buy-train', 'buy-wagon'].indexOf(action) < 0) {
        throw new BadRequestError('INVALID_RAILWAY_REQUEST');
    }
    if (action === 'buy-wagon' && (!Number.isSafeInteger(input.expectedWagons) || input.expectedWagons < 3)) {
        throw new BadRequestError('INVALID_WAGON_COUNT');
    }

    var result;
    e.app.runInTransaction(function(tx) {
        var station;
        try {
            station = tx.findRecordById('buildings', stationId);
        } catch (_) {
            station = tx.findFirstRecordByFilter('buildings', 'gameId = {:stationId}', { stationId: stationId });
        }
        var ownerId = e.auth.id;
        if (Number(station.get('buildingId')) !== 7980000 || String(station.get('ownerId')) !== ownerId) {
            throw new ForbiddenError('RAILWAY_STATION_FORBIDDEN');
        }
        var stationData = JSON.parse(station.getString('data') || '{}') || {};
        var hp = Number(station.get('maxHp')) > 0 ? station.get('hp') : stationData.hp;
        if (station.get('isConstructing') || station.get('isDestroying') ||
            stationData.isConstructing || stationData.isUpgrading || stationData.isDestroying ||
            stationData.isDestroyed || stationData.isDead || (hp != null && Number(hp) <= 0)) {
            throw new ApiError(409, 'RAILWAY_STATION_UNAVAILABLE');
        }

        var filter = { stationId: station.id };
        var trains = tx.findRecordsByFilter('railway_trains', 'stationId = {:stationId}', '', 1, 0, filter);
        var train = trains[0];
        if (train && train.getString('ownerId') !== ownerId) throw new ForbiddenError('RAILWAY_TRAIN_FORBIDDEN');
        var wagons = train ? Number(train.get('wagons')) : 0;
        result = { stationId: station.id, wagons: wagons };
        if (action === 'status' && train) {
            var trip = tx.findRecordsByFilter('railway_trips', 'trainId = {:train}', '-created', 1, 0, {train:train.id})[0];
            if (trip) {
                result.trip = {
                    id:trip.id,phase:trip.getString('phase'),nextAt:Number(trip.get('nextAt')),
                    stopIndex:Number(trip.get('stopIndex')),blockedReason:trip.getString('blockedReason'),
                    manifest:JSON.parse(trip.getString('manifest')),
                    route:JSON.parse(trip.getString('route')),
                };
            }
        }
        if (action === 'status' || (train && action === 'buy-train')) return;

        var cost = 15000;
        if (action === 'buy-wagon') {
            if (wagons >= 128) throw new ApiError(409, 'RAILWAY_WAGON_LIMIT');
            if (!train) throw new ApiError(409, 'RAILWAY_TRAIN_REQUIRED');
            if (wagons !== input.expectedWagons) throw new ApiError(409, 'RAILWAY_FLEET_CHANGED');
            var active = tx.findRecordsByFilter('railway_trips', 'trainId = {:trainId} && phase != "delivered"', '', 1, 0,
                { trainId: train.id });
            if (active.length) throw new ApiError(409, 'RAILWAY_TRIP_ACTIVE');
            cost = 5000;
        }

        var player = tx.findRecordById('users', ownerId);
        var account = JSON.parse(player.getString('data') || '{}') || {};
        if (Math.max(Number(player.get('banEndTime')) || 0, Number(account.banEndTime) || 0) > Date.now()) {
            throw new ForbiddenError('RAILWAY_ACCOUNT_FORBIDDEN');
        }
        var gold = Number(player.get('gold'));
        if (!Number.isSafeInteger(gold) || gold < cost) throw new ApiError(409, 'RAILWAY_INSUFFICIENT_COINS');
        if (!train) {
            train = new Record(tx.findCollectionByNameOrId('railway_trains'));
            train.set('ownerId', ownerId);
            train.set('stationId', station.id);
        }
        wagons = action === 'buy-train' ? 3 : wagons + 1;
        train.set('wagons', wagons);
        tx.save(train);
        account.gold = gold - cost;
        player.set('gold', account.gold);
        player.set('data', account);
        require(__hooks + '/economy_audit.js').saveAccount(tx, player, 'railway.' + action, ownerId);
        result.wagons = wagons;
    });
    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(1024));

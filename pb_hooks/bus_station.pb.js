routerAdd('POST', '/api/basingse/bus-station', function(e) {
    const input = e.requestInfo().body || {};
    const buying = input.action === 'buy';
    if ((input.action !== 'status' && !buying) || typeof input.buildingId !== 'string' ||
        !input.buildingId || input.buildingId.length > 100 ||
        (buying && (typeof input.requestId !== 'string' ||
            !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestId)))) {
        throw new BadRequestError('INVALID_BUS_STATION_COMMAND');
    }
    const rules = require(__hooks + '/bus_station_rules.cjs');
    if (buying && !Object.prototype.hasOwnProperty.call(rules.prices, input.kind)) {
        throw new BadRequestError('INVALID_BUS_STATION_KIND');
    }
    let result;
    e.app.runInTransaction(function(tx) {
        let station;
        try { station = tx.findRecordById('buildings', input.buildingId); }
        catch (_) {
            station = tx.findFirstRecordByFilter('buildings',
                'gameId = {:id} && ownerId = {:owner}', {id: input.buildingId, owner: e.auth.id});
        }
        if (Number(station.get('buildingId')) !== 7980021 || station.getString('ownerId') !== e.auth.id) {
            throw new ForbiddenError('BUS_STATION_FORBIDDEN');
        }
        const data = JSON.parse(station.getString('data') || '{}') || {};
        let state = rules.readState(data);
        const confirmedRequest = Boolean(input.requestId && state.receipts[input.requestId]);
        if (buying && !confirmedRequest) {
            const hp = Number(station.get('maxHp')) > 0 ? station.get('hp') : data.hp;
            if (station.get('isConstructing') || station.get('isDestroying') ||
                data.isConstructing || data.isDestroying || data.isDestroyed ||
                (hp != null && Number(hp) <= 0)) {
                throw new ApiError(409, 'BUS_STATION_UNAVAILABLE');
            }
            const player = tx.findRecordById('users', e.auth.id);
            const account = JSON.parse(player.getString('data') || '{}') || {};
            if (Math.max(Number(player.get('banEndTime')) || 0, Number(account.banEndTime) || 0) > Date.now()) {
                throw new ForbiddenError('BUS_STATION_ACCOUNT_FORBIDDEN');
            }
            const price = rules.prices[input.kind];
            const gold = Number(player.get('gold'));
            if (!Number.isSafeInteger(gold) || gold < price) {
                throw new ApiError(409, 'BUS_STATION_INSUFFICIENT_COINS');
            }
            state = rules.purchase(state, input.kind, input.requestId).state;
            data.busStation = state;
            station.set('data', data);
            tx.save(station);
            account.gold = gold - price;
            player.set('gold', account.gold);
            player.set('data', account);
            require(__hooks + '/economy_audit.js').saveAccount(tx, player, 'bus-station.purchase', e.auth.id);
        } else if (buying && state.receipts[input.requestId] !== input.kind) {
            throw new ApiError(409, 'BUS_STATION_REQUEST_REUSED');
        }
        result = {
            fleet: state.fleet, staff: state.staff, spent: state.spent,
            confirmedRequest: buying || confirmedRequest,
        };
    });
    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(2048));

// An older client may PATCH the whole building with an older data JSON.
onRecordUpdateRequest(function(e) {
    const body = e.requestInfo().body || {};
    if (body.data === undefined && body.buildingId === undefined) return e.next();
    const incomingRaw = e.record.getString('data') || '';
    const previous = e.record.original && e.record.original();
    if (!incomingRaw.includes('busStation') && Number(e.record.get('buildingId')) !== 7980021 &&
        Number(previous && previous.get('buildingId')) !== 7980021) return e.next();
    const original = e.app;
    try {
        return original.runInTransaction(function(tx) {
            e.app = tx;
            const live = tx.findRecordById('buildings', e.record.id);
            const saved = JSON.parse(live.getString('data') || '{}') || {};
            const incoming = JSON.parse(incomingRaw || '{}') || {};
            const liveIsStation = Number(live.get('buildingId')) === 7980021;
            if (liveIsStation && Number(e.record.get('buildingId')) !== 7980021 && saved.busStation) {
                throw new ApiError(409, 'BUS_STATION_TYPE_LOCKED');
            }
            if (liveIsStation && saved.busStation !== undefined) incoming.busStation = saved.busStation;
            else delete incoming.busStation;
            e.record.set('data', incoming);
            return e.next();
        });
    } finally {
        e.app = original;
    }
}, 'buildings');

onRecordCreateRequest(function(e) {
    const raw = e.record.getString('data') || '';
    if (!raw.includes('busStation')) return e.next();
    const data = JSON.parse(raw || '{}') || {};
    delete data.busStation;
    e.record.set('data', data);
    return e.next();
}, 'buildings');

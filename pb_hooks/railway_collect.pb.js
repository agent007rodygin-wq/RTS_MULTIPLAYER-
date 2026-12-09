routerAdd('POST', '/api/basingse/railway/collect', function(e) {
    var requests = (e.requestInfo().body || {}).buildings;
    if (!Array.isArray(requests) || requests.length < 1 || requests.length > 32 ||
        requests.some(function(item) {
            return !item || typeof item.id !== 'string' || !item.id || item.id.length > 100 ||
                !Number.isSafeInteger(item.buildingId) || !Number.isSafeInteger(item.endTime) || item.endTime < 0;
        })) {
        throw new BadRequestError('INVALID_MANUAL_PRODUCTION_REQUEST');
    }
    var owner = e.auth.id;
    var domain = require(__hooks + '/railway_domain.cjs');
    var claims = require(__hooks + '/railway_production_utils.cjs');
    var results = [];
    var buildings = [];
    e.app.runInTransaction(function(tx) {
        var player = tx.findRecordById('users', owner);
        var account = JSON.parse(player.getString('data') || '{}') || {};
        var now = Date.now();
        if (Math.max(Number(player.get('banEndTime')) || 0, Number(account.banEndTime) || 0) > now) {
            throw new ForbiddenError('RAILWAY_ACCOUNT_FORBIDDEN');
        }
        var inventory = JSON.parse(player.getString('inventory') || 'null') || account.inventory || {};
        for (var request of requests) {
            var recipe = domain.findRailwayProduction(request.buildingId);
            if (!recipe) continue;
            var record = tx.findRecordsByFilter('buildings',
                'ownerId = {:owner} && (id = {:id} || gameId = {:id})', '', 1, 0, {owner:owner,id:request.id})[0];
            if (!record) continue;
            var claimed = claims.claimReadyProduction(tx,owner,record.id,request.buildingId,request.endTime,now);
            // claimReadyProduction loads its own Record; reread its saved state in this transaction.
            var confirmed = claimed ? tx.findRecordById('buildings', record.id) : record;
            var data = JSON.parse(confirmed.getString('data') || '{}') || {};
            buildings.push({
                id: request.id,
                ownerId: owner,
                buildingId: Number(confirmed.get('buildingId') || data.buildingId),
                workState: confirmed.getString('workState') || data.workState || 'idle',
                workEndTime: Number(confirmed.get('workEndTime') || data.workEndTime || 0),
                updated: confirmed.getString('updated'),
            });
            if (!claimed) continue;
            var items = domain.rollRailwayProduction(recipe);
            for (var id of Object.keys(items)) {
                var amount = (Number(inventory[id]) || 0) + items[id];
                if (!Number.isSafeInteger(amount) || amount < 0) throw new ApiError(409,'PRODUCTION_INVENTORY_OVERFLOW');
                inventory[id] = amount;
            }
            results.push({id:request.id,items:items});
        }
        if (!results.length) return;
        account.inventory = inventory;
        player.set('inventory',inventory);
        player.set('data',account);
        require(__hooks + '/economy_audit.js').saveAccount(tx,player,'production.manual',owner);
    });
    return e.json(200,{collected:results,buildings:buildings});
}, $apis.requireAuth('users'), $apis.bodyLimit(8192));

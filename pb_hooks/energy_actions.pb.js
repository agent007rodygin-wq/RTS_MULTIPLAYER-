routerAdd('POST', '/api/basingse/energy-buy', function(e) {
    var amount = Number((e.requestInfo().body || {}).amount);
    var packages = {100: 1, 250: 2, 450: 3, 700: 4};
    var cost = packages[amount];
    if (!cost) throw new BadRequestError('INVALID_ENERGY_PACK');
    var result;
    e.app.runInTransaction(function(tx) {
        var player = tx.findRecordById('users', e.auth.id);
        var rubies = Number(player.get('rubies')) || 0;
        if (rubies < cost) throw new BadRequestError('INSUFFICIENT_RUBIES');
        var energy = Math.max(0, Number(player.get('energy')) || 0) + amount;
        var data = JSON.parse(player.getString('data') || '{}') || {};
        data.rubies = rubies - cost;
        data.energy = energy;
        player.set('rubies', data.rubies);
        player.set('energy', energy);
        player.set('data', data);
        require(__hooks + "/economy_audit.js").saveAccount(tx, player, "energy.buy", e.auth.id);
        result = { energy: energy, rubies: data.rubies, updated: player.getString('updated') };
    });
    return e.json(200, result);
}, $apis.requireAuth('users'));

routerAdd('POST', '/api/basingse/energy-spend-theft', function(e) {
    var targetId = (e.requestInfo().body || {}).targetId;
    if (typeof targetId !== 'string' || !targetId || targetId.length > 100) throw new BadRequestError('THEFT_UNAVAILABLE');
    var result;
    e.app.runInTransaction(function(tx) {
        var player = tx.findRecordById('users', e.auth.id);
        var energy = Number(player.get('energy')) || 0;
        var cost = 80;
        var data = JSON.parse(player.getString('data') || '{}') || {};
        var banUntil = Math.max(Number(player.get('banEndTime')) || 0, Number(data.banEndTime) || 0);
        if (banUntil > Date.now() || Number(player.get('level')) < 2) throw new BadRequestError('THEFT_UNAVAILABLE');
        if (energy < cost) throw new BadRequestError('INSUFFICIENT_ENERGY');
        var target;
        try { target = tx.findRecordById('buildings', targetId); } catch (_) {
            try {
                target = tx.findFirstRecordByFilter('buildings', 'gameId = {:id}', { id: targetId });
            } catch (_) { throw new BadRequestError('THEFT_UNAVAILABLE'); }
        }
        var targetData = JSON.parse(target.getString('data') || '{}') || {};
        var buildingId = Number(target.get('buildingId')) || Number(targetData.buildingId) || 0;
        var maxGardenStages = [931];
        if (maxGardenStages.indexOf(buildingId) === -1) throw new BadRequestError('THEFT_UNAVAILABLE');
        var workState = targetData.workState;
        if (!target.getString('ownerId') || target.getString('ownerId') === e.auth.id ||
            targetData.isConstructing || targetData.isDestroying ||
            (targetData.hp != null && Number(targetData.hp) <= 0) ||
            (workState !== 'finished' && !(workState === 'working' &&
                Number(targetData.workEndTime) > 0 && Number(targetData.workEndTime) <= Date.now()))) {
            throw new BadRequestError('THEFT_UNAVAILABLE');
        }
        data.energy = energy - cost;
        player.set('energy', data.energy);
        player.set('data', data);
        require(__hooks + "/economy_audit.js").saveAccount(tx, player, "energy.theft", e.auth.id);
        result = { energy: data.energy, updated: player.getString('updated') };
    });
    return e.json(200, result);
}, $apis.requireAuth('users'));

routerAdd('POST', '/api/basingse/explosion/start', function(e) {
    var input = e.requestInfo().body || {};
    var weapon = Number.isSafeInteger(input.resourceId) && require(__hooks + '/explosion_utils.js').weapons[input.resourceId];
    var quantity = input.quantity;
    var commandId = input.commandId;
    var detonator = input.detonator || 0;
    if (typeof input.targetId !== 'string' || !input.targetId || input.targetId.length > 100 ||
        (commandId != null && (typeof commandId !== 'string' || !/^[a-f0-9-]{36}$/.test(commandId))) ||
        !weapon || !Number.isSafeInteger(quantity) || quantity < 1 ||
        [0, 10017, 10045].indexOf(detonator) === -1) {
        throw new BadRequestError('INVALID_EXPLOSION');
    }
    var outcome;
    e.app.runInTransaction(function(tx) {
        var now = Date.now();
        var player = tx.findRecordById('users', e.auth.id);
        var playerData = JSON.parse(player.getString('data') || '{}') || {};
        if (Math.max(Number(player.get('banEndTime')) || 0, Number(playerData.banEndTime) || 0) > now) {
            throw new ForbiddenError('EXPLOSION_BANNED');
        }
        var target;
        try {
            target = tx.findRecordById('buildings', input.targetId);
        } catch (_) {
            target = tx.findFirstRecordByFilter('buildings', 'gameId = {:id}', {id: input.targetId});
        }
        var type = Number(target.get('buildingId'));
        if (type === 50004 || type === 50005) throw new BadRequestError('EXPLOSION_TARGET_UNAVAILABLE');
        var targetData = JSON.parse(target.getString('data') || '{}') || {};
        var targetState = Object.assign({}, targetData);
        ['hp', 'maxHp', 'isConstructing', 'constructionEndTime', 'isDestroying', 'destructionEndTime', 'destructionExpiresAt']
            .forEach(function(field) {
                try {
                    var value = target.get(field);
                    if (value !== undefined && value !== null && value !== '') targetState[field] = value;
                } catch (_) {}
            });
        var hp = Number(targetState.hp) || 0;
        var maxHp = Number(targetState.maxHp) || 0;
        var constructingUntil = Number(targetState.constructionEndTime) || 0;
        var destroyingUntil = Math.max(Number(targetState.destructionEndTime) || 0, Number(targetState.destructionExpiresAt) || 0);
        var isConstructing = Boolean(targetState.isConstructing) && (!constructingUntil || constructingUntil > now);
        var isDestroying = Boolean(targetState.isDestroying) && (!destroyingUntil || destroyingUntil > now);
        var durabilityCatalog = {};
        try { durabilityCatalog = require(__hooks + '/building_durability_catalog.js') || {}; } catch (_) {}
        var catalogDurability = Number(durabilityCatalog[String(type)] || durabilityCatalog[type]) || (type === 70001 ? 5 : type === 70005 ? 80 : 100);
        if (hp <= 0 && Number(targetData.hp) > 0) hp = Number(targetData.hp);
        if (maxHp <= 0 && Number(targetData.maxHp) > 0) maxHp = Number(targetData.maxHp);
        if (hp <= 0 && maxHp <= 0 && !isDestroying) {
            if (hp === 0 && maxHp === 0 && catalogDurability &&
                !(Number(target.get('pendingDamage')) > 0 || Number(targetData.pendingDamage) > 0) &&
                destroyingUntil <= now) {
                hp = maxHp = catalogDurability;
            }
        }
        if (hp <= 0 || isConstructing || isDestroying) {
            throw new BadRequestError('EXPLOSION_TARGET_UNAVAILABLE');
        }
        var inventory = JSON.parse(player.getString('inventory') || 'null') || playerData.inventory || {};
        var gold = Number(player.get('gold'));
        var energy = Number(player.get('energy'));
        var costGold = weapon.goldPerItem * quantity;
        var costEnergy = weapon.energyPerItem * quantity;
        if (!Number.isSafeInteger(costGold) || !Number.isSafeInteger(costEnergy)) throw new BadRequestError('INVALID_EXPLOSION');
        if (gold < costGold) throw new BadRequestError('EXPLOSION_INSUFFICIENT_GOLD');
        if (energy < costEnergy) throw new BadRequestError('EXPLOSION_INSUFFICIENT_ENERGY');
        if ((Number(inventory[input.resourceId]) || 0) < quantity) throw new BadRequestError('EXPLOSION_INSUFFICIENT_ITEMS');
        if (detonator && !(Number(inventory[detonator]) >= 1)) throw new BadRequestError('EXPLOSION_INSUFFICIENT_DETONATOR');

        var effectiveHp = Math.max(1, hp + (Number(targetData.shieldHp) || 0) +
            (Number(targetData.defenseHp == null ? targetData.armor : targetData.defenseHp) || 0));
        var multiplier = Number(detonator) === 10045 ? 0.5 : Number(detonator) === 10017 ? 0.75 : 1;
        var durationMs = Math.max(1000, weapon.timePerItem * quantity * multiplier * 1000);
        var expiry = now + durationMs;
        if (!Number.isSafeInteger(expiry)) throw new BadRequestError('INVALID_EXPLOSION');
        var damage = Math.max(weapon.minDamage, Math.round(effectiveHp * weapon.baseDamageRatio)) * quantity;
        var patch = {
            hp: hp, maxHp: maxHp, isDestroying: true, destructionStartedAt: now,
            // Construction timers can expire while the owner is offline; clear
            // that stale flag on the accepted action so it cannot keep flickering
            // in snapshots or reject the next action.
            isConstructing: false, constructionEndTime: null,
            destructionEndTime: expiry, destructionExpiresAt: expiry, destructionDurationMs: durationMs,
            destructionMaxLifetimeMs: Math.max(durationMs, 86400000), destructionStatus: 'active',
            pendingDamage: damage, destructionCharge: {resourceId: Number(input.resourceId), startedAt: now},
            initiatorId: player.id
        };
        if (commandId) patch.destructionCharge.commandId = commandId;
        var rule = target.collection().updateRule;
        var info = e.requestInfo();
        info.body = Object.assign({data: patch}, patch);
        if (rule == null || !tx.canAccessRecord(target, info, rule)) {
            throw new ForbiddenError('EXPLOSION_TARGET_UNAVAILABLE');
        }
        ['hp', 'maxHp', 'isDestroying', 'destructionEndTime', 'pendingDamage', 'initiatorId'].forEach(function(field) {
            try { target.set(field, patch[field]); } catch (_) {}
        });
        target.set('data', Object.assign(targetData, patch));
        tx.save(target);

        inventory[input.resourceId] -= quantity;
        if (detonator) inventory[detonator] -= 1;
        var balances = {gold: gold - costGold, energy: energy - costEnergy, inventory: inventory};
        Object.keys(balances).forEach(function(field) { player.set(field, balances[field]); });
        player.set('data', Object.assign(playerData, balances));
        require(__hooks + '/economy_audit.js').withContext(tx, {source: 'explosion.charge', actor: player.id}, function() {
            tx.save(player);
        });
        outcome = {building: patch, balances: balances, accountUpdated: player.getString('updated')};
    });
    return e.json(200, outcome);
}, $apis.requireAuth('users'));

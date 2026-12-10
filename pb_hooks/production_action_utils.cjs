var domain = require('./garden_theft_domain.cjs');
var garden = require('./garden_theft_utils.cjs');

var BANDIT_CASTLE_IDS = { 200: 1, 201: 1, 202: 1, 203: 1 };
var QUEEN_SUPER_RESOURCE_IDS = { 10003: 1, 10004: 1, 10011: 1, 10021: 1, 10024: 1, 10042: 1, 10043: 1 };

function setBuildingStage(record, values, nextId) {
    var def = domain.gardenDefinition(nextId);
    if (!def) return;
    var max = Number(record.get('maxHp')) || Number(values.maxHp) || Number(def.stats.durability) || 100;
    var hp = Number(record.get('maxHp')) > 0 ? Number(record.get('hp')) : Number(values.hp !== undefined ? values.hp : max);
    var nextMax = Number(def.stats.durability) || max;
    values.buildingId = String(nextId);
    values.type = def.type;
    values.maxHp = nextMax;
    values.hp = Math.max(1, nextMax - Math.max(0, max - hp));
    record.set('buildingId', String(nextId));
    if (values.type !== undefined) record.set('type', values.type);
    record.set('maxHp', values.maxHp);
    record.set('hp', values.hp);
}

function applyProductionTax(tx, player, target, gold, now) {
    var zone = target.getString('zoneId');
    if (!zone || !gold) return gold;
    var structures = tx.findRecordsByFilter(
        'buildings',
        'zoneId = {:zone} && (buildingId = "801" || buildingId = "214" || buildingId = "215" || buildingId = "216" || buildingId = "200" || buildingId = "201" || buildingId = "202" || buildingId = "203")',
        '',
        0,
        0,
        { zone: zone }
    ).filter(function (row) { return garden.live(row, now); });
    var tower = structures.find(function (row) {
        return domain.isWatchtowerId(garden.buildingId(row, garden.data(row)));
    });
    if (!tower) return gold;
    var towerData = garden.data(tower);
    var rawRate = Number(towerData.taxRate) || 0;
    if (rawRate <= 0) return gold;
    var rate = Math.min(domain.getWatchtowerTaxLimit(garden.buildingId(tower, towerData)), Math.max(0, rawRate));
    var net = Math.floor(gold * (1 - rate / 100));
    var castle = structures.find(function (row) {
        return Boolean(BANDIT_CASTLE_IDS[garden.buildingId(row, garden.data(row))]);
    });
    if (castle && gold > net) {
        var bank = garden.data(castle);
        bank.bank = (Number(bank.bank) || 0) + (gold - net);
        castle.set('data', bank);
        tx.save(castle);
    }
    return net;
}

function action(tx, player, values, request, now, random, hooks, deps) {
    random = random || Math.random;
    deps = deps || {};
    if (Math.max(Number(player.get('banEndTime')) || 0, Number(values.banEndTime) || 0) > now) {
        throw new ForbiddenError('PRODUCTION_FORBIDDEN');
    }

    var reqAction = request && request.action;
    if (reqAction !== 'start' && reqAction !== 'collect') {
        throw new BadRequestError('INVALID_PRODUCTION_ACTION');
    }

    var target;
    try {
        target = garden.findTarget(tx, request.targetId);
    } catch (_) {
        throw new BadRequestError('PRODUCTION_UNAVAILABLE');
    }
    if (!target) throw new BadRequestError('PRODUCTION_UNAVAILABLE');

    var ownerId = String(target.getString('ownerId') || '');
    if (ownerId !== String(player.id)) {
        throw new ForbiddenError('PRODUCTION_FORBIDDEN');
    }

    var buildingData = garden.data(target);
    var bid = garden.buildingId(target, buildingData);
    if (domain.isSupportedGarden(bid)) {
        throw new BadRequestError('PRODUCTION_USE_GARDEN_ACTION');
    }
    if (BANDIT_CASTLE_IDS[bid] || !garden.live(target, now)) {
        throw new BadRequestError('PRODUCTION_UNAVAILABLE');
    }

    var def = domain.gardenDefinition(bid);
    if (!def || !domain.isProductiveBuilding(def)) {
        throw new BadRequestError('PRODUCTION_UNAVAILABLE');
    }

    var state = garden.read(target, buildingData, 'workState');
    var end = Number(garden.read(target, buildingData, 'workEndTime')) || 0;
    var queen = typeof deps.isQueen === 'function'
        ? Boolean(deps.isQueen(tx, player.id))
        : (require(hooks + '/royal_server_utils.js').royalGetQueenId(tx) === player.id);
    var persistAccount = typeof deps.saveAccount === 'function' ? deps.saveAccount : garden.saveAccount;

    if (reqAction === 'collect') {
        if (!state || state === 'idle') {
            return {
                collected: false,
                alreadyCollected: true,
                gold: 0,
                items: {},
                inventory: garden.inventorySnapshot(player, values),
                userGold: Number(player.get('gold')) || 0,
                updated: player.getString('updated'),
                building: garden.snapshot(target, buildingData),
            };
        }
        if (!garden.ready(target, buildingData, now)) {
            return {
                collected: false,
                notReady: true,
                gold: 0,
                items: {},
                inventory: garden.inventorySnapshot(player, values),
                userGold: Number(player.get('gold')) || 0,
                updated: player.getString('updated'),
                building: garden.snapshot(target, buildingData),
            };
        }

        var items = {};
        var produces = (def.stats && def.stats.produces) || [];
        for (var i = 0; i < produces.length; i++) {
            var prod = produces[i];
            var pAmt = Number(prod.amount) || 0;
            if (pAmt > 0) items[prod.id] = (items[prod.id] || 0) + pAmt;
        }
        var sometimesProduces = (def.stats && def.stats.sometimesProduces) || [];
        for (var j = 0; j < sometimesProduces.length; j++) {
            var sp = sometimesProduces[j];
            var bonus = queen && QUEEN_SUPER_RESOURCE_IDS[sp.id] ? 1 : 0;
            if (random() * 100 < (Number(sp.chance) || 0) + bonus) {
                var sAmt = Math.max(1, Number(sp.amount) || 1);
                items[sp.id] = (items[sp.id] || 0) + sAmt;
            }
        }

        var baseGold = Math.max(0, Number(domain.calculateBuildingBaseGoldYield(bid, def)) || 0);
        var gold = (request.applyTax && baseGold > 0 && !queen)
            ? applyProductionTax(tx, player, target, baseGold, now)
            : baseGold;

        var nextBid = Number(domain.calculateNextCropBuildingId(bid)) || bid;
        if (nextBid !== bid) {
            setBuildingStage(target, buildingData, nextBid);
        }
        delete buildingData.railwayCycleEndsAt;
        garden.writeWork(target, buildingData, 'idle', 0);
        tx.save(target);

        if (gold > 0 || Object.keys(items).length > 0) {
            persistAccount(tx, player, values, { gold: gold, items: items }, 'production.collect', hooks);
        }

        return {
            collected: true,
            gold: gold,
            items: items,
            inventory: garden.inventorySnapshot(player, values),
            userGold: Number(player.get('gold')) || 0,
            updated: player.getString('updated'),
            building: garden.snapshot(target, buildingData),
        };
    }

    // reqAction === 'start'
    if (!def.stats || !Number(def.stats.workTimeSeconds)) {
        throw new BadRequestError('PRODUCTION_UNAVAILABLE');
    }
    if (state === 'working' && end > now) {
        return {
            started: false,
            alreadyWorking: true,
            inventory: garden.inventorySnapshot(player, values),
            userGold: Number(player.get('gold')) || 0,
            updated: player.getString('updated'),
            building: garden.snapshot(target, buildingData),
        };
    }
    if (state === 'finished' || (state === 'working' && end > 0 && end <= now)) {
        return {
            started: false,
            readyToCollect: true,
            inventory: garden.inventorySnapshot(player, values),
            userGold: Number(player.get('gold')) || 0,
            updated: player.getString('updated'),
            building: garden.snapshot(target, buildingData),
        };
    }

    var capacity = garden.freeWorkers(tx, player, now, queen);
    var requiredWorkers = Number(def.stats.takesPopulation) || 0;
    if (capacity.free < requiredWorkers) {
        throw new BadRequestError('PRODUCTION_NO_WORKERS');
    }

    var stock = garden.inventorySnapshot(player, values);
    var consumes = def.stats.consumes || [];
    var costs = {};
    for (var k = 0; k < consumes.length; k++) {
        var req = consumes[k];
        var reqAmount = Number(req.amount) || 0;
        if (reqAmount <= 0) continue;
        if ((Number(stock[req.id]) || 0) < reqAmount) {
            throw new BadRequestError('PRODUCTION_MISSING_RESOURCE');
        }
        costs[req.id] = -reqAmount;
    }

    var effectiveSec = domain.getEffectiveBuildingWorkTimeSeconds(
        bid,
        def.stats.workTimeSeconds,
        values.scienceResearches,
        def.name,
        queen ? -1 : capacity.obelisk
    );
    var workEndTime = now + Math.max(1, Number(effectiveSec) || 1) * 1000;

    if (garden.read(target, buildingData, 'isConstructing')) {
        target.set('isConstructing', false);
        buildingData.isConstructing = false;
    }
    garden.writeWork(target, buildingData, 'working', workEndTime);
    tx.save(target);

    if (Object.keys(costs).length > 0) {
        persistAccount(tx, player, values, { items: costs }, 'production.start', hooks);
    }

    return {
        started: true,
        inventory: garden.inventorySnapshot(player, values),
        userGold: Number(player.get('gold')) || 0,
        updated: player.getString('updated'),
        building: garden.snapshot(target, buildingData),
    };
}

module.exports = {
    action: action,
    setBuildingStage: setBuildingStage,
};

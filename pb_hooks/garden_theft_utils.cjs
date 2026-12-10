var domain = require('./garden_theft_domain.cjs');

function data(record) {
    return JSON.parse(record.getString('data') || '{}') || {};
}

function read(record, values, field) {
    var top = record.get(field);
    return top == null || top === '' ? values[field] : top;
}

function buildingId(record, values) {
    var raw = record.get('buildingId');
    var n = Number(raw);
    var dn = Number((values || data(record)).buildingId);
    if (Number.isFinite(dn) && dn > 0) {
        if (!Number.isFinite(n) || n <= 0 || n !== dn) {
            record.set('buildingId', String(dn));
            return dn;
        }
    }
    return Number.isFinite(n) ? n : 0;
}
function live(record, now) {
    var values = data(record);
    var constructing = Boolean(read(record, values, 'isConstructing'));
    if (constructing) {
        var end = Number(read(record, values, 'constructionEndTime')) || 0;
        if (now && end > 0 && now >= end) constructing = false;
    }
    var destroying = Boolean(read(record, values, 'isDestroying'));
    if (destroying) {
        var dEnd = Number(read(record, values, 'destructionEndTime')) || 0;
        if (now && dEnd > 0 && now >= dEnd) destroying = false;
    }
    return !constructing && !destroying &&
        !(Number(record.get('maxHp')) > 0 && Number(record.get('hp')) <= 0) &&
        !(Number(values.maxHp) > 0 && Number(values.hp) <= 0 && !Number(record.get('maxHp')));
}

function findTarget(tx, id) {
    if (typeof id !== 'string' || !id || id.length > 100) throw new BadRequestError('GARDEN_UNAVAILABLE');
    try { return tx.findRecordById('buildings', id); }
    catch (_) { return tx.findFirstRecordByFilter('buildings', 'gameId = {:id}', {id:id}); }
}

function ready(record, values, now) {
    var end = Number(read(record, values, 'workEndTime'));
    var state = read(record, values, 'workState');
    return state === 'finished' || (state === 'working' && end > 0 && end <= now);
}

function setStage(record, values, id) {
    var definition = domain.gardenDefinition(id);
    var max = Number(record.get('maxHp')) || Number(values.maxHp) || definition.stats.durability;
    var hp = Number(record.get('maxHp')) > 0 ? Number(record.get('hp')) : Number(values.hp ?? max);
    var nextMax = definition.stats.durability;
    values.buildingId = String(id);
    values.type = definition.type;
    values.maxHp = nextMax;
    values.hp = Math.max(1, nextMax - Math.max(0,max-hp));
    for (var field of ['buildingId','type','maxHp','hp']) record.set(field, values[field]);
    delete values.gardenBlockedVisitors;
    delete values.gardenHarvestPhase;
}

function writeWork(record, values, state, end) {
    record.set('workState', state);
    record.set('workEndTime', end || 0);
    values.workState = state;
    if (end) values.workEndTime = end;
    else delete values.workEndTime;
    if (state !== 'working') delete values.gardenWorkerId;
    record.set('data', values);
}

function completeReset(record, values) {
    var base = domain.getGardenBedBaseStage(buildingId(record));
    if (!base || values.gardenHarvestPhase !== 'resetting') return false;
    setStage(record, values, base);
    writeWork(record, values, 'idle', 0);
    return true;
}

function hasDen(tx, owner) {
    return tx.findRecordsByFilter('buildings', 'ownerId = {:owner} && buildingId = "6000"',
        '', 0, 0, {owner:owner}).some(live);
}

function isOnline(tx, owner, now) {
    return tx.findRecordsByFilter('presence', 'gameId = {:owner} || id = {:owner} || userId = {:owner}',
        '', 0, 0, {owner:owner}).some(row => Number(row.get('lastSeen')) >= now-60000);
}

function skills(values) { return values.gardenTheftSkills || {}; }

function inventorySnapshot(player, values) {
    var stored = JSON.parse(player.getString('inventory') || 'null');
    var inventory = stored || values.inventory || {};
    return inventory && typeof inventory === 'object' && !Array.isArray(inventory) ? inventory : {};
}

function buy(tx, player, values, skill, hooks) {
    if (!Object.prototype.hasOwnProperty.call(domain.GARDEN_SKILL_COSTS, skill) || !hasDen(tx, player.id)) {
        throw new BadRequestError('GARDEN_SKILL_UNAVAILABLE');
    }
    var learned = skills(values);
    var price = domain.GARDEN_SKILL_COSTS[skill];
    if (learned[skill]) return {skills:learned, spent:0};
    if (skill === 'help' && !learned.master) throw new BadRequestError('GARDEN_MASTER_REQUIRED');
    if (Number(player.get('gold')) < price) throw new BadRequestError('GARDEN_NOT_ENOUGH_GOLD');
    learned[skill] = true;
    values.gardenTheftSkills = learned;
    saveAccount(tx, player, values, {gold:-price}, 'garden.skill', hooks);
    return {skills:learned, spent:price};
}

function saveAccount(tx, player, values, changes, source, hooks) {
    for (var field of ['gold','glory','energy']) {
        if (!changes[field]) continue;
        var value = (Number(player.get(field)) || 0) + changes[field];
        player.set(field, value);
        values[field] = value;
    }
    if (changes.items) {
        var inventory = JSON.parse(player.getString('inventory') || 'null') || values.inventory || {};
        for (var id in changes.items) inventory[id] = (Number(inventory[id]) || 0) + changes.items[id];
        values.inventory = inventory;
        player.set('inventory', inventory);
    }
    if (changes.theft) {
        values.theftsCommitted = (Number(values.theftsCommitted) || 0) + 1;
        require(hooks+'/clan_contribution.cjs').addCoins(player, values, changes.gold);
    }
    player.set('data', values);
    require(hooks+'/economy_audit.js').saveAccount(tx, player, source, player.id);
}

var superItems = [10003,10004,10011,10021,10024,10042,10043];

function rewards(definition, stealing, caught, random) {
    var items = {};
    function add(item, amount) {
        if (caught) amount = superItems.indexOf(item.id) >= 0
            ? (random() < .5 ? amount : 0) : Math.floor(amount/2);
        if (amount > 0) items[item.id] = (items[item.id] || 0) + amount;
    }
    for (var item of definition.stats.produces || []) add(item, item.amount || 0);
    for (var item of definition.stats.sometimesProduces || []) {
        if (random()*100 < (item.chance || 0)) add(item, stealing ? item.amount || 1 : 1);
    }
    return {gold:domain.calculateBuildingBaseGoldYield(definition.id, definition), items:items,
        glory:stealing ? (caught ? 10 : 25) : 0};
}

function applyTheftTax(tx, player, target, gold, hooks) {
    var zone = target.getString('zoneId');
    if (!zone || !gold || require(hooks+'/royal_server_utils.js').royalGetQueenId(tx) === player.id) return gold;
    var structures = tx.findRecordsByFilter('buildings',
        'zoneId = {:zone} && (buildingId = "801" || buildingId = "214" || buildingId = "215" || buildingId = "216" || buildingId = "200" || buildingId = "201" || buildingId = "202" || buildingId = "203")',
        '',0,0,{zone:zone}).filter(live);
    var tower = structures.find(row=>domain.isWatchtowerId(buildingId(row)));
    if (!tower) return gold;
    var rate = Math.min(domain.getWatchtowerTaxLimit(buildingId(tower)), Math.max(0, Number(data(tower).taxRate) || 0));
    var net = Math.floor(gold*(1-rate/100));
    var castle = structures.find(row=>[200,201,202,203].indexOf(buildingId(row)) >= 0);
    if (castle && gold > net) {
        var bank = data(castle);
        bank.bank = (Number(bank.bank) || 0) + gold-net;
        castle.set('data', bank);
        tx.save(castle);
    }
    return net;
}

var _hasModernBuildingsSchema = null;
function hasModernBuildingsSchema(tx) {
    if (_hasModernBuildingsSchema !== null) return _hasModernBuildingsSchema;
    var fields = tx.findCollectionByNameOrId('buildings').fields;
    var legacyColumns = ['hp', 'maxHp', 'isDestroying', 'isConstructing', 'workState', 'workEndTime'];
    _hasModernBuildingsSchema = !legacyColumns.some(function (field) { return fields.getByName(field); });
    return _hasModernBuildingsSchema;
}

function capacityRows(tx, owner, now) {
    if (typeof arrayOf === 'function' && hasModernBuildingsSchema(tx)) {
        // Keep these expressions aligned with the installed garden-worker index.
        var deadline = "(CASE WHEN json_valid(data) THEN JSON_EXTRACT(data, '$.workEndTime') ELSE JSON_EXTRACT(json_object('pb', data), '$.pb.workEndTime') END)";
        var worker = "(CASE WHEN json_valid(data) THEN JSON_EXTRACT(data, '$.gardenWorkerId') ELSE JSON_EXTRACT(json_object('pb', data), '$.pb.gardenWorkerId') END)";
        var rows = arrayOf(new DynamicModel({
            ownerId: '',
            effBuildingId: 0,
            constructing: 0,
            workState: '',
            activeWork: 0,
            workerId: '',
            harvestPhase: '',
            rowCount: 0,
        }));
        tx.db().newQuery(
            "SELECT ownerId, " +
            "CAST(COALESCE(NULLIF(CAST(JSON_EXTRACT(data, '$.buildingId') AS INTEGER), 0), CAST(buildingId AS INTEGER), 0) AS INTEGER) AS effBuildingId, " +
            "CASE WHEN JSON_EXTRACT(data, '$.isConstructing') THEN 1 ELSE 0 END AS constructing, " +
            "CAST(COALESCE(JSON_EXTRACT(data, '$.workState'), '') AS TEXT) AS workState, " +
            "CASE WHEN COALESCE(CAST(JSON_EXTRACT(data, '$.workEndTime') AS REAL), 0) > {:now} THEN 1 ELSE 0 END AS activeWork, " +
            "CAST(COALESCE(JSON_EXTRACT(data, '$.gardenWorkerId'), '') AS TEXT) AS workerId, " +
            "CAST(COALESCE(JSON_EXTRACT(data, '$.gardenHarvestPhase'), '') AS TEXT) AS harvestPhase, " +
            "COUNT(*) AS rowCount " +
            "FROM buildings " +
            "WHERE COALESCE(CAST(JSON_EXTRACT(data, '$.isDestroying') AS INTEGER), 0) = 0 " +
            "AND (ownerId = {:owner} OR (" + worker + " = {:owner} AND " + deadline + " > {:now})) " +
            "GROUP BY ownerId, effBuildingId, constructing, workState, activeWork, workerId, harvestPhase"
        ).bind({owner: owner, now: now}).all(rows);
        return rows;
    }
    return tx.findRecordsByFilter('buildings',
        'ownerId = {:owner} || (data.workEndTime > {:now} && data.gardenWorkerId = {:owner})','',0,0,{owner:owner,now:now});
}

function freeWorkers(tx, player, now, queen) {
    var employed = 0, limit = queen ? 50 : 0, obelisk = false;
    var owner = player.id;
    var records = capacityRows(tx, owner, now);
    for (var row of records) {
        if (typeof row.rowCount === 'number' && row.rowCount > 0) {
            var aggDef = domain.gardenDefinition(Number(row.effBuildingId));
            if (!aggDef) continue;
            var count = row.rowCount;
            var aggOwned = row.ownerId === owner;
            var aggConstructing = Boolean(row.constructing);
            if (aggOwned && !aggConstructing) {
                limit += (Number(aggDef.stats.populationBonus) || 0) * count;
                if (aggDef.id === 7980051) obelisk = true;
            }
            if (aggConstructing && aggOwned) employed += (Number(aggDef.constructionRequirements.population) || 0) * count;
            else if (!aggDef.stats.workTimeSeconds && aggOwned) employed += (Number(aggDef.stats.takesPopulation) || 0) * count;
            else if (row.workState === 'working' && row.activeWork &&
                (!row.workerId ? aggOwned : row.workerId === owner)) {
                employed += (row.harvestPhase === 'resetting' ? 1 : Number(aggDef.stats.takesPopulation) || 0) * count;
            }
            continue;
        }
        var raw = data(row);
        var id = buildingId(row, raw);
        var def = domain.gardenDefinition(id);
        if (!def || read(row,raw,'isDestroying') ||
            (Number(row.get('maxHp')) > 0 && Number(row.get('hp')) <= 0)) continue;
        var owned = row.getString('ownerId') === owner;
        var constructing = read(row,raw,'isConstructing');
        if (owned && !constructing) {
            limit += Number(def.stats.populationBonus) || 0;
            if (def.id === 7980051) obelisk = true;
        }
        if (constructing && owned) employed += Number(def.constructionRequirements.population) || 0;
        else if (!def.stats.workTimeSeconds && owned) employed += Number(def.stats.takesPopulation) || 0;
        else if (read(row,raw,'workState') === 'working' &&
            Number(read(row,raw,'workEndTime')) > now &&
            (!raw.gardenWorkerId ? owned : raw.gardenWorkerId === owner)) employed += raw.gardenHarvestPhase === 'resetting' ? 1 : Number(def.stats.takesPopulation) || 0;
    }
    return {free:Math.max(0,limit-employed), obelisk:obelisk};
}

function snapshot(record, values) {
    return {
        buildingId:buildingId(record, values), workState:read(record, values, 'workState'),
        updated:record.getString('updated'),
        isConstructing:Boolean(read(record, values, 'isConstructing')),
        workEndTime:Number(read(record, values, 'workEndTime')) || null, hp:Number(read(record, values, 'hp')),
        maxHp:Number(read(record, values, 'maxHp')), type:read(record, values, 'type'),
        gardenHarvestPhase:values.gardenHarvestPhase || null, gardenWorkerId:values.gardenWorkerId || null
    };
}

function action(tx, player, values, request, now, random, hooks, profile) {
    profile = profile || {};
    var phaseAt = Date.now();
    if (Math.max(Number(player.get('banEndTime')) || 0, Number(values.banEndTime) || 0) > now) {
        throw new ForbiddenError('GARDEN_FORBIDDEN');
    }
    if (request.action === 'buy') return buy(tx,player,values,request.skill,hooks);
    var target = findTarget(tx, request.targetId);
    profile.targetLookupMs = Date.now() - phaseAt;
    phaseAt = Date.now();
    var crop = data(target), id = buildingId(target, crop);
    var final = domain.FINAL_GARDEN_STAGES.has(id);
    var requestedStage = Number(request.stage);
    var ownerId = target.getString('ownerId');
    var own = ownerId === player.id;
    var cropBase = domain.getGardenBedBaseStage(id);
    var sameCrop = cropBase !== null && cropBase === domain.getGardenBedBaseStage(requestedStage);
    var staleOwnerStart = request.action === 'start' && own && id !== requestedStage &&
        sameCrop && domain.isSupportedGarden(requestedStage);
    var stageMatches = id === requestedStage || staleOwnerStart || (request.action !== 'start' && sameCrop);
    if ((!stageMatches && !(request.action === 'steal' && final)) || !live(target, now) || !domain.isSupportedGarden(id)) {
        throw new BadRequestError('GARDEN_UNAVAILABLE');
    }
    if (!own && (!ownerId || ['0','-1','monster'].indexOf(ownerId) >= 0 ||
        Number(player.get('level')) < 2 || !hasDen(tx,player.id))) {
        throw new ForbiddenError('GARDEN_FORBIDDEN');
    }
    profile.authorizationMs = Date.now() - phaseAt;
    phaseAt = Date.now();
    var state = read(target,crop,'workState');
    var phase = crop.gardenHarvestPhase;
    var definition = domain.gardenDefinition(id);
    // A start targets this bed across growth stages. If it advanced to a
    // harvest/reset state, refresh the client without consuming workers or yield.
    if (staleOwnerStart && ((state && state !== 'idle') || phase === 'claimed' || phase === 'resetting')) {
        return {building:snapshot(target,crop),glory:0};
    }
    if (request.action === 'collect' || request.action === 'steal') {
        var stealing = request.action === 'steal';
        if (stealing) {
            if (own || !final || phase === 'resetting') {
                throw new BadRequestError('GARDEN_ALREADY_CLAIMED');
            }
        } else {
            if (!own || phase === 'resetting') {
                throw new BadRequestError('GARDEN_ALREADY_CLAIMED');
            }
            if ((final && phase === 'claimed') || !ready(target,crop,now)) {
                // Concurrent rapid click: already collected, return current state idempotently
                return {gold:0,glory:0,caught:false,items:{},inventory:inventorySnapshot(player,values),energy:Number(player.get('energy')),updated:player.getString('updated'),building:snapshot(target,crop)};
            }
        }
        if (stealing && Number(player.get('energy')) < 80) throw new BadRequestError('INSUFFICIENT_ENERGY');
        var police = stealing ? tx.findRecordsByFilter('buildings',
            'ownerId = {:owner} && (buildingId = "308" || buildingId = "309")','',0,0,{owner:ownerId}) : [];
        var chance = police.filter(row => live(row) && read(row, data(row), 'isActive') !== false)
            .reduce((max,row)=>Math.max(max,domain.gardenDefinition(buildingId(row)).stats.chanceToCatchThief || 0),0);
        var caught = chance > 0 && random()*100 < chance;
        var reward = rewards(definition, stealing, caught, random);
        if (stealing) reward.gold = applyTheftTax(tx,player,target,reward.gold,hooks);
        if (caught) reward.gold = Math.floor(reward.gold/2);
        var next = stealing ? domain.getNextGardenBedStage(domain.getGardenBedBaseStage(id))
            : (final ? domain.finalHarvestStage(id, random()) : (domain.getNextGardenBedStage(id) || (id === 79 ? 80 : null)));
        if (next) setStage(target,crop,next);
        else crop.gardenHarvestPhase = 'claimed';
        writeWork(target,crop,'idle',0);
        tx.save(target);
        saveAccount(tx,player,values,{...reward, energy:stealing?-80:0, theft:stealing},
            stealing?'garden.theft':'garden.harvest',hooks);
        return {...reward,inventory:inventorySnapshot(player,values),caught:caught,energy:Number(player.get('energy')),updated:player.getString('updated'),building:snapshot(target,crop)};
    }

    if ((state && state !== 'idle') || phase === 'resetting') {
        if (state === 'working' && own) {
            // Concurrent rapid click: already working, return current state idempotently
            return {building:snapshot(target,crop),glory:0};
        }
        throw new BadRequestError('GARDEN_BUSY');
    }
    var reset = own && final && phase === 'claimed' && request.action === 'start';
    var prepare = final && (own ? phase !== 'claimed' && request.action === 'start' : request.action === 'prepare' && skills(values).master);
    var help = !own && !final && request.action === 'help' && skills(values).help;
    var grow = own && !final && request.action === 'start';
    if (!reset && !prepare && !help && !grow) throw new ForbiddenError('GARDEN_SKILL_REQUIRED');

    if (!own) {
        var blocked = crop.gardenBlockedVisitors || {};
        if (blocked[player.id] === id) throw new ForbiddenError('GARDEN_HANDS_BLOCKED');
        var victim = tx.findRecordById('users',ownerId);
        if (skills(data(victim)).defense && !isOnline(tx,ownerId,now) && random() < .30) {
            blocked[player.id] = id;
            crop.gardenBlockedVisitors = blocked;
            target.set('data',crop);
            tx.save(target);
            return {blocked:true};
        }
    }
    var queen = require(hooks+'/royal_server_utils.js').royalGetQueenId(tx) === player.id;
    var capacity = freeWorkers(tx,player,now,queen);
    profile.capacityMs = Date.now() - phaseAt;
    phaseAt = Date.now();
    var requiredWorkers = (reset || !own) ? 1 : (Number(definition.stats.takesPopulation) || 0);
    if (capacity.free < requiredWorkers) throw new BadRequestError('GARDEN_NO_WORKERS');
    var end = now + (reset ? 1000 : prepare ? 5000 : Math.max(1,domain.getEffectiveBuildingWorkTimeSeconds(
        id,definition.stats.workTimeSeconds,values.scienceResearches,definition.name,queen ? -1 : capacity.obelisk))*1000);
    var costs = {};
    var stock = JSON.parse(player.getString('inventory') || 'null') || values.inventory || {};
    if (own && !reset) {
        for (var item of definition.stats.consumes || []) {
            var amount = Number(item.amount) || 0;
            if ((Number(stock[item.id]) || 0) < amount) throw new BadRequestError('GARDEN_MISSING_RESOURCE');
            costs[item.id] = -amount;
        }
    }
    if (own && read(target,crop,'isConstructing')) {
        // live() already checked the construction deadline.
        target.set('isConstructing',false);
        crop.isConstructing = false;
    }
    if (reset) crop.gardenHarvestPhase = 'resetting';
    if (!own) crop.gardenWorkerId = player.id;
    writeWork(target,crop,'working',end);
    tx.save(target);
    profile.buildingSaveMs = Date.now() - phaseAt;
    phaseAt = Date.now();
    var glory = help ? 12 : 0;
    if (glory || Object.keys(costs).length) saveAccount(tx,player,values,{glory:glory,items:costs},'garden.work',hooks);
    profile.accountSaveMs = Date.now() - phaseAt;
    return {building:snapshot(target,crop),glory:glory};
}

module.exports = {
    action:action, data:data, read:read, completeReset:completeReset,
    live:live, findTarget:findTarget, ready:ready, buildingId:buildingId,
    writeWork:writeWork, freeWorkers:freeWorkers, saveAccount:saveAccount,
    inventorySnapshot:inventorySnapshot, snapshot:snapshot
};

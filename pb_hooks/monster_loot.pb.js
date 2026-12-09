// Persist the guaranteed minimum reward in the same PocketBase transaction as
// a lethal building deletion. The client is intentionally not a second writer.
onRecordDeleteRequest(function(e) {
    var originalApp = e.app;
    try {
        originalApp.runInTransaction(function(tx) {
            e.app = tx;
            var building;
            try { building = tx.findRecordById('buildings', e.record.id); }
            catch (_) { e.next(); return; }

            var data = {};
            try { data = JSON.parse(building.getString('data') || '{}') || {}; } catch (_) {}
            var utils = require(__hooks + '/monster_loot_utils.cjs');
            var buildingUtils = require(__hooks + '/building_loot_utils.cjs');
            var hpValue = building.get('hp');
            var pendingDamageValue = building.get('pendingDamage');
            var snapshot = {
                hasHp: (hpValue != null && hpValue !== '') || (data.hp != null && data.hp !== ''),
                buildingId: Number(building.get('buildingId') || data.buildingId),
                hp: Number(hpValue == null || hpValue === '' ? (data.hp || 0) : hpValue),
                pendingDamage: Number(pendingDamageValue == null || pendingDamageValue === '' ? (data.pendingDamage || 0) : pendingDamageValue),
                isDestroying: Boolean(building.getBool('isDestroying') || data.isDestroying),
            };

            var isMonsterDeath = utils.isLethalMonsterDelete(snapshot);
            if (isMonsterDeath || buildingUtils.isLethalBuildingDelete(snapshot, data, Date.now())) {
                var buildingId = snapshot.buildingId;
                var rewards = isMonsterDeath ? utils.buildMonsterRewards(buildingId) : buildingUtils.buildBuildingRewards(buildingId);
                var collection = tx.findCollectionByNameOrId('dropped_items');
                var x = Number(building.get('x') || data.x || 0);
                var y = Number(building.get('y') || data.y || 0);
                var zoneId = Math.floor(x / 200) + '_' + Math.floor(y / 200);
                var ownerName = String(data.ownerName || data.owner_name || '');
                var seed = isMonsterDeath ? [building.id, building.getString('created'), building.getString('updated'), buildingId].join(':') : buildingUtils.buildingLootSeed(building, data);
                var occurrences = {};

                rewards.forEach(function(reward, index) {
                    var occurrence = occurrences[reward.itemId] || 0;
                    occurrences[reward.itemId] = occurrence + 1;
                    var id = utils.deterministicDropId(seed, reward.itemId, isMonsterDeath ? index : occurrence);
                    try { tx.findRecordById('dropped_items', id); return; } catch (_) {}
                    var drop = new Record(collection);
                    drop.set('id', id);
                    drop.set('gameId', id);
                    drop.set('itemId', String(reward.itemId));
                    drop.set('data', {
                        x: x,
                        y: y,
                        zoneId: zoneId,
                        itemId: reward.itemId,
                        amount: reward.amount,
                        source: 'destruction',
                        ownerName: ownerName,
                    });
                    tx.save(drop);
                });
            }

            e.next();
        });
    } finally {
        e.app = originalApp;
    }
}, 'buildings');

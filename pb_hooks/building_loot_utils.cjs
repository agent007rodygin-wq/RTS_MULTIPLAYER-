const catalog = require('./building_loot_catalog.cjs');
function isLethalBuildingDelete(snapshot, data, now) {
    const entry = catalog[snapshot.buildingId];
    if (!entry) return false;
    if (snapshot.hasHp && Number(snapshot.hp) <= 0) return true;
    const expiry = Number(data.destructionExpiresAt || data.destructionEndTime || 0);
    const hp = snapshot.hasHp ? Number(snapshot.hp) : entry.durability;
    return Boolean(snapshot.isDestroying && expiry > 0 && expiry <= now && hp > 0 && snapshot.pendingDamage >= hp);
}
function buildBuildingRewards(buildingId, random) {
    const entry = catalog[buildingId];
    if (!entry) return [];
    const roll = random || Math.random;
    const frequentRewards = entry.frequent.filter(d => d.amount > 0 && roll() * 100 < d.chance).map(d => ({itemId:d.itemId,amount:d.amount}));
    const rewards = frequentRewards.concat(entry.rare.filter(d => d.amount > 0 && roll() * 100 < d.chance).map(d => ({itemId:d.itemId,amount:d.amount})));
    if (frequentRewards.length === 0 && entry.frequent.length > 0) {
        const fallback = entry.frequent.find(d => d.amount > 0);
        if (fallback) rewards.push({itemId:fallback.itemId,amount:fallback.amount});
    }
    if (entry.coins > 0) rewards.push({itemId:999,amount:entry.coins});
    return rewards;
}
function buildingLootSeed(record, data) {
    const id = String(record.getString('gameId') || record.id);
    const charge = data.destructionCharge || {};
    const birth = data.timestamp || data.created || record.getString('created') || id;
    const event = charge.commandId || charge.startedAt || data.destructionStartedAt || data.destructionExpiresAt || data.updated || record.getString('updated');
    return id + ':' + birth + ':death:' + event;
}
module.exports = {isLethalBuildingDelete, buildBuildingRewards, buildingLootSeed};

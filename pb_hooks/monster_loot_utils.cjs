const requestedMonsterCatalog = require('./monster_loot_catalog.cjs');

const MONSTER_MINIMUM_REWARDS = Object.freeze({
    // First non-coin frequent resource from data/buildings.ts. The client has
    // always guaranteed this one-unit fallback when all material rolls miss.
    70001: {itemId: 10001, coins: 303},
    70002: {itemId: 10002, coins: 659},
    70003: {itemId: 10017, coins: 2035},
    70004: {itemId: 10035, coins: 3788},
    70005: {itemId: 10035, coins: 5839},
    70006: {itemId: 10026, coins: 816502},
    70007: {itemId: 10026, coins: 13538},
    70008: {itemId: 10026, coins: 13538},
    70009: {itemId: 10035, coins: 3260},
    70010: {itemId: 10025, coins: 13538},
    70011: {itemId: null, coins: 0},
    70012: {itemId: null, coins: 0},
});

function isLethalMonsterDelete(building) {
    const buildingId = Number(building && building.buildingId);
    if (!MONSTER_MINIMUM_REWARDS[buildingId]) return false;
    const hp = Number(building.hp);
    const pendingDamage = Number(building.pendingDamage);
    return hp <= 0 || (Boolean(building.isDestroying) && pendingDamage > 0 && pendingDamage >= hp);
}

function buildMonsterMinimumRewards(buildingId) {
    const reward = MONSTER_MINIMUM_REWARDS[Number(buildingId)];
    if (!reward) return [];
    const drops = reward.itemId == null ? [] : [{itemId: reward.itemId, amount: 1}];
    const coins = Math.round(reward.coins * 0.75);
    if (coins > 0) drops.push({itemId: 999, amount: coins});
    return drops;
}

function buildMonsterRewards(buildingId, random) {
    const entry = requestedMonsterCatalog[Number(buildingId)];
    if (!MONSTER_MINIMUM_REWARDS[Number(buildingId)]) return [];
    const roll = typeof random === 'function' ? random : Math.random;
    const rewards = entry ? [] : buildMonsterMinimumRewards(buildingId);
    let frequentWon = false;
    for (const drop of entry ? entry.frequent : []) {
        if (drop.amount > 0 && roll() * 100 < drop.chance) {
            rewards.push({itemId: drop.itemId, amount: drop.amount});
            frequentWon = true;
        }
    }
    for (const drop of entry ? entry.rare : []) {
        if (drop.amount > 0 && roll() * 100 < drop.chance) {
            rewards.push({itemId: drop.itemId, amount: drop.amount});
        }
    }
    if (entry && !frequentWon) {
        const fallback = entry.frequent.find(drop => drop.amount > 0);
        if (fallback) rewards.push({itemId: fallback.itemId, amount: fallback.amount});
    }
    if (entry && entry.coins > 0) rewards.push({itemId: 999, amount: entry.coins});
    // One independent 50% roll per defeated monster, including 70011/70012.
    if (roll() < 0.5) rewards.push({itemId: 10051, amount: 1});
    return rewards;
}

function deterministicDropId(seed, itemId, occurrence) {
    const raw = `${String(seed)}:${String(itemId)}:${Number(occurrence) || 0}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < raw.length; i++) {
        const ch = raw.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 0x01000193);
        h2 = Math.imul(h2 ^ (ch + i * 31), 0x85ebca6b);
    }
    return `l${(h1 >>> 0).toString(36).padStart(7, '0')}${(h2 >>> 0).toString(36).padStart(7, '0')}`.slice(0, 15).padEnd(15, '0');
}

module.exports = {buildMonsterMinimumRewards, buildMonsterRewards, deterministicDropId, isLethalMonsterDelete};

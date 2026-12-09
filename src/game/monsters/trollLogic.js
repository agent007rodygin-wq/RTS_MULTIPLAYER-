// @ts-check
import { getCardinalNeighborTiles } from '../../world.js';
import { TROLL_ID } from './monsterIds.js';
import {
    isGroundTileId,
    isRoadOrPavementId,
    isMonsterAcademyBuilding,
    buildBuildingInfoLookup,
    areSameClan,
    resolveFriendOwnerIds,
} from './kotofeyLogic.js';
import {
    getOwnerMaxWarriorStatueLevel,
    getTrollDamageToBuilding,
    getTrollDamageToMonster,
} from './statueBonusLogic.js';

export const TROLL_ITEM_ID = 10054;
export const TROLL_PRICE_GOLD = 700000;
export const TROLL_SEARCH_RADIUS = 10;
export const TROLL_ATTACK_COOLDOWN_MS = 35000;
export const TROLL_MOVE_INTERVAL_MS = 22000;
export const TROLL_WORK_BOOST_COOLDOWN_MS = 40000;
export const TROLL_WORK_BOOST_REDUCE_MS = 5000;
export const TROLL_HATED_CATEGORY = 'Грядки';

export const TROLL_RECIPE_RESOURCES = [
    { id: 10021, name: 'Куски супер репки', amount: 10 },
    { id: 10037, name: 'Камень Тролля', amount: 1 },
];

export const DEFAULT_TROLL_SETTINGS = Object.freeze({
    attackEnabled: true,
    walkRoads: true,
    walkFriendRoads: false,
    attackClan: false,
    attackFriends: false,
    attackNeutralMonsters: true,
    attackPlayerMonsters: true,
    boostOwnProduction: true,
});

const FARM_BUILDING_RANGES = [
    { ids: [400, 401, 402, 403, 404, 405, 406, 407, 408, 409] },
    { range: [577, 597] },
    { ids: [70, 71, 72, 73, 77, 78, 79, 80] },
    { range: [874, 894] },
    { ids: [82, 83, 84, 85, 86, 87, 89, 90, 91, 92, 93, 94] },
    { range: [911, 931] },
    { ids: [102, 103, 104, 105, 106, 107, 109, 110, 111, 112] },
    { range: [240, 259] },
    { range: [274, 295] },
    { ids: [313, 314, 315, 316, 317, 318, 320, 321, 322, 323] },
    { ids: [600, 636] },
    { range: [617, 634] },
];

/** @type {Set<number>} */
const FARM_BUILDING_IDS = (() => {
    const ids = new Set();
    for (const entry of FARM_BUILDING_RANGES) {
        if (entry.ids) {
            for (const id of entry.ids) ids.add(id);
        } else if (entry.range) {
            for (let id = entry.range[0]; id <= entry.range[1]; id++) {
                ids.add(id);
            }
        }
    }
    return ids;
})();

const UNATTACKABLE_TERRAIN_TYPES = new Set(['river', 'mountain', 'nature']);

/**
 * Checks whether buildingId is Тролль (70008).
 * @param {number | string | undefined | null} buildingId
 * @returns {boolean}
 */
export function isTrollMonster(buildingId) {
    return Number(buildingId) === TROLL_ID;
}

/**
 * Normalizes Troll settings object with defaults.
 * @param {any} monsterOrSettings
 */
export function normalizeTrollSettings(monsterOrSettings) {
    const raw = monsterOrSettings?.trollSettings || monsterOrSettings || {};
    return {
        attackEnabled: typeof raw.attackEnabled === 'boolean' ? raw.attackEnabled : DEFAULT_TROLL_SETTINGS.attackEnabled,
        // Own roads are a Troll capability, not a per-player permission.
        walkRoads: true,
        walkFriendRoads: typeof raw.walkFriendRoads === 'boolean' ? raw.walkFriendRoads : DEFAULT_TROLL_SETTINGS.walkFriendRoads,
        attackClan: typeof raw.attackClan === 'boolean' ? raw.attackClan : DEFAULT_TROLL_SETTINGS.attackClan,
        attackFriends: typeof raw.attackFriends === 'boolean' ? raw.attackFriends : DEFAULT_TROLL_SETTINGS.attackFriends,
        attackNeutralMonsters: typeof raw.attackNeutralMonsters === 'boolean' ? raw.attackNeutralMonsters : DEFAULT_TROLL_SETTINGS.attackNeutralMonsters,
        attackPlayerMonsters: typeof raw.attackPlayerMonsters === 'boolean' ? raw.attackPlayerMonsters : DEFAULT_TROLL_SETTINGS.attackPlayerMonsters,
        boostOwnProduction: typeof raw.boostOwnProduction === 'boolean' ? raw.boostOwnProduction : DEFAULT_TROLL_SETTINGS.boostOwnProduction,
    };
}

/**
 * True if building is any farm / garden bed (category 'Грядки', upgraded pond/mushroom beds, or crop growth stages).
 * @param {number | string | undefined | null} buildingId
 * @param {any} [buildingInfo]
 * @returns {boolean}
 */
export function isFarmOrPlantationBuilding(buildingId, buildingInfo) {
    const id = Number(buildingId);
    if (buildingInfo?.category === TROLL_HATED_CATEGORY) return true;
    return FARM_BUILDING_IDS.has(id);
}

/**
 * True if `candidate` is an own, active, working farm or factory adjacent-eligible for Troll worker whip.
 * Monster Academy (689..698, 69966..70966) is excluded.
 * @param {any} troll
 * @param {any} candidate
 * @param {any} buildingData
 * @param {any} [context]
 * @returns {boolean}
 */
export function isTrollProductionTarget(troll, candidate, buildingData, context = {}) {
    if (!troll || !candidate || String(candidate.id) === String(troll.id)) return false;
    if (candidate.isDestroying) return false;
    if (candidate.hp !== undefined && candidate.hp <= 0) return false;
    if (candidate.isConstructing) return false;

    const now = context?.now ?? Date.now();
    if (candidate.workState !== 'working' || Number(candidate.workEndTime || 0) <= now) {
        return false;
    }

    const trollOwner = troll.ownerId ? String(troll.ownerId) : '';
    const candOwner = candidate.ownerId ? String(candidate.ownerId) : '';
    if (!trollOwner || trollOwner === 'monster' || trollOwner === '-1' || candOwner !== trollOwner) {
        return false;
    }

    const bid = Number(candidate.buildingId);
    if (isMonsterAcademyBuilding(bid)) return false;

    const infoMap = context?.buildingInfoById || buildBuildingInfoLookup(buildingData);
    const info = infoMap.get(bid);
    if (isFarmOrPlantationBuilding(bid, info)) return true;
    return info?.category === 'Заводы';
}

/**
 * Finds the best adjacent (distance 1) own active farm/factory for Troll to speed up.
 * @param {any} troll
 * @param {Array<any>} buildings
 * @param {any} buildingData
 * @param {any} [context]
 */
export function getTrollAdjacentProductionTarget(troll, buildings, buildingData, context = {}) {
    if (!troll || !isTrollMonster(troll.buildingId) || !Array.isArray(buildings)) return null;
    const settings = normalizeTrollSettings(troll);
    if (!settings.boostOwnProduction) return null;

    const isWrappedWorld = Boolean(context?.isWrappedWorld);
    const infoMap = context?.buildingInfoById || buildBuildingInfoLookup(buildingData);
    const enrichedContext = { ...context, buildingInfoById: infoMap };

    // Fast-path: O(1) cardinal neighbor check when spatial index is available
    const byTile = context?.buildingsByTile;
    if (byTile instanceof Map) {
        const neighbors = getCardinalNeighborTiles(troll.x, troll.y, isWrappedWorld);
        let best = null;
        for (let i = 0; i < neighbors.length; i++) {
            const n = neighbors[i];
            const bucket = byTile.get(`${n.x},${n.y}`);
            if (!bucket) continue;
            for (let j = 0; j < bucket.length; j++) {
                const b = bucket[j];
                if (!isTrollProductionTarget(troll, b, buildingData, enrichedContext)) continue;
                if (
                    !best ||
                    Number(b.workEndTime || 0) < Number(best.workEndTime || 0) ||
                    (Number(b.workEndTime || 0) === Number(best.workEndTime || 0) && String(b.id).localeCompare(String(best.id)) < 0)
                ) {
                    best = b;
                }
            }
        }
        return best;
    }

    // Direct cardinal neighbor coordinates filter: avoids running expensive isTrollProductionTarget
    // over thousands of non-adjacent buildings
    const neighbors = getCardinalNeighborTiles(troll.x, troll.y, isWrappedWorld);
    const neighborMap = new Map();
    for (let i = 0; i < neighbors.length; i++) {
        neighborMap.set(`${neighbors[i].x},${neighbors[i].y}`, true);
    }

    let best = null;
    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!neighborMap.has(`${b.x},${b.y}`)) continue;
        if (!isTrollProductionTarget(troll, b, buildingData, enrichedContext)) continue;
        if (
            !best ||
            Number(b.workEndTime || 0) < Number(best.workEndTime || 0) ||
            (Number(b.workEndTime || 0) === Number(best.workEndTime || 0) && String(b.id).localeCompare(String(best.id)) < 0)
        ) {
            best = b;
        }
    }
    return best;
}

/** Shorten an active production timer without changing the building's health. */
export function getTrollBoostedWorkEndTime(target, now = Date.now()) {
    const currentWorkEndTime = Number(target?.workEndTime || now);
    return Math.max(now, currentWorkEndTime - TROLL_WORK_BOOST_REDUCE_MS);
}

/**
 * Checks whether `candidate` can be attacked by `troll` in combat (buildings + neutral/player monsters).
 * @param {any} troll
 * @param {any} candidate
 * @param {any} buildingData
 * @param {any} [context]
 * @returns {boolean}
 */
export function isTrollCombatCandidate(troll, candidate, buildingData, context = {}) {
    if (!troll || !candidate || String(candidate.id) === String(troll.id)) return false;
    const settings = normalizeTrollSettings(troll);
    if (!settings.attackEnabled) return false;
    if (candidate.isDestroying) return false;
    if (candidate.hp !== undefined && candidate.hp <= 0) return false;

    const now = context?.now ?? Date.now();
    if (candidate.protectionEndTime && Number(candidate.protectionEndTime) > now) return false;

    const infoMap = context?.buildingInfoById || buildBuildingInfoLookup(buildingData);
    const candBid = Number(candidate.buildingId);
    const candInfo = infoMap.get(candBid);
    if (!candInfo) return false;

    const isCandMonster = Boolean(candInfo.stats?.isMonster || candInfo.category === 'Монстры');
    if (!isCandMonster) {
        if (isGroundTileId(candBid) && !isRoadOrPavementId(candBid)) return false;
        if (UNATTACKABLE_TERRAIN_TYPES.has(String(candInfo.type || ''))) return false;
        if (Number(candInfo.stats?.durability ?? 0) <= 0) return false;
    }

    const trollOwner = troll.ownerId ? String(troll.ownerId) : '';
    const candOwner = candidate.ownerId ? String(candidate.ownerId) : '';
    const isNeutralOwner = !candOwner || candOwner === 'monster' || candOwner === '-1' || candOwner === '0';

    // Never attack own buildings/monsters in combat
    if (trollOwner && candOwner && trollOwner === candOwner) {
        return false;
    }

    if (isCandMonster) {
        if (isNeutralOwner) {
            return Boolean(settings.attackNeutralMonsters);
        }
        if (!settings.attackPlayerMonsters) return false;
    } else {
        // Non-monster natural/neutral objects without player owner are not combat targets
        if (isNeutralOwner) return false;
    }

    const isOwnerClanmate = context?.isSameClan
        ? Boolean(trollOwner && candOwner && context.isSameClan(trollOwner, candOwner))
        : areSameClan(trollOwner, candOwner, context);
    const friendIds = !context?.isFriend ? resolveFriendOwnerIds(trollOwner, context) : null;
    const isOwnerFriend = context?.isFriend
        ? Boolean(trollOwner && candOwner && context.isFriend(trollOwner, candOwner))
        : Boolean(candOwner && friendIds?.has(candOwner));

    if (isOwnerClanmate && !settings.attackClan) return false;
    if (isOwnerFriend && !settings.attackFriends) return false;

    return true;
}

/**
 * True if target is Troll's hated category ('Грядки' / farm / plantation).
 * @param {number | string} buildingId
 * @param {any} buildingInfo
 * @returns {boolean}
 */
export function isTargetHatedByTroll(buildingId, buildingInfo) {
    if (!buildingInfo) return false;
    const isCandMonster = Boolean(buildingInfo.stats?.isMonster || buildingInfo.category === 'Монстры');
    if (isCandMonster) return false;
    return isFarmOrPlantationBuilding(buildingId, buildingInfo);
}

/**
 * Computes Troll combat damage against `target` using the owner's highest active Warrior Statue
 * and applying 2x damage against hated farms/plantations.
 * @param {any} troll
 * @param {any} target
 * @param {Array<any>} allBuildings
 * @param {any} buildingData
 * @param {number} [now]
 * @returns {number}
 */
export function getTrollCombatDamage(troll, target, allBuildings, buildingData, now = Date.now()) {
    if (!troll || !target) return 0;
    const infoMap = buildBuildingInfoLookup(buildingData);
    const targetInfo = infoMap.get(Number(target.buildingId));
    const warriorLevel = getOwnerMaxWarriorStatueLevel(troll.ownerId, allBuildings, now);

    const isTargetMonster = Boolean(targetInfo?.stats?.isMonster || targetInfo?.category === 'Монстры');
    if (isTargetMonster) {
        return getTrollDamageToMonster(warriorLevel);
    }

    const baseBuildingDmg = getTrollDamageToBuilding(warriorLevel);
    return isTargetHatedByTroll(target.buildingId, targetInfo) ? baseBuildingDmg * 2 : baseBuildingDmg;
}

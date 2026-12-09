// @ts-check

import { getCardinalNeighborTiles, getWrappedManhattanDistance, normalizeWorldCoord, WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES } from '../../world.js';
import { isProductionHelper, GORYNYCH_ID } from './monsterIds.js';
import { isBuildingAlive } from '../buildings/isBuildingAlive.js';
import {
    isHealerMonster,
    isKotofeyRepairCandidate,
    selectKotofeyAdjacentTarget,
    isTargetGiftCategory,
    KOTOFEY_SEARCH_RADIUS,
    isRoadCapableCustomMonster,
    isKotofeyTileBlocked,
} from './kotofeyLogic.js';
import {
    isTrollMonster,
    isTrollCombatCandidate,
    isTargetHatedByTroll,
    TROLL_SEARCH_RADIUS,
} from './trollLogic.js';

const targetSelectionBuildingMapCache = new WeakMap();

function getTargetSelectionBuildingInfo(buildingData, buildingId) {
    let map = targetSelectionBuildingMapCache.get(buildingData);
    if (!map) {
        map = new Map();
        for (let i = 0; i < buildingData.length; i++) {
            const info = buildingData[i];
            map.set(Number(info.id), info);
        }
        targetSelectionBuildingMapCache.set(buildingData, map);
    }
    return map.get(Number(buildingId));
}

function collectAdjacentCandidates(monster, buildings, buildingData, options, predicate) {
    const neighbors = getCardinalNeighborTiles(monster.x, monster.y, !!options?.isWrappedWorld);
    const byTile = options?.buildingsByTile;
    if (byTile instanceof Map) {
        const candidates = [];
        for (let i = 0; i < neighbors.length; i++) {
            const n = neighbors[i];
            const bucket = byTile.get(`${n.x},${n.y}`);
            if (!bucket) continue;
            for (let j = 0; j < bucket.length; j++) {
                const target = bucket[j];
                if (predicate(monster, target, buildingData, options)) {
                    candidates.push(target);
                }
            }
        }
        return candidates;
    }
    return buildings.filter(target =>
        neighbors.some(n => n.x === target.x && n.y === target.y) &&
        predicate(monster, target, buildingData, options)
    );
}

export const HATED_TARGET_RADIUS = 3;

export function isMonsterAttackTargetCandidate(monster, target, buildingData, options) {
    if (isProductionHelper(monster?.buildingId)) return false;
    if (isHealerMonster(monster?.buildingId)) {
        return isKotofeyRepairCandidate(monster, target, buildingData, options);
    }
    const isPlayerOwned = Boolean(monster.ownerId && monster.ownerId !== 'monster' && monster.ownerId !== '-1' && monster.ownerId !== '0');
    if (monster.monsterMode === 'stand' || (isPlayerOwned && monster.monsterMode !== 'patrol' && monster.monsterMode !== 'guard')) return false;
    const targetId = String(target.id);
    const now = options?.now ?? Date.now();
    if (targetId === String(monster.id) || options?.blockedTargetIds?.has(targetId) || options?.pendingDestroyedIds?.has(targetId)) return false;
    if (!isBuildingAlive(target) || (target.destructionEndTime && target.destructionEndTime <= now)) return false;
    if (isTrollMonster(monster?.buildingId)) {
        return isTrollCombatCandidate(monster, target, buildingData, { ...options?.kotofeyContext, now });
    }

    const targetInfo = getTargetSelectionBuildingInfo(buildingData, target.buildingId);
    const targetBuildingId = Number(target.buildingId);
    if (target.ownerId === monster.ownerId || options?.friendlyOwnerIds?.has(target.ownerId)) return false;
    if (targetBuildingId === Number(options?.riverId ?? 50004) || targetBuildingId === 500040 ||
        targetBuildingId === Number(options?.mountainId ?? 50005)) return false;
    if (targetInfo?.stats?.isMonster || ['river', 'mountain', 'nature'].includes(targetInfo?.type)) return false;
    return true;
}

export const isMonsterHoldTargetCandidate = isMonsterAttackTargetCandidate;

function isHatedTarget(monster, target, buildingData) {
    const targetInfo = getTargetSelectionBuildingInfo(buildingData, target.buildingId);
    if (isTrollMonster(monster.buildingId)) return isTargetHatedByTroll(target.buildingId, targetInfo);
    const targetId = Number(target.buildingId);
    const isLilyPond = (targetId >= 400 && targetId <= 409) || (targetId >= 577 && targetId <= 597);
    if (Number(monster.buildingId) === GORYNYCH_ID && isLilyPond) return true;
    const hates = getTargetSelectionBuildingInfo(buildingData, monster.buildingId)?.stats?.hates;
    return Boolean(hates && targetInfo?.category === hates);
}

function findClosestTarget(monster, buildings, buildingData, options, radius, matches) {
    const wrapped = !!options?.isWrappedWorld;
    let closest = null;
    let closestDistance = radius + 1;
    const consider = target => {
        const distance = getWrappedManhattanDistance(monster, target, wrapped);
        if (!Number.isFinite(distance) || distance <= 0 || distance > radius || distance > closestDistance) return;
        if (distance === closestDistance && String(target.id) >= String(closest?.id)) return;
        if (!matches(target) || (options?.canAdvance && !options.canAdvance(target, distance))) return;
        if (!isMonsterAttackTargetCandidate(monster, target, buildingData, options)) return;
        closest = target;
        closestDistance = distance;
    };

    const byTile = options?.buildingsByTile;
    if (byTile instanceof Map) {
        for (let dx = -radius; dx <= radius; dx++) {
            const yRadius = radius - Math.abs(dx);
            const x = normalizeWorldCoord(monster.x + dx, WORLD_WIDTH_TILES, wrapped);
            for (let dy = -yRadius; dy <= yRadius; dy++) {
                const y = normalizeWorldCoord(monster.y + dy, WORLD_HEIGHT_TILES, wrapped);
                byTile.get(`${x},${y}`)?.forEach(consider);
            }
        }
    } else {
        buildings.forEach(consider);
    }
    return closest;
}

function findHatedTarget(monster, buildings, buildingData, options) {
    const info = getTargetSelectionBuildingInfo(buildingData, monster.buildingId);
    if (!info?.stats?.hates && Number(monster.buildingId) !== GORYNYCH_ID && !isTrollMonster(monster.buildingId)) return null;
    const radius = Math.min(HATED_TARGET_RADIUS, options?.searchRadius ?? HATED_TARGET_RADIUS);
    return findClosestTarget(monster, buildings, buildingData, options, radius, target => isHatedTarget(monster, target, buildingData));
}

export function getMonsterAdjacentAttackTarget(monster, buildings, buildingData, options) {
    if (isProductionHelper(monster?.buildingId)) return null;
    const candidates = collectAdjacentCandidates(monster, buildings, buildingData, options, isMonsterAttackTargetCandidate);
    if (candidates.length === 0) return null;
    if (isHealerMonster(monster.buildingId)) {
        return selectKotofeyAdjacentTarget(monster, candidates, buildings, buildingData, options);
    }

    const preferred = candidates.find(target => String(target.id) === String(options?.preferredTargetId));
    if (preferred) return preferred;

    const getMissingHp = (target) => {
        const info = getTargetSelectionBuildingInfo(buildingData, target.buildingId);
        const maxHp = Number(target.maxHp ?? info?.stats?.hp ?? 0);
        const curHp = Number(target.hp ?? maxHp);
        return maxHp > curHp ? (maxHp - curHp) : 0;
    };
    const damagedFirst = [...candidates].sort((a, b) =>
        getMissingHp(b) - getMissingHp(a) ||
        (Number(a.hp ?? 0) - Number(b.hp ?? 0)) ||
        String(a.id).localeCompare(String(b.id))
    );
    if (getMissingHp(damagedFirst[0]) > 0) {
        return damagedFirst[0];
    }

    const hated = candidates.find(target => isHatedTarget(monster, target, buildingData));
    if (hated) return hated;

    const chase = findHatedTarget(monster, buildings, buildingData, options);
    if (chase) {
        const wrapped = !!options?.isWrappedWorld;
        const distance = getWrappedManhattanDistance(monster, chase, wrapped);
        const onApproach = target => getWrappedManhattanDistance(target, chase, wrapped) < distance;
        const blocker = candidates.find(onApproach);
        if (blocker) return blocker;

        const canReachAttackRange = (position, remaining) => {
            if (remaining === 1) return true;
            return getCardinalNeighborTiles(position.x, position.y, wrapped).some(tile => {
                if (getWrappedManhattanDistance(tile, chase, wrapped) !== remaining - 1 ||
                    options?.isApproachTileBlocked?.(tile.x, tile.y)) return false;
                const occupants = options?.buildingsByTile instanceof Map
                    ? options.buildingsByTile.get(`${tile.x},${tile.y}`) || []
                    : buildings.filter(building => building.x === tile.x && building.y === tile.y);
                const blocked = isRoadCapableCustomMonster(monster.buildingId)
                    ? isKotofeyTileBlocked(monster, tile.x, tile.y, occupants, new Set(), options?.kotofeyContext, wrapped)
                    : occupants.some(isBuildingAlive);
                const canClearLater = position !== monster && occupants.filter(isBuildingAlive).every(
                    target => isMonsterAttackTargetCandidate(monster, target, buildingData, options)
                );
                return (!blocked || canClearLater) && canReachAttackRange(tile, remaining - 1);
            });
        };
        if (canReachAttackRange(monster, distance)) return null;
    }

    if (isTrollMonster(monster.buildingId)) {
        candidates.sort((a, b) => (a.hp ?? 0) - (b.hp ?? 0) || String(a.id).localeCompare(String(b.id)));
    }
    return candidates[0];
}

export const getMonsterAdjacentHoldTarget = getMonsterAdjacentAttackTarget;

export function getMonsterChaseTarget(monster, buildings, buildingData, options) {
    if (isProductionHelper(monster?.buildingId)) return null;
    const isPlayerOwned = Boolean(monster.ownerId && monster.ownerId !== 'monster' && monster.ownerId !== '-1' && monster.ownerId !== '0');
    if (monster.monsterMode === 'stand' || (isPlayerOwned && monster.monsterMode !== 'patrol')) return null;

    const validMoves = options?.validChaseMoves;
    const chaseOptions = Number(monster.buildingId) === GORYNYCH_ID && validMoves
        ? { ...options, canAdvance: (target, distance) => validMoves.some(move =>
            getWrappedManhattanDistance(move, target, !!options?.isWrappedWorld) < distance) }
        : options;

    const isHealer = isHealerMonster(monster.buildingId);
    const searchRadius = options?.searchRadius ?? (
        isHealer ? KOTOFEY_SEARCH_RADIUS :
        isTrollMonster(monster.buildingId) || Number(monster.buildingId) === Number(options?.bronekurId) ? TROLL_SEARCH_RADIUS :
        isPlayerOwned ? 8 : 5
    );
    const preferred = isHealer
        ? findClosestTarget(monster, buildings, buildingData, options, searchRadius, target => isTargetGiftCategory(
            getTargetSelectionBuildingInfo(buildingData, monster.buildingId),
            getTargetSelectionBuildingInfo(buildingData, target.buildingId)
        ))
        : findHatedTarget(monster, buildings, buildingData, chaseOptions);
    return preferred || findClosestTarget(monster, buildings, buildingData, chaseOptions, searchRadius, () => true);
}

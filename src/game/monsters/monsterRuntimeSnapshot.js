// @ts-check
// Monster runtime snapshot builder — filters, classifies, and sorts monsters
// for the tick loop. Receives all runtime state as explicit arguments.
// Dependencies: monsterMovement.js, monsterCrowding.js, monsterTargetSelection.js

import { getMonsterMoveInterval, getMonsterMoveSeed } from './monsterMovement.js';
import { getMonsterZoneId } from './monsterCrowding.js';
import { isProductionHelper } from './monsterIds.js';
import { getMonsterAdjacentAttackTarget } from './monsterTargetSelection.js';

/**
 * @typedef {{ x: number; y: number; id?: string|number; gameId?: string|number; buildingId: number; hp?: number; ownerId?: string|number; isConstructing?: boolean; isDestroying?: boolean; lastMoveTime?: number; lastAttackTime?: number; monsterMode?: string; kotofeySettings?: any }} MonsterRecord
 */

/**
 * Builds the per-tick monster snapshot: movement candidates, attack candidates,
 * and zone population counts.
 *
 * @param {{
 *   now: number,
 *   buildings: MonsterRecord[],
 *   buildingData: Array<{ id: number; stats?: { isMonster?: boolean; hates?: string } }>,
 *   monsterLastAction: Map<string, number>,
 *   monsterAttackTime: Map<string, number>,
 *   isMonsterHost: (b: MonsterRecord) => boolean,
 *   isWorldWrapped: boolean,
 *   pendingDestroyedIds: Set<string>,
 *   maxMovesPerBatch: number,
 *   kotofeyContext?: any,
 *   isApproachTileBlocked?: (x: number, y: number) => boolean,
 * }} params
 * @returns {{
 *   actingMonsters: MonsterRecord[],
 *   monstersReadyToAttack: MonsterRecord[],
 *   monsterZoneCounts: Map<string, number>,
 *   readyForemen: MonsterRecord[],
 *   buildingsByTile: Map<string, MonsterRecord[]>,
 * }}
 */
const runtimeSnapshotBuildingMapCache = new WeakMap();
const runtimeSnapshotTileMapCache = new WeakMap();

function getUnchangedTileMap(buildings) {
    const cached = runtimeSnapshotTileMapCache.get(buildings);
    if (!cached || cached.references.length !== buildings.length) return null;
    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (cached.references[i] !== b || cached.x[i] !== b.x || cached.y[i] !== b.y) return null;
    }
    return cached.map;
}

function getBuildingByIdMap(buildingData) {
    let map = runtimeSnapshotBuildingMapCache.get(buildingData);
    if (!map) {
        map = new Map();
        for (let i = 0; i < buildingData.length; i++) {
            const info = buildingData[i];
            map.set(Number(info.id), info);
        }
        runtimeSnapshotBuildingMapCache.set(buildingData, map);
    }
    return map;
}

export function buildMonsterRuntimeSnapshot({
    now, buildings, buildingData,
    monsterLastAction, monsterAttackTime, isMonsterHost,
    isWorldWrapped, pendingDestroyedIds, maxMovesPerBatch,
    kotofeyContext, isApproachTileBlocked,
}) {
    const byId = getBuildingByIdMap(buildingData);
    const cachedTileMap = getUnchangedTileMap(buildings);
    const buildingsByTile = cachedTileMap || new Map();
    const references = cachedTileMap ? null : new Array(buildings.length);
    const positionsX = cachedTileMap ? null : new Float64Array(buildings.length);
    const positionsY = cachedTileMap ? null : new Float64Array(buildings.length);
    const candidateMonsters = [];
    const readyForemen = [];
    const monsterZoneCounts = new Map();
    for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!cachedTileMap) {
            references[i] = b;
            positionsX[i] = b.x;
            positionsY[i] = b.y;
        }
        if (b.buildingId === 50005 || b.buildingId === 50004) continue;
        if (!cachedTileMap) {
            const key = `${b.x},${b.y}`;
            let bucket = buildingsByTile.get(key);
            if (!bucket) {
                bucket = [b];
                buildingsByTile.set(key, bucket);
            } else {
                bucket.push(b);
            }
        }

        if (b.isConstructing || b.isDestroying) continue;
        if (b.hp !== undefined && b.hp <= 0) continue;
        const info = byId.get(Number(b.buildingId));
        if (!info || !info.stats.isMonster) continue;
        const zoneId = getMonsterZoneId(b);
        monsterZoneCounts.set(zoneId, (monsterZoneCounts.get(zoneId) || 0) + 1);
        const isPlayerOwned = Boolean(b.ownerId && b.ownerId !== 'monster' && b.ownerId !== '-1' && b.ownerId !== '0');
        if (isPlayerOwned && isProductionHelper(b.buildingId) && isMonsterHost(b)) readyForemen.push(b);
        if (b.monsterMode === 'stand' || (isPlayerOwned && b.monsterMode !== 'patrol' && b.monsterMode !== 'guard')) continue;
        if (isMonsterHost(b)) {
            candidateMonsters.push(b);
        }
    }
    if (!cachedTileMap) {
        runtimeSnapshotTileMapCache.set(buildings, {
            references, x: positionsX, y: positionsY, map: buildingsByTile,
        });
    }

    const monstersMoving = [];
    const monstersReadyToAttack = [];
    for (let i = 0; i < candidateMonsters.length; i++) {
        const monster = candidateMonsters[i];
        const monsterId = String(monster.id || '');
        const gameIdStr = monster.gameId ? String(monster.gameId) : '';
        const refLastAction = Math.max(
            monsterLastAction.get(monsterId) || 0,
            gameIdStr ? (monsterLastAction.get(gameIdStr) || 0) : 0
        );
        const lastTime = Math.max(monster.lastMoveTime || 0, refLastAction);
        const moveInterval = getMonsterMoveInterval(monster.buildingId, monsterId, monster.ownerId);
        if (monster.monsterMode !== 'guard' && now - lastTime >= moveInterval) {
            monstersMoving.push({ monster, overdue: now - lastTime - moveInterval, seed: getMonsterMoveSeed(monsterId, monster.buildingId) });
        }

        if (isProductionHelper(monster.buildingId)) continue;
        const refAttackTime = Math.max(
            monsterAttackTime.get(monsterId) || 0,
            gameIdStr ? (monsterAttackTime.get(gameIdStr) || 0) : 0
        );
        const lastAttackTime = Math.max(monster.lastAttackTime || 0, refAttackTime);
        if (lastAttackTime <= now && (now - lastAttackTime) >= 35000) {
            const target = getMonsterAdjacentAttackTarget(monster, buildings, buildingData, {
                isWrappedWorld: isWorldWrapped,
                pendingDestroyedIds,
                kotofeyContext,
                buildingsByTile,
                isApproachTileBlocked,
                now,
            });
            if (target) {
                monstersReadyToAttack.push(monster);
            }
        }
    }

    monstersMoving.sort((a, b) => b.overdue - a.overdue || a.seed - b.seed);
    const actingMonsters = monstersMoving.slice(0, maxMovesPerBatch).map(candidate => candidate.monster);

    return { actingMonsters, monstersReadyToAttack, monsterZoneCounts, buildingsByTile, readyForemen };
}

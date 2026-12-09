// @ts-check
// Monster background movement planner — pure decision engine.
// Receives all runtime state as arguments, returns a movement plan.
// Dependencies: monsterMovement.js, monsterTargetSelection.js, monsterCrowding.js, ../../world.js

import { getMonsterPatrolDirection, planMonsterNavigation, chooseMonsterPatrolMove, isMonsterTileBlocked } from './monsterMovement.js';
import { getMonsterAdjacentHoldTarget, getMonsterChaseTarget } from './monsterTargetSelection.js';
import { isRoadCapableCustomMonster, isKotofeyTileBlocked, isRoadOrPavementId } from './kotofeyLogic.js';
import { monsterBridgeStep } from '../buildings/bridges.js';
import { getCrowdingEscapeMove } from './monsterCrowding.js';
import { getCardinalNeighborTiles, getWrappedDirectionToTarget } from '../../world.js';

/**
 * Plans the best background move for a monster, considering hold targets,
 * chase targets, crowding escape, and patrol fallback in priority order.
 * @param {{ id: string|number; ownerId?: string|number; buildingId: number; x: number; y: number; zoneId?: string; monsterMode?: string; monsterWalkBridges?: boolean }} monster
 * @param {Array<any>} buildings
 * @param {Array<{ id: number; stats?: any }>} buildingData
 * @param {Set<string>} occupiedPositions
 * @param {Set<string>} blockedResourcePositions
 * @param {Map<string, number>} zoneCounts
 * @param {boolean} isWrappedWorld
 * @param {{ x: number; y: number }} [previousPos]
 * @param {{ dx: number; dy: number }} [lastDir]
 * @param {Array<{ x: number; y: number }>} [recentPositions]
 * @param {any} [kotofeyContext]
 * @param {((x: number, y: number) => boolean) | null} [extraBlocked] Optional extra tile blocking (e.g. procedural forest mask); receives normalized coords.
 * @returns {{ chosenMove: (null | { x: number; y: number; dx: number; dy: number }); nextDir: { dx: number; dy: number } }}
 */
export function chooseMonsterBackgroundMove(
    monster, buildings, buildingData,
    occupiedPositions, blockedResourcePositions,
    zoneCounts, isWrappedWorld,
    previousPos, lastDir, recentPositions,
    kotofeyContext,
    extraBlocked = null
) {
    const isPlayerOwned = Boolean(monster.ownerId && monster.ownerId !== 'monster' && monster.ownerId !== '-1' && monster.ownerId !== '0');
    const effectiveMode = monster.monsterMode || (isPlayerOwned ? 'stand' : 'patrol');
    if (effectiveMode === 'stand' || (isPlayerOwned && effectiveMode !== 'patrol')) {
        return {
            chosenMove: null,
            nextDir: lastDir || getMonsterPatrolDirection(monster.id, monster.buildingId)
        };
    }
    const usesCustomRoadRules = isRoadCapableCustomMonster(monster.buildingId);
    const buildingsByTile = new Map();
    for (const building of buildings) {
        const key = `${building.x},${building.y}`;
        let bucket = buildingsByTile.get(key);
        if (!bucket) buildingsByTile.set(key, bucket = []);
        bucket.push(building);
    }
    const targetOptions = {
        buildingsByTile,
        isWrappedWorld,
        kotofeyContext,
        isApproachTileBlocked: (x, y) => blockedResourcePositions.has(`${x},${y}`) || Boolean(extraBlocked?.(x, y)),
    };
    const nextDir = lastDir || getMonsterPatrolDirection(monster.id, monster.buildingId);
    const adjacentHoldTarget = getMonsterAdjacentHoldTarget(monster, buildings, buildingData, targetOptions);
    if (adjacentHoldTarget) {
        return {
            chosenMove: null,
            nextDir: getWrappedDirectionToTarget(monster, adjacentHoldTarget, isWrappedWorld)
        };
    }

    const neighbors = getCardinalNeighborTiles(monster.x, monster.y, isWrappedWorld);

    const occupantsAt = (x, y) => buildingsByTile.get(`${x},${y}`) || [];
    const canStep = (move, from = monster) => {
        const occupants = occupantsAt(move.x, move.y);
        const bridgeStep = monsterBridgeStep(monster, from, move, occupantsAt,
            b => !b.isConstructing && !b.isDestroying && isRoadOrPavementId(b.buildingId), isWrappedWorld);
        if (bridgeStep !== undefined) return bridgeStep && !blockedResourcePositions.has(`${move.x},${move.y}`);
        if (usesCustomRoadRules) {
            return !isKotofeyTileBlocked(monster, move.x, move.y, occupants, blockedResourcePositions, kotofeyContext, isWrappedWorld, extraBlocked);
        }
        return !isMonsterTileBlocked(move.x, move.y, occupiedPositions, blockedResourcePositions, extraBlocked, isWrappedWorld) &&
            !occupants.some(b => (b.hp === undefined || b.hp > 0) && isRoadOrPavementId(b.buildingId));
    };
    const validMoves = neighbors.filter(move => canStep(move));
    if (!validMoves.length) return { chosenMove: null, nextDir };

    const recent = recentPositions || [];
    const recentKeys = new Set(recent.map(pos => `${pos.x},${pos.y}`));
    const freshMoves = validMoves.filter(move => !recentKeys.has(`${move.x},${move.y}`));
    const chaseTarget = getMonsterChaseTarget(monster, buildings, buildingData, targetOptions);
    let chosenMove = chaseTarget ? planMonsterNavigation(monster, validMoves, canStep, isWrappedWorld, recent, chaseTarget) : null;
    if (!chosenMove && freshMoves.length) {
        chosenMove = getCrowdingEscapeMove(monster, freshMoves, zoneCounts, isWrappedWorld) ||
            chooseMonsterPatrolMove(freshMoves, nextDir, true, monster.id, monster.buildingId,
                (monster.x * 31 + monster.y) >>> 0, previousPos).chosenMove;
    }
    chosenMove ??= planMonsterNavigation(monster, validMoves, canStep, isWrappedWorld, recent);

    return {
        chosenMove,
        nextDir: chosenMove ? { dx: chosenMove.dx, dy: chosenMove.dy } : nextDir
    };
}

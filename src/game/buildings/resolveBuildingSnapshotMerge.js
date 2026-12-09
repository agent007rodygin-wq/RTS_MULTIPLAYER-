// @ts-check

/**
 * @typedef {import('../../../types').PlacedBuilding} PlacedBuilding
 */

/**
 * @typedef {'keep_local_protected' | 'skip_server_dead' | 'replace_local_with_server' | 'keep_local_sticky' | 'accepted_server_matches_local' | 'accept_server_update'} BuildingMergeDecision
 */

/**
 * @typedef {Object} BuildingSnapshotMergeInput
 * @property {PlacedBuilding} serverBuilding
 * @property {PlacedBuilding | undefined} [localBuilding]
 * @property {string | null | undefined} [currentUserId]
 * @property {number} now
 * @property {number} lastInteractionAt
 * @property {number} lastMoveAt
 * @property {boolean} localIsProtectedByCombat
 * @property {number} stickyInteractionMs
 * @property {number} deletionProtectionMs
 */

/**
 * @typedef {Object} BuildingSnapshotMergeResult
 * @property {PlacedBuilding} mergedBuilding
 * @property {BuildingMergeDecision} decision
 * @property {boolean} clearLastInteraction
 * @property {boolean} shouldStickPosition
 * @property {boolean} shouldStickHealthState
 */

export const TOWN_HALL_IDS = [301, 306, 312, 331, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 360, 361, 371, 381, 413, 414, 452, 726, 752];

export function isOlderBuildingSnapshot(incoming, current) {
    return Boolean(incoming?.updated && current?.updated && incoming.updated < current.updated);
}

function preserveTrebuchetState(mergedBuilding, serverBuilding, localBuilding, now) {
    if (!localBuilding && !serverBuilding) return mergedBuilding;
    const bId = Number(mergedBuilding?.buildingId || localBuilding?.buildingId || serverBuilding?.buildingId);
    if (bId !== 703) return mergedBuilding;

    const res = { ...mergedBuilding };

    const localIsMoving = Boolean(localBuilding?.trebuchetMoveUntil && localBuilding.trebuchetMoveUntil > now);
    const serverIsMoving = Boolean(serverBuilding?.trebuchetMoveUntil && serverBuilding.trebuchetMoveUntil > now);

    if (localIsMoving && localBuilding) {
        res.x = localBuilding.x;
        res.y = localBuilding.y;
        res.zoneId = localBuilding.zoneId;
        res.trebuchetMoveStartX = localBuilding.trebuchetMoveStartX;
        res.trebuchetMoveStartY = localBuilding.trebuchetMoveStartY;
        res.trebuchetMoveTargetX = localBuilding.trebuchetMoveTargetX;
        res.trebuchetMoveTargetY = localBuilding.trebuchetMoveTargetY;
        res.trebuchetMoveStartTime = localBuilding.trebuchetMoveStartTime;
        res.trebuchetMoveDuration = localBuilding.trebuchetMoveDuration;
        res.trebuchetMoveUntil = localBuilding.trebuchetMoveUntil;
        res.trebuchetMovePath = localBuilding.trebuchetMovePath;
    } else if (serverIsMoving && serverBuilding) {
        res.trebuchetMoveStartX = serverBuilding.trebuchetMoveStartX;
        res.trebuchetMoveStartY = serverBuilding.trebuchetMoveStartY;
        res.trebuchetMoveTargetX = serverBuilding.trebuchetMoveTargetX;
        res.trebuchetMoveTargetY = serverBuilding.trebuchetMoveTargetY;
        res.trebuchetMoveStartTime = serverBuilding.trebuchetMoveStartTime;
        res.trebuchetMoveDuration = serverBuilding.trebuchetMoveDuration;
        res.trebuchetMoveUntil = serverBuilding.trebuchetMoveUntil;
        res.trebuchetMovePath = serverBuilding.trebuchetMovePath || localBuilding?.trebuchetMovePath;
    }

    res.trebuchetFacing = localBuilding?.trebuchetFacing ?? serverBuilding?.trebuchetFacing ?? res.trebuchetFacing;
    if (localBuilding?.trebuchetLoaded !== undefined) {
        res.trebuchetLoaded = localBuilding.trebuchetLoaded;
    } else if (serverBuilding?.trebuchetLoaded !== undefined) {
        res.trebuchetLoaded = serverBuilding.trebuchetLoaded;
    }
    if (localBuilding?.trebuchetChargingUntil && localBuilding.trebuchetChargingUntil > now) {
        res.trebuchetChargingUntil = localBuilding.trebuchetChargingUntil;
    } else if (serverBuilding?.trebuchetChargingUntil && serverBuilding.trebuchetChargingUntil > now) {
        res.trebuchetChargingUntil = serverBuilding.trebuchetChargingUntil;
    }
    if (localBuilding?.trebuchetFireAt && localBuilding.trebuchetFireAt > now) {
        res.trebuchetFireAt = localBuilding.trebuchetFireAt;
    } else if (serverBuilding?.trebuchetFireAt && serverBuilding.trebuchetFireAt > now) {
        res.trebuchetFireAt = serverBuilding.trebuchetFireAt;
    }
    if (localBuilding?.trebuchetAnimStart && (now - localBuilding.trebuchetAnimStart) < 3000) {
        res.trebuchetAnimStart = localBuilding.trebuchetAnimStart;
    } else if (serverBuilding?.trebuchetAnimStart && (now - serverBuilding.trebuchetAnimStart) < 3000) {
        res.trebuchetAnimStart = serverBuilding.trebuchetAnimStart;
    }
    if (localBuilding?.trebuchetTargetX !== undefined) {
        res.trebuchetTargetX = localBuilding.trebuchetTargetX;
        res.trebuchetTargetY = localBuilding.trebuchetTargetY;
    }
    if (localBuilding?.trebuchetTargetEntityId !== undefined) {
        res.trebuchetTargetEntityId = localBuilding.trebuchetTargetEntityId;
    }

    return res;
}

function preserveMortarState(mergedBuilding, serverBuilding, localBuilding, now) {
    if (!localBuilding && !serverBuilding) return mergedBuilding;
    const bId = Number(mergedBuilding?.buildingId || localBuilding?.buildingId || serverBuilding?.buildingId);
    if (bId !== 704) return mergedBuilding;

    const res = { ...mergedBuilding };
    const localFiring = Boolean(localBuilding?.mortarFireAt && (now - localBuilding.mortarFireAt) < 3000);
    const serverFiring = Boolean(serverBuilding?.mortarFireAt && (now - serverBuilding.mortarFireAt) < 3000);

    if (localFiring && localBuilding) {
        res.mortarFireAt = localBuilding.mortarFireAt;
        res.mortarTargetEntityId = localBuilding.mortarTargetEntityId;
        res.mortarTargetX = localBuilding.mortarTargetX;
        res.mortarTargetY = localBuilding.mortarTargetY;
    } else if (serverFiring && serverBuilding) {
        res.mortarFireAt = serverBuilding.mortarFireAt;
        res.mortarTargetEntityId = serverBuilding.mortarTargetEntityId;
        res.mortarTargetX = serverBuilding.mortarTargetX;
        res.mortarTargetY = serverBuilding.mortarTargetY;
    }

    return res;
}

function preserveDefenseState(mergedBuilding, serverBuilding, localBuilding, now) {
    let res = preserveTrebuchetState(mergedBuilding, serverBuilding, localBuilding, now);
    res = preserveMortarState(res, serverBuilding, localBuilding, now);
    return res;
}

function preserveTownHallTier(targetBuilding, localBuilding) {
    if (!localBuilding || !targetBuilding) return targetBuilding;
    const localThIdx = TOWN_HALL_IDS.indexOf(Number(localBuilding.buildingId));
    const targetThIdx = TOWN_HALL_IDS.indexOf(Number(targetBuilding.buildingId));
    if (localThIdx >= 0 && targetThIdx >= 0 && targetThIdx < localThIdx) {
        return {
            ...targetBuilding,
            buildingId: localBuilding.buildingId,
            hp: localBuilding.hp ?? targetBuilding.hp,
            maxHp: localBuilding.maxHp ?? targetBuilding.maxHp,
            isConstructing: localBuilding.isConstructing,
            constructionEndTime: localBuilding.constructionEndTime,
        };
    }
    return targetBuilding;
}

/**
 * @param {unknown} value
 * @param {number} now
 */
export function hasActiveDestructionWindow(value, now) {
    return Number.isFinite(Number(value)) && Number(value) > now;
}

/**
 * @param {PlacedBuilding} localBuilding
 * @param {PlacedBuilding} serverBuilding
 * @param {number} now
 */
export function shouldPreferServerRevivedBuildingState(localBuilding, serverBuilding, now) {
    const bId = Number(localBuilding?.buildingId || serverBuilding?.buildingId || 0);
    // Monsters can never be revived or healed by server snapshots while under local attack
    if (bId >= 70001 && bId <= 70010) {
        return false;
    }

    // If the local building is in an active destruction countdown window (e.g. petarda / bomb ticking down),
    // NEVER allow a stale server snapshot to cancel the explosion!
    if (hasActiveDestructionWindow(localBuilding.destructionEndTime, now)) {
        return false;
    }

    const localHasTerminalState = Boolean(
        localBuilding.isDestroying ||
        ((localBuilding.pendingDamage || 0) > 0)
    );
    if (!localHasTerminalState) return false;

    const serverIsAlive = serverBuilding.hp === undefined || serverBuilding.hp > 0;
    const serverClearedTerminalState =
        !serverBuilding.isDestroying &&
        (Number(serverBuilding.pendingDamage || 0) <= 0) &&
        !hasActiveDestructionWindow(serverBuilding.destructionEndTime, now);

    if (!serverIsAlive || !serverClearedTerminalState) return false;

    const serverHp = Number(serverBuilding.hp ?? -1);
    const localHp = Number(localBuilding.hp ?? -1);
    const serverShield = Number(serverBuilding.shieldHp || 0);
    const localShield = Number(localBuilding.shieldHp || 0);
    const serverProtection = Number(serverBuilding.protectionEndTime || 0);
    const localProtection = Number(localBuilding.protectionEndTime || 0);

    return (
        serverHp > localHp ||
        serverShield > localShield ||
        serverProtection > localProtection
    );
}

function areSettingsObjectsEqual(a, b) {
    if (!a && !b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (let i = 0; i < keysA.length; i++) {
        const k = keysA[i];
        if (a[k] !== b[k]) return false;
    }
    return true;
}

/**
 * @param {BuildingSnapshotMergeInput} input
 * @returns {BuildingSnapshotMergeResult}
 */
export function resolvePlacedBuildingSnapshotMerge(input) {
    const {
        serverBuilding,
        localBuilding,
        currentUserId,
        now,
        lastInteractionAt,
        lastMoveAt,
        localIsProtectedByCombat,
        stickyInteractionMs,
        deletionProtectionMs,
    } = input;

    // Zone, owner, and clan subscriptions can deliver different revisions of
    // the same record. An older production state must not replace a newer one.
    if (localBuilding && isOlderBuildingSnapshot(serverBuilding, localBuilding)) {
        return {
            mergedBuilding: localBuilding,
            decision: 'keep_local_sticky',
            clearLastInteraction: false,
            shouldStickPosition: false,
            shouldStickHealthState: false,
        };
    }

    const isRecentlyMoved = Number.isFinite(lastMoveAt) && (now - lastMoveAt) < stickyInteractionMs;
    const localInteractionAllowed = !!localBuilding && (
        !!localBuilding.isLocal ||
        isRecentlyMoved ||
        (!!currentUserId && localBuilding.ownerId === currentUserId) ||
        localBuilding.ownerId === '0' ||
        localBuilding.ownerId === 'guest' ||
        String(localBuilding.ownerId || '').startsWith('guest_')
    );

    if (localIsProtectedByCombat && localBuilding) {
        return {
            mergedBuilding: preserveDefenseState({
                ...localBuilding,
                isLocal: false,
            }, serverBuilding, localBuilding, now),
            decision: 'keep_local_protected',
            clearLastInteraction: false,
            shouldStickPosition: false,
            shouldStickHealthState: false,
        };
    }

    const constructionStickyMs =
        localBuilding && localBuilding.isConstructing === false && serverBuilding.isConstructing === true
            ? Math.max(stickyInteractionMs, deletionProtectionMs)
            : stickyInteractionMs;
    const effectiveInteractionAt = Math.max(Number(lastInteractionAt || 0), Number(lastMoveAt || 0));
    const timeSinceInt = now - effectiveInteractionAt;

    if (timeSinceInt < constructionStickyMs && localInteractionAllowed && localBuilding) {
        if (serverBuilding.hp !== undefined && serverBuilding.hp <= 0) {
            return {
                mergedBuilding: preserveDefenseState(serverBuilding, serverBuilding, localBuilding, now),
                decision: 'skip_server_dead',
                clearLastInteraction: false,
                shouldStickPosition: false,
                shouldStickHealthState: false,
            };
        }

        if (shouldPreferServerRevivedBuildingState(localBuilding, serverBuilding, now)) {
            return {
                mergedBuilding: preserveDefenseState({
                    ...serverBuilding,
                    isLocal: false,
                }, serverBuilding, localBuilding, now),
                decision: 'replace_local_with_server',
                clearLastInteraction: true,
                shouldStickPosition: false,
                shouldStickHealthState: false,
            };
        }

        const serverMatchesLocal = serverBuilding.workState === localBuilding.workState &&
            serverBuilding.workEndTime === localBuilding.workEndTime &&
            serverBuilding.buildingId === localBuilding.buildingId &&
            serverBuilding.gardenHarvestPhase === localBuilding.gardenHarvestPhase &&
            serverBuilding.gardenWorkerId === localBuilding.gardenWorkerId &&
            serverBuilding.x === localBuilding.x &&
            serverBuilding.y === localBuilding.y &&
            serverBuilding.zoneId === localBuilding.zoneId &&
            serverBuilding.hp === localBuilding.hp &&
            serverBuilding.lastAttackTime === localBuilding.lastAttackTime &&
            serverBuilding.lastMoveTime === localBuilding.lastMoveTime &&
            serverBuilding.shieldHp === localBuilding.shieldHp &&
            serverBuilding.shieldMaxHp === localBuilding.shieldMaxHp &&
            serverBuilding.protectionEndTime === localBuilding.protectionEndTime &&
            serverBuilding.isConstructing === localBuilding.isConstructing &&
            serverBuilding.constructionEndTime === localBuilding.constructionEndTime &&
            serverBuilding.isDestroying === localBuilding.isDestroying &&
            serverBuilding.pendingDamage === localBuilding.pendingDamage &&
            serverBuilding.destructionEndTime === localBuilding.destructionEndTime &&
            serverBuilding.monsterMode === localBuilding.monsterMode &&
            areSettingsObjectsEqual(serverBuilding.kotofeySettings, localBuilding.kotofeySettings) &&
            areSettingsObjectsEqual(serverBuilding.trollSettings, localBuilding.trollSettings) &&
            (serverBuilding.lastTrollBoostAt || 0) === (localBuilding.lastTrollBoostAt || 0);

        if (!serverMatchesLocal) {
            const shouldStickPosition = (now - lastMoveAt) < stickyInteractionMs;
            const shouldStickHealthState =
                localBuilding.hp !== serverBuilding.hp ||
                localBuilding.shieldHp !== serverBuilding.shieldHp ||
                localBuilding.shieldMaxHp !== serverBuilding.shieldMaxHp ||
                localBuilding.protectionEndTime !== serverBuilding.protectionEndTime ||
                localBuilding.isDestroying !== serverBuilding.isDestroying ||
                localBuilding.pendingDamage !== serverBuilding.pendingDamage ||
                localBuilding.destructionEndTime !== serverBuilding.destructionEndTime;

            return {
                mergedBuilding: preserveDefenseState({
                    ...serverBuilding,
                    x: shouldStickPosition ? localBuilding.x : serverBuilding.x,
                    y: shouldStickPosition ? localBuilding.y : serverBuilding.y,
                    zoneId: shouldStickPosition ? localBuilding.zoneId : serverBuilding.zoneId,
                    workState: localBuilding.workState,
                    workEndTime: localBuilding.workEndTime,
                    buildingId: localBuilding.buildingId,
                    isConstructing: localBuilding.isConstructing,
                    constructionEndTime: localBuilding.constructionEndTime,
                    ...(localBuilding.gardenHarvestPhase !== undefined ? { gardenHarvestPhase: localBuilding.gardenHarvestPhase } : {}),
                    ...(localBuilding.gardenWorkerId !== undefined ? { gardenWorkerId: localBuilding.gardenWorkerId } : {}),
                    ...(localBuilding.monsterMode !== undefined ? { monsterMode: localBuilding.monsterMode } : {}),
                    ...(localBuilding.kotofeySettings !== undefined ? { kotofeySettings: localBuilding.kotofeySettings } : {}),
                    ...(localBuilding.trollSettings !== undefined ? { trollSettings: localBuilding.trollSettings } : {}),
                    ...(localBuilding.lastTrollBoostAt !== undefined ? { lastTrollBoostAt: localBuilding.lastTrollBoostAt } : {}),
                    lastAttackTime: Math.max(serverBuilding.lastAttackTime || 0, localBuilding.lastAttackTime || 0),
                    lastMoveTime: Math.max(serverBuilding.lastMoveTime || 0, localBuilding.lastMoveTime || 0),
                    hp: shouldStickHealthState ? localBuilding.hp : serverBuilding.hp,
                    maxHp: shouldStickHealthState ? (localBuilding.maxHp ?? serverBuilding.maxHp) : serverBuilding.maxHp,
                    shieldHp: shouldStickHealthState ? localBuilding.shieldHp : serverBuilding.shieldHp,
                    shieldMaxHp: shouldStickHealthState ? localBuilding.shieldMaxHp : serverBuilding.shieldMaxHp,
                    protectionEndTime: shouldStickHealthState ? localBuilding.protectionEndTime : serverBuilding.protectionEndTime,
                    isDestroying: shouldStickHealthState ? localBuilding.isDestroying : serverBuilding.isDestroying,
                    pendingDamage: shouldStickHealthState ? localBuilding.pendingDamage : serverBuilding.pendingDamage,
                    destructionEndTime: shouldStickHealthState ? localBuilding.destructionEndTime : serverBuilding.destructionEndTime,
                    initiatorId: shouldStickHealthState ? localBuilding.initiatorId : serverBuilding.initiatorId,
                    timestamp: localBuilding.timestamp ?? serverBuilding.timestamp,
                    isLocal: false,
                }, serverBuilding, localBuilding, now),
                decision: shouldStickHealthState ? 'keep_local_sticky' : 'accept_server_update',
                clearLastInteraction: false,
                shouldStickPosition,
                shouldStickHealthState,
            };
        }

        const matchedLastTrollBoostAt = Math.max(serverBuilding.lastTrollBoostAt || 0, localBuilding.lastTrollBoostAt || 0);
        return {
            mergedBuilding: preserveDefenseState(preserveTownHallTier({
                ...serverBuilding,
                ...(localBuilding.gardenHarvestPhase !== undefined ? { gardenHarvestPhase: localBuilding.gardenHarvestPhase } : {}),
                ...(localBuilding.gardenWorkerId !== undefined ? { gardenWorkerId: localBuilding.gardenWorkerId } : {}),
                lastAttackTime: Math.max(serverBuilding.lastAttackTime || 0, localBuilding.lastAttackTime || 0),
                lastMoveTime: Math.max(serverBuilding.lastMoveTime || 0, localBuilding.lastMoveTime || 0),
                ...(matchedLastTrollBoostAt > 0 ? { lastTrollBoostAt: matchedLastTrollBoostAt } : {}),
            }, localBuilding), serverBuilding, localBuilding, now),
            decision: 'accepted_server_matches_local',
            clearLastInteraction: true,
            shouldStickPosition: false,
            shouldStickHealthState: false,
        };
    }

    const effectiveLastAttack = Math.max(serverBuilding.lastAttackTime || 0, localBuilding?.lastAttackTime || 0);
    const effectiveLastMove = Math.max(serverBuilding.lastMoveTime || 0, localBuilding?.lastMoveTime || 0);
    const effectiveLastTrollBoostAt = Math.max(serverBuilding.lastTrollBoostAt || 0, localBuilding?.lastTrollBoostAt || 0);

    // The recent-interaction branch above protects pending starts. Outside that
    // window, only fill a missing deadline for the SAME stage still working.
    // Never carry an old stage's timer into a server-confirmed new/idle/finished
    // stage, or extend a confirmed shorter deadline (e.g. acceleration).
    const isActivelyWorkingLocally = localBuilding &&
        localBuilding.workState === 'working' &&
        typeof localBuilding.workEndTime === 'number' &&
        localBuilding.workEndTime > now;

    const isSameProductionStage = Number(serverBuilding.buildingId) === Number(localBuilding?.buildingId);
    const serverHasWorkDeadline = Number.isFinite(Number(serverBuilding.workEndTime)) && Number(serverBuilding.workEndTime) > 0;
    const serverWorkDeadlineExpired = serverHasWorkDeadline && Number(serverBuilding.workEndTime) <= now;
    if (isActivelyWorkingLocally && localInteractionAllowed && isSameProductionStage &&
        serverBuilding.workState === 'working' && (!serverHasWorkDeadline || serverWorkDeadlineExpired)) {
        const effectiveWorkEndTime = localBuilding.workEndTime;

        return {
            mergedBuilding: preserveDefenseState(preserveTownHallTier({
                ...serverBuilding,
                workState: 'working',
                workEndTime: effectiveWorkEndTime,
                ...(effectiveLastAttack > 0 ? { lastAttackTime: effectiveLastAttack } : {}),
                ...(effectiveLastMove > 0 ? { lastMoveTime: effectiveLastMove } : {}),
                ...(effectiveLastTrollBoostAt > 0 ? { lastTrollBoostAt: effectiveLastTrollBoostAt } : {}),
                isLocal: false,
            }, localBuilding), serverBuilding, localBuilding, now),
            decision: 'accept_server_update',
            clearLastInteraction: false,
            shouldStickPosition: false,
            shouldStickHealthState: false,
        };
    }

    // Most snapshot records have no active local interaction or timer conflict.
    // If the server already carries the effective timestamps and no special
    // defense/Town Hall preservation applies, keep its object instead of
    // allocating a shallow clone for every building on every full-world merge.
    const resolvedBuildingId = Number(serverBuilding.buildingId || localBuilding?.buildingId || 0);
    const localTownHallTier = TOWN_HALL_IDS.indexOf(Number(localBuilding?.buildingId));
    const serverTownHallTier = TOWN_HALL_IDS.indexOf(Number(serverBuilding.buildingId));
    const needsTownHallTierPreservation = localTownHallTier >= 0 &&
        serverTownHallTier >= 0 && localTownHallTier > serverTownHallTier;
    const needsTimestampOverlay =
        (effectiveLastAttack > 0 && effectiveLastAttack !== serverBuilding.lastAttackTime) ||
        (effectiveLastMove > 0 && effectiveLastMove !== serverBuilding.lastMoveTime) ||
        (effectiveLastTrollBoostAt > 0 && effectiveLastTrollBoostAt !== serverBuilding.lastTrollBoostAt);
    if (resolvedBuildingId !== 703 && resolvedBuildingId !== 704 &&
        !needsTownHallTierPreservation && !needsTimestampOverlay) {
        return {
            mergedBuilding: serverBuilding,
            decision: 'accept_server_update',
            clearLastInteraction: false,
            shouldStickPosition: false,
            shouldStickHealthState: false,
        };
    }

    return {
        mergedBuilding: preserveDefenseState(preserveTownHallTier({
            ...serverBuilding,
            ...(effectiveLastAttack > 0 ? { lastAttackTime: effectiveLastAttack } : {}),
            ...(effectiveLastMove > 0 ? { lastMoveTime: effectiveLastMove } : {}),
            ...(effectiveLastTrollBoostAt > 0 ? { lastTrollBoostAt: effectiveLastTrollBoostAt } : {}),
        }, localBuilding), serverBuilding, localBuilding, now),
        decision: 'accept_server_update',
        clearLastInteraction: false,
        shouldStickPosition: false,
        shouldStickHealthState: false,
    };
}

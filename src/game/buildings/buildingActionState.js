/** Treat expired construction/destruction flags as stale snapshots. */
export function isBuildingUnderConstruction(building, now = Date.now()) {
    if (!building?.isConstructing) return false;
    const endTime = Number(building.constructionEndTime || 0);
    return !endTime || endTime > now;
}

export function isBuildingActivelyDestroying(building, now = Date.now()) {
    if (!building?.isDestroying) return false;
    const endTime = Number(building.destructionExpiresAt || building.destructionEndTime || 0);
    return !endTime || endTime > now;
}

/** Let tree chopping handle a click before the active building-move placement. */
export function isTreeChopClickDuringMove(moveModeActive, resourceType) {
    return moveModeActive && resourceType === 'tree';
}

/**
 * Record the fields that determine the collision key of a rendered tile.
 * The caller must capture this only after a complete tile deduplication pass.
 */
export function captureTileLayout(buildings) {
    const layout = new Map();
    for (const building of buildings) {
        layout.set(String(building.id), {
            buildingId: building.buildingId,
            x: building.x,
            y: building.y,
        });
    }
    return layout;
}

/**
 * If the exact same identities still occupy the exact same cells with the
 * same building types, no new tile collision can have appeared.
 */
export function canReuseTileLayout(knownLayout, buildings) {
    if (!knownLayout || knownLayout.size !== buildings.length) return false;
    for (const building of buildings) {
        const previous = knownLayout.get(String(building.id));
        if (!previous || previous.buildingId !== building.buildingId ||
            previous.x !== building.x || previous.y !== building.y) return false;
    }
    return true;
}

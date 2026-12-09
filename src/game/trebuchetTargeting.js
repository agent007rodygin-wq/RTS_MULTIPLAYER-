/** The last drawn eligible monster is in front when sprites overlap. */
export function pickRenderedMonster(bounds, x, y, candidatesById) {
    for (let index = bounds.length - 1; index >= 0; index--) {
        const box = bounds[index];
        if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
        const monster = candidatesById.get(box.id);
        if (monster) return monster;
    }
}

/** Once fired, only the exact live entity selected by the player can take damage. */
export function findLockedTrebuchetTarget(buildings, targetId, isValidTarget) {
    if (targetId === undefined || targetId === null || targetId === '') return undefined;
    return buildings.find(building =>
        String(building.id) === String(targetId) &&
        (building.hp === undefined || building.hp > 0) &&
        !building.isDestroying &&
        isValidTarget(building)
    );
}

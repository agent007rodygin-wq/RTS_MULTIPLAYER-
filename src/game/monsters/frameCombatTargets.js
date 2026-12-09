/** Keep snapshot order so equal-distance targets retain the same tie breaker. */
export function buildFrameCombatTargets(buildings, isMonster) {
    const byId = new Map();
    const monsters = [];
    for (const building of buildings) {
        const id = String(building.id);
        if (!byId.has(id)) byId.set(id, building);
        if (isMonster(building)) monsters.push(building);
    }
    return { byId, monsters };
}

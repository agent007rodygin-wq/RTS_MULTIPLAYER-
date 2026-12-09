// @ts-check

/**
 * Upgrades store the target level immediately. The previous level can be
 * recovered from the catalog and the timestamp pair written by handleUpgrade.
 * @param {ReadonlyMap<number, import('../../../types').Building>} definitions
 */
export function createHousingCapacityLookup(definitions) {
    /** @type {Map<number, import('../../../types').Building | null>} */
    const previousLevels = new Map();
    for (const definition of definitions.values()) {
        if (definition.upgradesTo === undefined) continue;
        const targetId = Number(definition.upgradesTo);
        previousLevels.set(targetId, previousLevels.has(targetId) ? null : definition);
    }

    /** @param {Pick<import('../../../types').PlacedBuilding, 'buildingId' | 'isConstructing' | 'constructionEndTime' | 'lastAttackTime'>} building */
    return building => {
        const id = Number(building.buildingId);
        const current = definitions.get(id);
        const capacity = current?.stats.populationBonus || 0;
        if (!building.isConstructing || !capacity) return capacity;

        const startedAt = Number(building.lastAttackTime);
        const durationMs = (current?.stats.constructionTimeSeconds || 0) * 1000;
        if (startedAt > 0 && durationMs > 0 && Number(building.constructionEndTime) === startedAt + durationMs) {
            return previousLevels.get(id)?.stats.populationBonus || 0;
        }
        return 0;
    };
}

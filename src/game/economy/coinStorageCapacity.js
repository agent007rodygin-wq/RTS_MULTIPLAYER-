// @ts-check

export const BASE_GOLD_CAPACITY = 1000;
export const QUEEN_EXTRA_CAPACITY = 1000000;

/**
 * Calculates the total gold coin capacity for a player based on their placed storage buildings.
 *
 * Rules:
 * 1. Default capacity for a player without storages is 1000 (BASE_GOLD_CAPACITY).
 * 2. When a player places coin storages, the limit grows with each storage based on its level
 *    (using `stats.increasesGoldCapacity` from the building definition).
 * 3. Dead, tombstoned, or deleting buildings do not count.
 * 4. Deduplicates buildings by ID so buildings present in both local state and server snapshots
 *    are counted exactly once.
 * 5. Handles both numeric and string building IDs (e.g. 27 vs "27").
 * 6. If the player is Queen, adds the royal bonus (+1,000,000).
 *
 * @param {Object} params
 * @param {Iterable<any>} params.buildings - Collection or array of placed buildings
 * @param {(id: number | string | undefined | null) => any} params.getBuildingById - Building definition lookup
 * @param {boolean} [params.isQueen=false] - Whether the player is Queen
 * @param {(b: any) => boolean} [params.isBuildingAlive] - Liveness check
 * @param {(id: string) => boolean} [params.isBuildingTombstoned] - Tombstone check
 * @param {(id: string) => boolean} [params.isBuildingDeleting] - Deletion check
 * @param {number} [params.baseCapacity=1000] - Base capacity
 * @returns {number} Total gold capacity
 */
export function calculateGoldCapacity({
    buildings,
    getBuildingById,
    isQueen = false,
    isBuildingAlive = (b) => (b?.hp ?? 1) > 0,
    isBuildingTombstoned = () => false,
    isBuildingDeleting = () => false,
    baseCapacity = BASE_GOLD_CAPACITY,
}) {
    if (!buildings || typeof getBuildingById !== 'function') {
        return baseCapacity + (isQueen ? QUEEN_EXTRA_CAPACITY : 0);
    }

    // Deduplicate by building ID
    const uniqueMap = new Map();
    for (const b of buildings) {
        if (!b) continue;
        const strId = String(b.id ?? b.tempId ?? '');
        if (strId) {
            uniqueMap.set(strId, b);
        }
    }

    let additionalCapacity = 0;
    for (const b of uniqueMap.values()) {
        const idStr = String(b.id ?? '');
        if (!isBuildingAlive(b) || isBuildingTombstoned(idStr) || isBuildingDeleting(idStr)) {
            continue;
        }

        const info = getBuildingById(b.buildingId);
        if (!info) continue;

        const inc = Number(info.stats?.increasesGoldCapacity || 0);
        if (inc > 0) {
            additionalCapacity += inc;
        }
    }

    return baseCapacity + additionalCapacity + (isQueen ? QUEEN_EXTRA_CAPACITY : 0);
}

// @ts-check

/**
 * @typedef {import('../../../types').PlacedBuilding} PlacedBuilding
 */

/**
 * @typedef {'accept_reconnect_snapshot' | 'suppress_tombstoned_buildings'} ReconnectTombstoneDecision
 */

/**
 * @typedef {Object} FilterReconnectSnapshotBuildingsByTombstonesInput
 * @property {Iterable<PlacedBuilding>} reconnectBuildings
 * @property {Iterable<string>} activeDeletingBuildingIds
 * @property {Iterable<string>} activeConfirmedDeletedBuildingIds
 */

/**
 * @typedef {Object} FilterReconnectSnapshotBuildingsByTombstonesResult
 * @property {PlacedBuilding[]} visibleBuildings
 * @property {string[]} suppressedBuildingIds
 * @property {ReconnectTombstoneDecision} decision
 */

/**
 * Pure App-level reconnect suppression for buildings currently protected by a
 * local deletion tombstone.
 *
 * The caller owns tombstone lifetime and active-id selection; this helper only
 * applies the already-active decision to the reconnect snapshot payload.
 *
 * @param {FilterReconnectSnapshotBuildingsByTombstonesInput} input
 * @returns {FilterReconnectSnapshotBuildingsByTombstonesResult}
 */
export function filterReconnectSnapshotBuildingsByTombstones(input) {
    const reconnectBuildings = input?.reconnectBuildings ?? [];
    const activeDeletingSource = input?.activeDeletingBuildingIds ?? [];
    const activeConfirmedDeletedSource = input?.activeConfirmedDeletedBuildingIds ?? [];
    const activeDeletingBuildingIds = activeDeletingSource instanceof Set
        ? activeDeletingSource
        : new Set(Array.from(activeDeletingSource, String));
    const activeConfirmedDeletedBuildingIds = activeConfirmedDeletedSource instanceof Set
        ? activeConfirmedDeletedSource
        : new Set(Array.from(activeConfirmedDeletedSource, String));

    const visibleBuildings = [];
    const suppressedBuildingIds = [];

    for (const building of reconnectBuildings) {
        const id = String(building?.id ?? '');
        if (!id || (
            !activeDeletingBuildingIds.has?.(id) &&
            !activeConfirmedDeletedBuildingIds.has?.(id)
        )) {
            visibleBuildings.push(building);
            continue;
        }
        suppressedBuildingIds.push(id);
    }

    return {
        visibleBuildings,
        suppressedBuildingIds,
        decision: suppressedBuildingIds.length > 0
            ? 'suppress_tombstoned_buildings'
            : 'accept_reconnect_snapshot',
    };
}

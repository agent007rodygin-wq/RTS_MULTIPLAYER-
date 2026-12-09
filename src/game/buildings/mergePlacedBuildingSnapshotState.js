/**
 * Merge the latest server snapshot into React's building array while keeping
 * local optimistic buildings and a live owned Town Hall during sync gaps.
 *
 * The caller prepares `processedIds` once per snapshot. A single pass over the
 * previous array replaces the former two full-array filters.
 */
export function mergePlacedBuildingSnapshotState({
  previous,
  nextBuildings,
  processedIds,
  isBuildingDeleting,
  deletingBuildingIds,
  townHallIds,
  currentUserId,
}) {
  const newlyAdded = [];
  const ownedTownHallsInPrevious = [];

  for (let i = 0; i < previous.length; i++) {
    const building = previous[i];
    const id = String(building.id);
    const alive = (building.hp ?? 1) > 0;

    if (
      alive &&
      !processedIds.has(id) &&
      !isBuildingDeleting(id)
    ) {
      newlyAdded.push(building);
    }

    if (
      alive &&
      townHallIds.has(Number(building.buildingId)) &&
      building.ownerId === currentUserId &&
      !deletingBuildingIds.has(id)
    ) {
      ownedTownHallsInPrevious.push(building);
    }
  }

  const result = [...nextBuildings, ...newlyAdded];
  if (ownedTownHallsInPrevious.length === 0) return result;

  const hasOwnedTownHallInResult =
    nextBuildings.some((building) =>
      townHallIds.has(Number(building.buildingId)) && building.ownerId === currentUserId
    ) || newlyAdded.some((building) =>
      townHallIds.has(Number(building.buildingId)) && building.ownerId === currentUserId
    );
  if (hasOwnedTownHallInResult) return result;

  const townHallsToRecover = ownedTownHallsInPrevious.filter((townHall) => {
    const id = String(townHall.id);
    if (isBuildingDeleting(id)) return false;
    if ((townHall.hp ?? 1) <= 0) return false;
    if (townHall.isDestroying) return false;
    return true;
  });

  return townHallsToRecover.length > 0
    ? [...result, ...townHallsToRecover]
    : result;
}

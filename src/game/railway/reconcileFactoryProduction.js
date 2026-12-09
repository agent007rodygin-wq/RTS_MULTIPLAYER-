/** Apply only to the cycle that was actually requested; never roll back a newer local command. */
export function reconcileFactoryProduction(building, confirmation) {
    const {requested, building: server} = confirmation;
    if (String(building.id) !== requested.id || Number(building.buildingId) !== requested.buildingId ||
        Number(server.buildingId) !== requested.buildingId || String(building.ownerId) !== String(server.ownerId) ||
        Number(building.workEndTime || 0) !== requested.endTime) return building;
    const localRevision = Date.parse(building.updated || '');
    const serverRevision = Date.parse(server.updated || '');
    if (Number.isFinite(localRevision) && Number.isFinite(serverRevision) && localRevision > serverRevision) return building;
    if (!['idle','working','finished'].includes(server.workState) || !Number.isFinite(server.workEndTime)) return building;
    return {...building, workState:server.workState, workEndTime:server.workEndTime,
        ...(server.updated ? {updated:server.updated} : {})};
}

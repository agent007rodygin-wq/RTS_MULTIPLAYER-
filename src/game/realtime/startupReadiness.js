/** Chat is background-only; entry still requires confirmed camera terrain and buildings.
 * @param {{userId: string|null, myBuildingsOwner: string|null, chatOwner?: string|null, profileOwner: string|null, ring?: number, zones: string[], statuses: Map<string, {buildingsLoaded?: boolean, resourcesLoaded?: boolean}>}} state */
export function areStartupSnapshotsReady(state) {
    return Boolean(state.userId && state.myBuildingsOwner === state.userId &&
        state.profileOwner === state.userId && state.zones.length &&
        state.zones.every(zone => {
            const status = state.statuses.get(zone);
            return status?.buildingsLoaded && status?.resourcesLoaded;
        }));
}

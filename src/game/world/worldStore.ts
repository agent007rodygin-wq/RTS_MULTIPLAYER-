import type { PlacedBuilding } from '../../../types';

export interface LocalBuildingIndex {
    sourceRef: PlacedBuilding[] | null;
    byId: Map<string, PlacedBuilding>;
    byGameId: Map<string, PlacedBuilding>;
    byTraceId: Map<string, PlacedBuilding>;
}

/**
 * Persistent off-React building index & incremental zone cache.
 * Avoids rebuilding 18,000+ entry Maps from scratch on every zone or realtime snapshot.
 */
export class WorldBuildingStore {
    private localIndex: LocalBuildingIndex = {
        sourceRef: null,
        byId: new Map(),
        byGameId: new Map(),
        byTraceId: new Map(),
    };

    public readonly zoneBuildingsByZone = new Map<string, Map<string, PlacedBuilding>>();
    public readonly combinedZoneBuildings = new Map<string, PlacedBuilding>();
    public readonly dirtyIds = new Set<string>();
    public readonly stickyIds = new Set<string>();
    public readonly committedById = new Map<string, PlacedBuilding>();
    public readonly committedTileOccupants = new Map<string | number, PlacedBuilding>();
    public readonly committedTileKeyById = new Map<string, string | number>();
    public readonly committedMonsters = new Map<string, PlacedBuilding>();
    public readonly committedTimerCandidates = new Map<string, PlacedBuilding>();
    public readonly committedTownHallIds = new Set<string>();
    public committedArray: PlacedBuilding[] | null = null;
    public version = 0;

    /**
     * Incrementally updates cached zones and keeps `combinedZoneBuildings` in sync
     * by touching ONLY added/updated/pruned zone entries instead of copying all 18k records.
     */
    public applyZoneSnapshot(
        incomingByZone: Map<string, Map<string, PlacedBuilding>>,
        activeZoneSet: Set<string>,
        isZoneAdjacentToAny: (zoneId: string, activeSet: Set<string>) => boolean,
    ): { changedCount: number } {
        let changedCount = 0;

        // 1. Update each incoming zone incrementally
        incomingByZone.forEach((nextZoneMap, zId) => {
            const prevZoneMap = this.zoneBuildingsByZone.get(zId);
            if (prevZoneMap) {
                // Remove buildings that disappeared from this zone
                prevZoneMap.forEach((_, bId) => {
                    if (!nextZoneMap.has(bId)) {
                        this.combinedZoneBuildings.delete(bId);
                        this.dirtyIds.add(bId);
                        changedCount++;
                    }
                });
            }
            // Insert/update buildings in this zone
            nextZoneMap.forEach((building, bId) => {
                const existing = this.combinedZoneBuildings.get(bId);
                if (existing !== building) {
                    this.combinedZoneBuildings.set(bId, building);
                    this.dirtyIds.add(bId);
                    changedCount++;
                }
            });
            this.zoneBuildingsByZone.set(zId, nextZoneMap);
        });

        // 2. Prune distant zones that are neither active nor adjacent
        for (const cachedZoneId of Array.from(this.zoneBuildingsByZone.keys())) {
            if (!activeZoneSet.has(cachedZoneId) && !isZoneAdjacentToAny(cachedZoneId, activeZoneSet)) {
                const prunedMap = this.zoneBuildingsByZone.get(cachedZoneId);
                if (prunedMap) {
                    prunedMap.forEach((_, bId) => {
                        this.combinedZoneBuildings.delete(bId);
                        this.dirtyIds.add(bId);
                        changedCount++;
                    });
                }
                this.zoneBuildingsByZone.delete(cachedZoneId);
            }
        }

        if (changedCount > 0) this.version++;
        return { changedCount };
    }

    public markDirty(id: string): void {
        this.dirtyIds.add(id);
    }

    public markMapDiffDirty(
        prevMap: ReadonlyMap<string | number, PlacedBuilding>,
        nextMap: ReadonlyMap<string | number, PlacedBuilding>,
    ): void {
        prevMap.forEach((prevVal, key) => {
            const nextVal = nextMap.get(key);
            if (nextVal !== prevVal) this.dirtyIds.add(String(key));
        });
        nextMap.forEach((nextVal, key) => {
            if (prevMap.get(key) !== nextVal) this.dirtyIds.add(String(key));
        });
    }

    public deleteCommittedBuilding(id: string): boolean {
        const existed = this.committedById.delete(id);
        const oldKey = this.committedTileKeyById.get(id);
        if (oldKey !== undefined) {
            const occ = this.committedTileOccupants.get(oldKey);
            if (occ && String(occ.id) === id) {
                this.committedTileOccupants.delete(oldKey);
            }
            this.committedTileKeyById.delete(id);
        }
        this.committedMonsters.delete(id);
        this.committedTimerCandidates.delete(id);
        this.committedTownHallIds.delete(id);
        this.stickyIds.delete(id);
        return existed;
    }

    public setCommittedBuilding(
        building: PlacedBuilding,
        tileKey: string | number,
        getTileScore: (b: PlacedBuilding) => number,
        flags: { isMonster: boolean; isTimerCandidate: boolean; isTownHall: boolean; isSticky: boolean },
    ): boolean {
        const id = String(building.id);
        const prev = this.committedById.get(id);
        const oldKey = this.committedTileKeyById.get(id);
        if (oldKey !== undefined && oldKey !== tileKey) {
            const oldOcc = this.committedTileOccupants.get(oldKey);
            if (oldOcc && String(oldOcc.id) === id) {
                this.committedTileOccupants.delete(oldKey);
            }
        }

        const curOcc = this.committedTileOccupants.get(tileKey);
        if (!curOcc || String(curOcc.id) === id || getTileScore(building) >= getTileScore(curOcc)) {
            this.committedTileOccupants.set(tileKey, building);
            this.committedTileKeyById.set(id, tileKey);
            this.committedById.set(id, building);
        } else {
            // Lost tile conflict to a higher-priority occupant on the same tile
            return prev !== undefined;
        }

        if (flags.isMonster) this.committedMonsters.set(id, building);
        else this.committedMonsters.delete(id);

        if (flags.isTimerCandidate) this.committedTimerCandidates.set(id, building);
        else this.committedTimerCandidates.delete(id);

        if (flags.isTownHall) this.committedTownHallIds.add(id);
        else this.committedTownHallIds.delete(id);

        if (flags.isSticky) this.stickyIds.add(id);
        else this.stickyIds.delete(id);

        return prev !== building || oldKey !== tileKey;
    }

    public syncFromFullMerge(
        buildings: PlacedBuilding[],
        getTileKey: (b: PlacedBuilding) => string | number,
        classify: (b: PlacedBuilding) => { isMonster: boolean; isTimerCandidate: boolean; isTownHall: boolean; isSticky: boolean },
    ): void {
        this.committedById.clear();
        this.committedTileOccupants.clear();
        this.committedTileKeyById.clear();
        this.committedMonsters.clear();
        this.committedTimerCandidates.clear();
        this.committedTownHallIds.clear();
        this.stickyIds.clear();
        for (let i = 0; i < buildings.length; i++) {
            const b = buildings[i];
            const id = String(b.id);
            const tileKey = getTileKey(b);
            this.committedById.set(id, b);
            this.committedTileOccupants.set(tileKey, b);
            this.committedTileKeyById.set(id, tileKey);
            const flags = classify(b);
            if (flags.isMonster) this.committedMonsters.set(id, b);
            if (flags.isTimerCandidate) this.committedTimerCandidates.set(id, b);
            if (flags.isTownHall) this.committedTownHallIds.add(id);
            if (flags.isSticky) this.stickyIds.add(id);
        }
        this.committedArray = buildings;
        this.dirtyIds.clear();
    }

    /**
     * Removes a single building ID from both per-zone and combined caches.
     */
    public removeBuildingById(id: string): void {
        if (this.combinedZoneBuildings.delete(id)) {
            this.dirtyIds.add(id);
            this.version++;
        }
        this.zoneBuildingsByZone.forEach((zMap) => {
            zMap.delete(id);
        });
    }

    /**
     * Returns O(1) lookup maps for `prev`, reusing cached maps when `prev` reference is unchanged.
     */
    public getLocalIndex(prev: PlacedBuilding[]): LocalBuildingIndex {
        if (this.localIndex.sourceRef === prev) {
            return this.localIndex;
        }
        const byId = new Map<string, PlacedBuilding>();
        const byGameId = new Map<string, PlacedBuilding>();
        const byTraceId = new Map<string, PlacedBuilding>();
        for (let i = 0; i < prev.length; i++) {
            const lb = prev[i];
            const lid = String(lb.id);
            byId.set(lid, lb);
            if (lb.gameId) byGameId.set(String(lb.gameId), lb);
            if (lb.clientBuildTraceId) byTraceId.set(String(lb.clientBuildTraceId), lb);
            const tempId = (lb as PlacedBuilding & { tempId?: string }).tempId;
            if (tempId) byTraceId.set(String(tempId), lb);
        }
        this.localIndex = { sourceRef: prev, byId, byGameId, byTraceId };
        return this.localIndex;
    }

    public clear(): void {
        this.zoneBuildingsByZone.clear();
        this.combinedZoneBuildings.clear();
        this.dirtyIds.clear();
        this.stickyIds.clear();
        this.committedById.clear();
        this.committedTileOccupants.clear();
        this.committedTileKeyById.clear();
        this.committedMonsters.clear();
        this.committedTimerCandidates.clear();
        this.committedTownHallIds.clear();
        this.committedArray = null;
        this.localIndex = {
            sourceRef: null,
            byId: new Map(),
            byGameId: new Map(),
            byTraceId: new Map(),
        };
        this.version++;
    }
}

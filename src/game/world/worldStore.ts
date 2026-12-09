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
                        changedCount++;
                    }
                });
            }
            // Insert/update buildings in this zone
            nextZoneMap.forEach((building, bId) => {
                const existing = this.combinedZoneBuildings.get(bId);
                if (existing !== building) {
                    this.combinedZoneBuildings.set(bId, building);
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
                        changedCount++;
                    });
                }
                this.zoneBuildingsByZone.delete(cachedZoneId);
            }
        }

        if (changedCount > 0) this.version++;
        return { changedCount };
    }

    /**
     * Removes a single building ID from both per-zone and combined caches.
     */
    public removeBuildingById(id: string): void {
        if (this.combinedZoneBuildings.delete(id)) {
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
        this.localIndex = {
            sourceRef: null,
            byId: new Map(),
            byGameId: new Map(),
            byTraceId: new Map(),
        };
        this.version++;
    }
}

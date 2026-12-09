import type { Building, PlacedBuilding } from '../../../types';
import { pb, invalidateDocMetadataCache } from '../../pocketbase';

export function isRailwayProductionDefinition(definition?: Building) {
    return definition?.category === 'Заводы' && Boolean(definition.stats.workTimeSeconds && definition.stats.produces?.length);
}

export type FactoryProductionSnapshot = Pick<PlacedBuilding, 'ownerId' | 'buildingId' | 'workState'> & {
    id: string;
    workEndTime: number;
    updated: string;
};
export type FactoryProductionConfirmation = {
    requested: { id: string; buildingId: number; endTime: number };
    building: FactoryProductionSnapshot;
};

type CollectionResult = { id: string; items: Record<number, number> };

export async function collectRailwayProduction(buildings: PlacedBuilding[], onConfirmed?: (states: FactoryProductionConfirmation[]) => void) {
    const collected = new Map<string, Record<number, number>>();
    for (let i = 0; i < buildings.length; i += 32) {
        const sliceIds = buildings.slice(i, i + 32).map(b => String(b.id));
        const requests = buildings.slice(i, i + 32).map(building => ({
            id: String(building.id), buildingId: Number(building.buildingId),
            endTime: Number(building.workEndTime ?? 0),
        }));
        const { collected: chunk, buildings: confirmed = [] } = await pb.send<{
            collected: CollectionResult[]; buildings?: FactoryProductionSnapshot[];
        }>('/api/basingse/railway/collect', {
            method: 'POST',
            requestKey: null,
            body: { buildings: requests },
        });
        invalidateDocMetadataCache('buildings', sliceIds);
        for (const { id, items } of chunk) collected.set(id, items);
        if (onConfirmed && confirmed.length) {
            const states = confirmed.flatMap(building => {
                const requested = requests.find(request => request.id === building.id);
                return requested ? [{ requested, building }] : [];
            });
            // UI reconciliation must never suppress a successfully claimed reward.
            try { onConfirmed(states); } catch (error) { console.error('[Production] Reconciliation failed', error); }
        }
    }
    return collected;
}

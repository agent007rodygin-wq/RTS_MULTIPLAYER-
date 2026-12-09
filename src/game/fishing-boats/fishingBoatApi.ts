import { pb } from '../../pocketbase';

const root = '/api/basingse/fishing-boats';
export type Cell = { x: number; y: number };

export type FishingBoat = Cell & {
    id: string;
    placement: 'water' | 'shipyard';
    phase: 'idle' | 'auto' | 'manual' | 'returning' | 'waiting';
    hp: number;
    canStore?: boolean;
    capacity: number;
    load: number;
    cargoValue: number;
    nextAt: number;
    lastCastAt: number;
};
export type FishingFleet = {
    shipyardId: string;
    level: number;
    fleetCount: number;
    fleetLimit: number;
    hasWater: boolean;
    boats: FishingBoat[];
};
export type FishingSpecies = { id: string; name: string; price: number; tier: number; art: string };
export type FishingFleetCommand = 'status' | 'buy' | 'launch' | 'upgrade-boat' | 'upgrade-yard' | 'store';
export type FishingVoyageCommand = 'status' | 'auto' | 'manual' | 'recall' | 'move' | 'cast';

export type NavigationView = FishingBoat & {
    voyage: { heading?:1|3|5|7; from?: Cell; to?: Cell; departedAt?: number; arrivesAt?: number; castStartedAt?: number; castEndsAt?: number };
    sonar: { strength: number; suggested: (Cell & { strength: number }) | null };
    caught: string | null;
    fry?: {name: string} | null;
    hasReachableShipyard?: boolean;
    serverNow: number;
    salePrice?: number;
    lastSale: { at?: number; count?: number; coins?: number; port?:Cell };
};

export function fishingFleet(shipyardId: string, action: FishingFleetCommand, boatId?:string, requestId?:string) {
    return pb.send<FishingFleet>(root+'/fleet',{
        method:'POST',requestKey:null,body:{shipyardId,action,boatId,requestId},
    });
}

export function commandFishingBoat(boatId:string, action:FishingVoyageCommand, target?:Cell, operationId?:string) {
    return pb.send<NavigationView>(root+'/navigate',{
        method:'POST',requestKey:null,body:{boatId,action,...target,operationId},
    });
}

export async function fishingCatalog() {
    const {fish}=await pb.send<{fish:FishingSpecies[]}>(root+'/catalog',{method:'GET',requestKey:null});
    return fish;
}

export function attackFishingBoat(boatId:string,resourceId:number,quantity:number,requestId:string){
    return pb.send<{attackAt:number}>(root+'/attack',{
        method:'POST',requestKey:null,body:{boatId,resourceId,quantity,requestId},
    });
}

export function sellFishingBoat(boatId: string, requestId: string) {
    return pb.send<{ soldBoatId: string; coins: number; serverNow: number }>(root+'/sell', {
        method: 'POST', requestKey: null, body: { boatId, requestId },
    });
}

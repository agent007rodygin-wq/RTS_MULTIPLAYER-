import { consumeRecipe, loadBatch } from './railCargo.js';

/**
 * @typedef {Record<number, number>} Cargo
 * @typedef {{wagons:(Cargo|null)[],phase:string,arriveAt?:number,cycleEndsAt?:number}} Trip
 * @typedef {{kind:'pickup',ready:boolean,batch:Cargo}} PickupStop
 * @typedef {{kind:'process',state:'idle'|'working'|'finished',ready?:boolean,batch?:Cargo,
 *     cycleEndsAt?:number,recipe?:{id:number,amount:number}[],durationMs?:number}} ProcessStop
 */

/**
 * Decide what the current stop can do. Persist the result and production change
 * in the same transaction before committing an arrival.
 * @param {Trip} trip
 * @param {PickupStop | ProcessStop | {kind:'station'}} stop
 * @param {number} now
 */
export function arriveAtRailStop(trip, stop, now) {
    if (now < (trip.arriveAt ?? 0)) return {status:'in-transit'};

    if (stop.kind === 'station') {
        /** @type {Cargo} */
        const cargo = {};
        for (const batch of trip.wagons) {
            for (const [id, amount] of Object.entries(batch ?? {})) {
                const item = Number(id);
                cargo[item] = (cargo[item] ?? 0) + amount;
            }
        }
        return {status:'deliver', cargo, wagons:trip.wagons.map(() => null)};
    }

    if (stop.kind === 'pickup') {
        if (!stop.ready) return {status:'skip', reason:'not-ready'};
        const wagons = loadBatch(trip.wagons, stop.batch);
        return wagons ? {status:'collect', wagons} : {status:'skip', reason:'full'};
    }

    if (trip.phase === 'processing') {
        if (!trip.cycleEndsAt || trip.cycleEndsAt !== stop.cycleEndsAt) {
            return {status:'blocked', reason:'cycle-changed'};
        }
        if (now < trip.cycleEndsAt || !stop.ready) return {status:'waiting', readyAt:trip.cycleEndsAt};
        const wagons = stop.batch && loadBatch(trip.wagons, stop.batch);
        return wagons ? {status:'collect', wagons} : {status:'blocked', reason:'full'};
    }

    if (stop.state !== 'idle') return {status:'blocked', reason:'plant-busy'};
    if (!stop.recipe?.length || !stop.durationMs || !Number.isSafeInteger(stop.durationMs) || stop.durationMs < 0) {
        return {status:'blocked', reason:'invalid-recipe'};
    }
    const wagons = consumeRecipe(trip.wagons, stop.recipe);
    if (!wagons) return {status:'blocked', reason:'missing-ingredients'};
    if (!wagons.includes(null)) return {status:'blocked', reason:'full'};
    return {status:'start', wagons, readyAt:now + stop.durationMs};
}

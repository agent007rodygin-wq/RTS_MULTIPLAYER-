/**
 * @typedef {Record<number, number>} Batch
 * @typedef {(Batch|null)[]} Wagons
 */

/**
 * @param {Wagons} wagons
 * @param {Batch} batch
 * @returns {Wagons|null} A new manifest, or null if the train is full.
 */
export function loadBatch(wagons, batch) {
    const slot = wagons.indexOf(null);
    if (slot === -1 || !Object.keys(batch).length) return null;
    const loaded = wagons.slice();
    loaded[slot] = {...batch};
    return loaded;
}

/**
 * @param {Wagons} wagons
 * @param {{id:number,amount:number}[]} ingredients
 * @returns {Wagons|null} A new manifest, or null if the complete recipe cannot be paid.
 */
export function consumeRecipe(wagons, ingredients) {
    const remainder = wagons.map(batch => batch && {...batch});
    for (const {id, amount} of ingredients) {
        let needed = amount;
        for (const batch of remainder) {
            if (!batch || !batch[id]) continue;
            const taken = Math.min(batch[id], needed);
            batch[id] -= taken;
            if (!batch[id]) delete batch[id];
            needed -= taken;
            if (needed === 0) break;
        }
        if (needed !== 0) return null;
    }
    return remainder.map(batch => batch && Object.keys(batch).length ? batch : null);
}

export const KNOWN_LOOT_IDS_STORAGE_KEY = 'basingse.knownLootIds.v1';

const validLootId = value => typeof value === 'string' && /^[a-z0-9]{15}$/i.test(value);
const resolveStorage = storage => {
    if (storage !== undefined) return storage;
    try { return globalThis.localStorage; } catch { return undefined; }
};

export function loadKnownLootIds(storage) {
    storage = resolveStorage(storage);
    try {
        const stored = JSON.parse(storage?.getItem(KNOWN_LOOT_IDS_STORAGE_KEY) || '[]');
        return new Set(Array.isArray(stored) ? stored.filter(validLootId).slice(-2048) : []);
    } catch {
        return new Set();
    }
}

export function rememberKnownLootId(ids, id, storage) {
    if (!validLootId(id)) return;
    storage = resolveStorage(storage);
    ids.add(id);
    try {
        const stored = JSON.parse(storage?.getItem(KNOWN_LOOT_IDS_STORAGE_KEY) || '[]');
        const merged = new Set(Array.isArray(stored) ? stored.filter(validLootId) : []);
        merged.add(id);
        const bounded = [...merged].slice(-2048);
        storage?.setItem(KNOWN_LOOT_IDS_STORAGE_KEY, JSON.stringify(bounded));
        ids.clear();
        for (const knownId of bounded) ids.add(knownId);
    } catch {
        // The in-memory set still prevents duplicate work for this page session.
    }
}

export function isDuplicateLootIdError(error) {
    return Number(error?.status || error?.response?.status) === 400 &&
        (error?.data?.data?.id?.code === 'validation_not_unique' ||
            error?.response?.data?.data?.id?.code === 'validation_not_unique');
}

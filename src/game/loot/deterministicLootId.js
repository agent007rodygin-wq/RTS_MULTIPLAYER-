/**
 * Build a deterministic 15-character alphanumeric PocketBase record ID for dropped loot.
 * PocketBase enforces `^[a-z0-9]{15}$` on `id` and `max: 30` on `dropped_items.gameId`.
 */
export function buildDeterministicLootId(lifeKey, itemId, occurrence) {
    const raw = `${String(lifeKey)}:${String(itemId)}:${Number(occurrence) || 0}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < raw.length; i++) {
        const ch = raw.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= ch + (i * 31);
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    const p1 = (h1 >>> 0).toString(36).padStart(7, '0');
    const p2 = (h2 >>> 0).toString(36).padStart(7, '0');
    return `l${p1}${p2}`.slice(0, 15).padEnd(15, '0');
}

export function buildRandomLootId() {
    const ts = Date.now().toString(36);
    const rnd = Math.random().toString(36).slice(2, 10);
    return `d${ts}${rnd}`.replace(/[^a-z0-9]/g, '0').slice(0, 15).padEnd(15, '0');
}

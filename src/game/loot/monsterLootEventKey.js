/**
 * Give each destruction of a persistent monster slot its own stable loot key.
 * Monster slot IDs and record creation dates survive respawns, so neither can
 * identify a death by itself. Bomb command/timing fields are persisted and
 * shared by clients; updated is the compatibility fallback for older records.
 */
export function buildMonsterLootEventKey(target, fallbackNow = Date.now()) {
    const docId = String(target.gameId || target.id);
    const birth = target.timestamp || target.created || docId;
    const charge = target.destructionCharge || {};
    const eventId = charge.commandId || charge.startedAt || target.destructionStartedAt ||
        target.destructionExpiresAt || target.updated || fallbackNow;
    return `${docId}:${birth}:death:${eventId}`;
}

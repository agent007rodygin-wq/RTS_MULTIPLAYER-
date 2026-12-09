export function pruneMonsterCaches(lastSeenAt, caches, now, ttlMs) {
    // Some entries originate in animation/AI code before the next server merge.
    // Give them one full TTL before considering them stale.
    for (const cache of caches) {
        for (const key of cache.keys()) {
            const id = String(key);
            if (!lastSeenAt.has(id)) lastSeenAt.set(id, now);
            else if (now - lastSeenAt.get(id) > ttlMs) cache.delete(key);
        }
    }
    for (const [id, seenAt] of lastSeenAt) {
        if (now - seenAt > ttlMs) lastSeenAt.delete(id);
    }
}

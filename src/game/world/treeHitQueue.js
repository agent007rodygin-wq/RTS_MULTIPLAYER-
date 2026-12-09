// Serialize mutations for each tree while exposing whether the queued hits
// cover its remaining health. Only server replies confirm rewards and depletion.
export function enqueueTreeHit(pending, key, limit, run, onPendingFell) {
    const existing = pending.get(key);
    if (existing) {
        if (existing.hits.length >= existing.remainingHealth) return false;
        existing.hits.push(run);
        onPendingFell?.(existing.hits.length >= existing.remainingHealth);
        return true;
    }

    const hits = [run];
    const state = { hits, remainingHealth: limit };
    pending.set(key, state);
    onPendingFell?.(hits.length >= state.remainingHealth);
    void (async () => {
        try {
            let remainingHealth;
            while (hits.length) {
                remainingHealth = await hits[0](remainingHealth);
                hits.shift();
                if (!remainingHealth) break;
                state.remainingHealth = remainingHealth;
                hits.length = Math.min(hits.length, remainingHealth);
                onPendingFell?.(hits.length >= remainingHealth);
            }
        } finally {
            pending.delete(key);
            onPendingFell?.(false);
        }
    })();
    return true;
}

/** Serialize a fast follow-up garden start behind the local harvest write. */
export function createGardenTransitionGate() {
    const harvestWrites = new Map();
    const queuedStarts = new Map();

    return {
        trackHarvest(key, promise) {
            const tracked = Promise.resolve(promise).then(
                () => true,
                () => false,
            );
            harvestWrites.set(key, tracked);
            void tracked.then(committed => {
                if (harvestWrites.get(key) !== tracked) return;
                harvestWrites.delete(key);
                const start = queuedStarts.get(key);
                queuedStarts.delete(key);
                if (start) start(committed);
            });
            return tracked;
        },

        queueStart(key, start) {
            if (!harvestWrites.has(key)) return false;
            if (!queuedStarts.has(key)) queuedStarts.set(key, start);
            return true;
        },
    };
}

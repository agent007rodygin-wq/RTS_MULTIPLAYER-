/** Limit concurrent loot writes without dropping queued items on a slow connection. */
export function createLootWriteQueue(concurrency) {
    let active = 0;
    const pending = [];

    const drain = () => {
        while (active < concurrency && pending.length) {
            const { write, resolve, reject } = pending.shift();
            active++;
            Promise.resolve().then(write).then(resolve, reject).finally(() => {
                active--;
                drain();
            });
        }
    };

    return write => new Promise((resolve, reject) => {
        pending.push({ write, resolve, reject });
        drain();
    });
}

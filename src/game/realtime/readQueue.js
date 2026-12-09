// Only read requests use this queue. Expiration must cancel the fetch and free
// its slot even when the transport never settles its promise.
export function createReadQueue(concurrency, defaultTimeoutMs) {
    let active = 0;
    const pending = [];
    const drain = () => {
        while (active < concurrency && pending.length) pending.shift().start();
    };
    return {
        get active() { return active; },
        get pending() { return pending.length; },
        /** @template T
         * @param {(signal: AbortSignal) => Promise<T>} operation
         * @param {string} label
         * @param {number} [timeoutMs]
         * @param {boolean} [priority]
         * @returns {Promise<T>}
         */
        run(operation, label, timeoutMs = defaultTimeoutMs, priority = false) {
            return new Promise((resolve, reject) => {
                const controller = new AbortController();
                let started = false;
                let done = false;
                const timer = setTimeout(() => {
                    finish(new Error(`[PB Timeout] ${label} exceeded ${timeoutMs}ms`), undefined, true);
                }, timeoutMs);
                const finish = (error, value, abort = false) => {
                    if (done) return;
                    done = true;
                    clearTimeout(timer);
                    if (started) active--;
                    else {
                        const index = pending.indexOf(entry);
                        if (index !== -1) pending.splice(index, 1);
                    }
                    if (abort) controller.abort();
                    if (error) reject(error); else resolve(value);
                    drain();
                };
                const entry = { priority, start() {
                    if (done) return;
                    started = true;
                    active++;
                    Promise.resolve().then(() => operation(controller.signal))
                        .then(value => finish(null, value), error => finish(error));
                } };
                const nextBackground = priority ? pending.findIndex(job => !job.priority) : -1;
                if (nextBackground === -1) pending.push(entry);
                else pending.splice(nextBackground, 0, entry);
                drain();
            });
        },
    };
}

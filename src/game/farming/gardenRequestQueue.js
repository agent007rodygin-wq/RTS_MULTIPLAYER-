// Keep bulk garden clicks from flooding PocketBase's single SQLite writer.
export function createGardenRequestQueue(limit = 2, maxWaitMs = 30000) {
    const pending = [];
    let active = 0;
    const pump = () => {
        while (active < limit && pending.length > 0) {
            const job = pending.shift();
            if (job.expired) continue;
            job.started = true;
            clearTimeout(job.timer);
            active++;
            Promise.resolve().then(job.run).then(job.resolve, job.reject).finally(() => {
                active--;
                pump();
            });
        }
    };
    return {
        enqueue(run) {
            return new Promise((resolve, reject) => {
                const job = { run, resolve, reject, expired: false, timer: null };
                job.timer = setTimeout(() => {
                    if (job.started) return;
                    job.expired = true;
                    const index = pending.indexOf(job);
                    if (index !== -1) pending.splice(index, 1);
                    reject(new Error('GARDEN_QUEUE_WAIT_TIMEOUT'));
                }, maxWaitMs);
                pending.push(job);
                pump();
            });
        },
    };
}

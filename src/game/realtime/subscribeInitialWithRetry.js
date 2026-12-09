/** Retry only failed initial reads. Never replace a received world with emptiness. */
export function subscribeInitialWithRetry(subscribe, callback, onError, { maxRetries = 3, delayMs = 1000 } = {}) {
    let disposed = false;
    let received = false;
    let attempts = 0;
    let generation = 0;
    let stop = () => {};
    let timer;
    const start = () => {
        if (disposed) return;
        const current = ++generation;
        stop = subscribe(snapshot => {
            if (disposed || current !== generation) return;
            received = true;
            callback(snapshot);
        }, error => {
            if (disposed || current !== generation) return;
            // Realtime transport may be blocked while HTTP history is healthy.
            // Its existing reconnect backoff must not restart the initial read.
            if (error?.__snapshotFailureSource === 'realtime-subscribe') return;
            if (received || attempts >= maxRetries) { onError(error); return; }
            // Delay teardown until subscribe has returned its cleanup function.
            generation++;
            timer = setTimeout(() => { stop(); start(); }, delayMs * ++attempts);
        });
    };
    start();
    return () => { disposed = true; generation++; clearTimeout(timer); stop(); };
}

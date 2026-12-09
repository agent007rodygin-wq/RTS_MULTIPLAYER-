// @ts-check

/**
 * Retry a transient transport failure without discarding other pages already
 * collected for the initial snapshot.
 * @template T
 * @param {() => Promise<T>} read
 * @returns {Promise<T>}
 */
export async function readStartupPageWithRetry(read) {
    try {
        return await read();
    } catch (error) {
        const status = Number(error?.status);
        const queueTimeout = error instanceof Error && error.message.startsWith('[PB Timeout]');
        if (!queueTimeout && status !== 0 && status !== 408 && status !== 429 && status !== 502 && status !== 503 && status !== 504) {
            throw error;
        }
        await new Promise(resolve => setTimeout(resolve, 500));
        return read();
    }
}

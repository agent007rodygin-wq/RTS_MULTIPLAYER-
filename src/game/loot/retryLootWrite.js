/** Retry a failed destruction-loot write before the destroyed source disappears. */
/** @param {() => Promise<any>} write @param {{ attempts?: number, delayMs?: number, shouldRetry?: (error: any) => boolean }} [options] */
export async function retryLootWrite(write, { attempts = 3, delayMs = 250, shouldRetry = () => true } = {}) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
        try {
            return await write();
        } catch (error) {
            lastError = error;
            if (attempt + 1 >= attempts || !shouldRetry(error)) throw error;
            await new Promise(resolve => setTimeout(resolve, delayMs * (attempt + 1)));
        }
    }
    throw lastError;
}

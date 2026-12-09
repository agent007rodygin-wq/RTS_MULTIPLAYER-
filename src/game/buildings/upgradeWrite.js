const retryableStatus = error => {
    const status = Number(error?.status || error?.response?.status || 0);
    return status === 0 || status === 408 || status === 429 || status >= 500;
};

/** @typedef {{ write: () => Promise<unknown>, read: () => Promise<Record<string, any> | null>, isApplied: (current: Record<string, any> | null) => boolean, canRetry?: (current: Record<string, any> | null) => boolean, wait?: (ms: number) => Promise<unknown> }} UpgradeWriteOptions */

/** Persist an absolute upgrade patch, verifying ambiguous failures before retrying it. */
/** @param {UpgradeWriteOptions} options */
export async function persistUpgradeWrite({ write, read, isApplied, canRetry = () => true, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
    const retryDelays = [500, 1500];
    let lastError;
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
            await write();
            return { status: 'saved' };
        } catch (error) {
            lastError = error;
            let current;
            let readSucceeded = false;
            try {
                current = await read();
                readSucceeded = true;
                if (isApplied(current)) return { status: 'reconciled', current };
            } catch { /* Without a confirmed base state, replaying this upgrade could overwrite newer progress. */ }
            if (!retryableStatus(error) || !readSucceeded || !canRetry(current) || attempt === retryDelays.length) throw lastError;
            await wait(retryDelays[attempt]);
        }
    }
    throw lastError;
}

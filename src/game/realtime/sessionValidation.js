/**
 * Validate a persisted login before publishing it as authenticated. A local JWT
 * expiry check cannot detect a server-side session revocation.
 * @param {{token: string, isValid: boolean, save: Function, clear: Function}} store
 * @param {(token: string, signal: AbortSignal) => Promise<{token: string, record: any}>} refresh
 * @param {number} [timeoutMs]
 */
export async function validateStoredSession(store, refresh, timeoutMs = 5000) {
    const token = store.token;
    if (!token) return;
    if (!store.isValid) { store.clear(); return; }
    const controller = new AbortController();
    let timer;
    try {
        const response = await Promise.race([
            refresh(token, controller.signal),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    controller.abort();
                    reject(new Error('Session validation timed out'));
                }, timeoutMs);
            }),
        ]);
        if (store.token === token && response?.token && response?.record) {
            store.save(response.token, response.record);
        }
    } catch (error) {
        // Offline, timeout and service errors must not log the player out.
        if (store.token === token && [400, 401, 403].includes(Number(error?.status))) store.clear();
    } finally {
        clearTimeout(timer);
    }
}

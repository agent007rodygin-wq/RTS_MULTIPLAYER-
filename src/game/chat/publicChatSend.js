import { incidentRecorder } from '../diagnostics/incidentRecorder.js';

function withChatDeadline(operation, timeoutMs, confirmed) {
    const controller = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
            reject(Object.assign(new Error('Chat request timed out'), { status: 408 }));
            controller.abort();
        }, timeoutMs);
    });
    const request = Promise.resolve().then(() => operation(controller.signal));
    const candidates = [request, deadline];
    if (confirmed) candidates.push(confirmed.then(() => {
        controller.abort();
        return true;
    }));
    return Promise.race(candidates).finally(() => clearTimeout(timer));
}

export function mayHaveStoredChatMessage(error) {
    const status = Number(error?.status || error?.response?.status || 0);
    const duplicateId = status === 400 &&
        (error?.response?.data?.id?.code || error?.data?.data?.id?.code) === 'validation_not_unique';
    return status === 0 || status === 408 || status >= 500 || duplicateId;
}

/**
 * Resolve a lost write response against the stored message before restoring a draft.
 * @param {(signal: AbortSignal) => Promise<void>} persist
 * @param {(signal: AbortSignal) => Promise<boolean>} verify
 * @param {{ writeMs?: number, verifyMs?: number, verifyRetryMs?: number, retryWrite?: boolean, confirmed?: Promise<void> }} options
 */
export async function confirmChatWrite(persist, verify, { writeMs = 10000, verifyMs = 4000, verifyRetryMs = 0, retryWrite = false, confirmed } = {}) {
    const started = Date.now();
    try {
        await withChatDeadline(persist, writeMs, confirmed);
        const elapsed = Date.now() - started;
        if (elapsed >= 2000) incidentRecorder.record('chat', 'delivery', 'slow', elapsed);
    } catch (error) {
        const status = Number(error?.status || error?.response?.status || 0);
        if (mayHaveStoredChatMessage(error)) {
            try {
                if (await withChatDeadline(async signal => {
                    if (await verify(signal)) return true;
                    if (verifyRetryMs <= 0 || signal.aborted) return false;
                    await new Promise(resolve => setTimeout(resolve, verifyRetryMs));
                    return !signal.aborted && await verify(signal);
                }, verifyMs, confirmed)) {
                    incidentRecorder.record('chat', 'recovery', 'recovered', Date.now() - started, status);
                    return;
                }
            } catch {
                // Preserve the original write error when confirmation also fails.
            }
        }
        if (retryWrite && (status === 0 || status === 408 || status >= 500)) {
            // The caller must keep the same create-only record ID across both attempts.
            try {
                return await confirmChatWrite(persist, verify, { writeMs, verifyMs, verifyRetryMs, confirmed });
            } catch (retryError) {
                if (mayHaveStoredChatMessage(retryError)) throw retryError;
                // The original request can still commit after a rejection of the retry.
                throw error;
            }
        }
        incidentRecorder.record('chat', 'delivery', status === 408 ? 'timeout' : 'failed', Date.now() - started, status);
        throw error;
    }
}

/** Persist a provisional public message; an unconfirmed write is never success. */
export async function persistPublicChatMessage(actions, text) {
    try {
        await actions.persist();
        return !actions.isCurrent || actions.isCurrent();
    } catch (error) {
        if (actions.isCurrent && !actions.isCurrent()) return false;
        actions.remove();
        const restored = !actions.getDraft();
        if (restored) actions.setDraft(text);
        actions.notify(error, restored);
        return false;
    }
}

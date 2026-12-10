const ONLINE_WINDOW_MS = 120000;

/** HTTP Date and PocketBase updated are server-clock values, unlike lastSeen. */
export function createPresenceClock(monotonicNow = () => performance.now(), wallNow = () => Date.now()) {
    let serverAtReceipt;
    let receiptTick = 0;
    return {
        observeHttpDate(value) {
            const timestamp = typeof value === 'string' ? Date.parse(value) : NaN;
            if (!Number.isFinite(timestamp) || timestamp <= 0) return;
            serverAtReceipt = timestamp;
            receiptTick = monotonicNow();
        },
        now() {
            return serverAtReceipt === undefined
                ? wallNow()
                : serverAtReceipt + Math.max(0, monotonicNow() - receiptTick);
        },
    };
}

export const presenceClock = createPresenceClock();

export function presenceLastSeenAt(data) {
    const updated = typeof data?.updated === 'string' ? Date.parse(data.updated) : NaN;
    if (Number.isFinite(updated) && updated > 0) return updated;
    const legacy = Number(data?.lastSeen);
    return Number.isFinite(legacy) && legacy > 0 ? legacy : 0;
}

export function isPresenceOnline(data, serverNow = presenceClock.now()) {
    const seen = presenceLastSeenAt(data);
    // A few seconds' tolerance accommodates HTTP Date's one-second resolution
    // and realtime arriving just before the corresponding clock sample.
    const age = serverNow - seen;
    return seen > 0 && age >= -60000 && age < ONLINE_WINDOW_MS;
}

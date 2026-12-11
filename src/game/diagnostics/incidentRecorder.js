// Closed vocabulary: never accept user content, URLs, tokens or raw errors.
const stages = {
    startup: ['boot', 'auth', 'profile', 'own_buildings', 'zone', 'ready', 'waiting', 'retry', 'error'],
    chat: ['delivery', 'recovery', 'read_receipt'],
    tree: ['hit'],
    garden: ['collect_paint', 'start_paint', 'action'],
    upgrade: ['write'],
    production: ['start_write'],
    explosion: ['start'],
    theft: ['energy', 'reward', 'target'],
    map: ['long_frame', 'pan_window', 'building_merge'],
    client: ['script', 'asset', 'unhandled'],
};
const outcomes = ['start', 'ok', 'failed', 'slow', 'timeout', 'recovered'];
const storageKey = 'basingse.incident.v1';
const limit = 96;
const retentionMs = 24 * 60 * 60 * 1000;

export function createIncidentRecorder({ storage, now = Date.now } = {}) {
    let owner = null;
    let pending = [];
    let inFlight = false;
    const session = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
    const persist = () => {
        try { storage?.setItem(storageKey, JSON.stringify({ owner, pending })); } catch {}
    };
    let recovered;
    try { recovered = JSON.parse(storage?.getItem(storageKey) || 'null'); } catch {}
    const lastSlowMapEvent = new Map();
    const lastClientError = new Map();
    return {
        bind(nextOwner) {
            if (owner === nextOwner) return;
            pending = owner === null && nextOwner && recovered?.owner === nextOwner
                ? [...(Array.isArray(recovered.pending) ? recovered.pending : []), ...pending].slice(-limit)
                : owner === null && nextOwner ? pending : [];
            if (nextOwner) recovered = null;
            owner = nextOwner;
            persist();
        },
        record(area, stage, outcome, duration, status, mapSample) {
            if (!stages[area]?.includes(stage) || !outcomes.includes(outcome)) return;
            const at = now();
            if ((area === 'map' && stage !== 'pan_window') || (area === 'garden' && outcome !== 'failed' && outcome !== 'timeout')) {
                if (at - (lastSlowMapEvent.get(stage) ?? -Infinity) < 60000) return;
                lastSlowMapEvent.set(stage, at);
            }
            if (area === 'client') {
                if (at - (lastClientError.get(stage) ?? -Infinity) < 5000) return;
                lastClientError.set(stage, at);
            }
            const row = { session, at, area, stage, outcome };
            if (area === 'map' && stage === 'pan_window') row.pan = mapSample;
            if (area === 'map' && stage === 'long_frame' && mapSample) row.frame = mapSample;
            if (area === 'garden' && stage === 'action' && /^[0-9a-f-]{36}$/.test(mapSample?.traceId || '')) {
                row.traceId = mapSample.traceId;
                row.queueMs = Math.max(0, Math.min(300000, Math.round(mapSample.queueMs || 0)));
            }
            if (Number.isFinite(duration)) row.ms = Math.max(0, Math.min(300000, Math.round(duration)));
            if (Number.isInteger(status) && status >= 100 && status <= 599) row.status = status;
            pending.push(row);
            if (pending.length > limit) pending.shift();
            // Persist critical network/startup events even if the browser reloads.
            if (area !== 'map' && area !== 'garden' && owner ||
                area === 'garden' && (outcome === 'failed' || outcome === 'timeout') && owner) persist();
        },
        async flush(send) {
            if (!owner || !pending.length) return;
            persist();
            if (inFlight) return;
            const account = owner;
            pending = pending.filter(row => now() - row.at < retentionMs);
            const batch = pending.slice(0, 24);
            if (!batch.length) { persist(); return; }
            inFlight = true;
            try {
                await send(batch);
                if (owner === account) {
                    const acknowledged = new Set(batch);
                    pending = pending.filter(row => !acknowledged.has(row));
                    persist();
                }
            } catch { /* retry on the next tick without affecting gameplay */ }
            finally { inFlight = false; }
        },
    };
}

let storage;
try { storage = globalThis.localStorage; } catch {}
export const incidentRecorder = createIncidentRecorder({ storage });

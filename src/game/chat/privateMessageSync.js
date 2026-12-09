// Server records are authoritative; only in-flight outgoing records survive a
// snapshot that predates their creation. Never merge all old records back in.
const keyOf = message => String(message.gameId || message.id);
function sameValue(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key =>
        Object.prototype.hasOwnProperty.call(b, key) && sameValue(a[key], b[key]));
}
export function mergePrivateMessageSnapshot(previous, incoming, pending, { partial = false, hidden = [] } = {}) {
    const old = new Map(previous.map(message => [keyOf(message), message]));
    const merged = partial ? new Map(old) : new Map();
    for (const id of hidden) {
        merged.delete(id);
        pending.delete(id);
    }
    for (const message of incoming) {
        const key = keyOf(message);
        const cached = old.get(key);
        // read=true comes from a server snapshot or a confirmed read PATCH.
        // An older in-flight poll must not relight a minimized unread badge.
        const confirmed = cached?.read === true && message.read !== true ? {...message,read:true} : message;
        merged.set(key, cached && sameValue(cached, confirmed) ? cached : confirmed);
        pending.delete(key);
    }
    for (const [key, message] of pending) {
        if (!merged.has(key)) merged.set(key, message);
    }
    const result = Array.from(merged.values()).sort((a, b) => {
        const time = (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0);
        if (time) return time;
        const ak = keyOf(a), bk = keyOf(b);
        return ak < bk ? -1 : ak > bk ? 1 : 0;
    });
    return result.length === previous.length && result.every((message, i) => message === previous[i])
        ? previous : result;
}

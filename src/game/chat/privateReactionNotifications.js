// Client-only metadata: persist separately for each account/conversation, never in
// player saves. Unknown IDs are baselined silently so pagination cannot turn old
// history into notifications. Keep this state across reconnects and UI remounts.
export const PRIVATE_MESSAGE_PIN = 'message_pin';
const DEFAULT_LIMIT = 2000;
const keyOf = message => String(message.id ?? message.gameId ?? '');
const empty = () => ({version: 1, entries: [], pendingIds: []});

export function createPrivateReactionNotifications(saved) {
    if (saved?.version !== 1 || !Array.isArray(saved.entries) || !Array.isArray(saved.pendingIds)) return empty();
    const entries = new Map();
    for (const entry of saved.entries.slice(-DEFAULT_LIMIT)) {
        if (entry && typeof entry.id === 'string' && Array.isArray(entry.pairs)) {
            entries.set(entry.id, {id: entry.id, pairs: [...new Set(entry.pairs.filter(pair => typeof pair === 'string'))]});
        }
    }
    const pendingIds = [...new Set(saved.pendingIds)].filter(id => entries.get(id)?.pairs.length);
    return {version: 1, entries: [...entries.values()], pendingIds};
}

function reactionPairs(message, userId) {
    if (String(message.senderId) !== String(userId) || !userId) return [];
    const pairs = new Set();
    for (const [reaction, users] of Object.entries(message.reactions || {})) {
        if (reaction === PRIVATE_MESSAGE_PIN || !Array.isArray(users)) continue;
        for (const user of users) {
            if (typeof user !== 'string' || !user || user === String(userId)) continue;
            pairs.add(JSON.stringify([reaction, user]));
        }
    }
    return [...pairs].sort();
}

// Default is a history WINDOW: absent IDs retain their baseline and unread state.
// fullSnapshot must only be true for an authoritative COMPLETE conversation (an
// empty loading/poll-error result is not complete). It removes absent IDs.
// Overflow evicts oldest nonpending IDs first, then oldest pending IDs; an evicted
// ID is silent on its next observation. Thus metadata and unread count are bounded.
export function reconcilePrivateReactionNotifications(state, messages, userId, options = {}) {
    const current = createPrivateReactionNotifications(state);
    const entries = new Map(current.entries.map(entry => [entry.id, entry]));
    const pending = new Set(current.pendingIds);
    const present = new Set();
    for (const message of messages || []) {
        const id = keyOf(message);
        if (!id) continue;
        present.add(id);
        const pairs = reactionPairs(message, userId);
        const previous = entries.get(id);
        if (!pairs.length) pending.delete(id);
        else if (previous && pairs.some(pair => !previous.pairs.includes(pair))) pending.add(id);
        if (!previous || !sameArray(previous.pairs, pairs)) {
            entries.delete(id);
            entries.set(id, {id, pairs});
        }
    }
    if (options.fullSnapshot) {
        for (const id of entries.keys()) {
            if (!present.has(id)) { entries.delete(id); pending.delete(id); }
        }
    }
    const limit = Number.isFinite(options.limit) ? Math.max(1, Math.min(DEFAULT_LIMIT, Math.floor(options.limit))) : DEFAULT_LIMIT;
    for (const id of entries.keys()) {
        if (entries.size <= limit) break;
        if (!pending.has(id)) entries.delete(id);
    }
    for (const id of entries.keys()) {
        if (entries.size <= limit) break;
        entries.delete(id);
        pending.delete(id);
    }
    return retainUnchanged(state, {version: 1, entries: [...entries.values()], pendingIds: [...pending]});
}

// Call only once the requested target is revealed (including after pagination).
// Acknowledges precisely this message, retaining the reaction baseline so an
// identical poll cannot wake it again. Additional new pairs can wake it later.
export function markPrivateReactionViewed(state, messageId) {
    const current = createPrivateReactionNotifications(state);
    return retainUnchanged(state, {...current, pendingIds: current.pendingIds.filter(id => id !== String(messageId))});
}

const sameArray = (a, b) => Array.isArray(a) && a.length === b.length && a.every((value, i) => value === b[i]);
// Return the caller's object on a semantic no-op to avoid poll-driven storage
// writes and UI updates. Invalid restored data is still normalized by create().
function retainUnchanged(previous, next) {
    return previous?.version === 1 && Array.isArray(previous.entries) &&
        sameArray(previous.pendingIds, next.pendingIds) && previous.entries.length === next.entries.length &&
        previous.entries.every((entry, i) => entry?.id === next.entries[i].id && sameArray(entry.pairs, next.entries[i].pairs))
        ? previous : next;
}

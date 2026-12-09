import { getChatDisplayTab } from './systemMessageRouting.js';

const TABS = ['general', 'banya', 'loot', 'clan', 'police'];
const SEEN_LIMIT = 2000;
const tabMap = factory => Object.fromEntries(TABS.map(tab => [tab, factory()]));

/** Client-only unread state. Callers must filter clan/private visibility first. */
export function createPublicChatUnreadState(userId = '') {
    return {
        ownerKey: String(userId || ''),
        initialized: false,
        seenIds: [],
        unreadIds: tabMap(() => []),
        counts: tabMap(() => 0),
        total: 0,
    };
}

/** Reconcile a history snapshot; `ready` means its initial server load finished. */
export function reconcilePublicChatUnread(state, { messages = [], userId, activeTab, open, ready }) {
    const ownerKey = String(userId || '');
    const previous = state.ownerKey === ownerKey ? state : createPublicChatUnreadState(ownerKey);
    if (!ready || !ownerKey) return previous;

    const seen = new Set(previous.seenIds);
    const unreadIds = tabMap(() => []);
    for (const tab of TABS) unreadIds[tab] = [...previous.unreadIds[tab]];
    // Unread messages can outlive the rolling server history and seen-ID window.
    const knownUnread = new Set(Object.values(previous.unreadIds).flat());
    let changed = !previous.initialized;
    for (const message of messages) {
        const id = String(message?.id || '');
        if (!id || seen.has(id) || knownUnread.has(id)) continue;
        seen.add(id);
        changed = true;
        if (!previous.initialized || String(message.senderId || '') === ownerKey) continue;
        const displayTab = getChatDisplayTab(message);
        if (displayTab === 'all' && open && TABS.includes(activeTab)) continue;
        for (const tab of TABS) {
            if ((displayTab === 'all' || displayTab === tab) && !(open && activeTab === tab)) {
                unreadIds[tab].push(id);
            }
        }
    }
    if (open && TABS.includes(activeTab) && unreadIds[activeTab].length) {
        const viewed = new Set(unreadIds[activeTab]);
        for (const tab of TABS) unreadIds[tab] = unreadIds[tab].filter(id => !viewed.has(id));
        changed = true;
    }
    if (!changed) return previous;
    const counts = tabMap(() => 0);
    for (const tab of TABS) counts[tab] = unreadIds[tab].length;
    return {
        ownerKey,
        initialized: true,
        seenIds: [...seen].slice(-SEEN_LIMIT),
        unreadIds,
        counts,
        total: new Set(Object.values(unreadIds).flat()).size,
    };
}

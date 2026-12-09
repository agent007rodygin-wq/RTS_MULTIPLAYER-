// Acknowledgements may change timestamp; the persisted gameId remains stable.
export function isSameChatMessage(a, b) {
    if (String(a.id) === String(b.id)) return true;
    if (a.senderId && b.senderId && a.senderId !== b.senderId) return false;
    if (a.sender !== b.sender || a.text !== b.text || a.tab !== b.tab) return false;
    const legacyId = msg => typeof msg.id === 'number'
        ? `${msg.id}-${msg.sender}${msg.teleportCoordinates ? '-loc' : msg.type === 'shout' ? '-shout' : ''}`
        : String(msg.id);
    return legacyId(a) === legacyId(b);
}

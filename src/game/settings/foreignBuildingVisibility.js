const NON_PLAYER_OWNER_IDS = new Set(['', '0', '-1', 'monster']);

export function isForeignPlayerOwnedBuilding(ownerId, currentUserId, guestOwnerId) {
    const owner = String(ownerId || '');
    const currentUser = String(currentUserId || '');
    if (!owner || !currentUser || owner === currentUser || NON_PLAYER_OWNER_IDS.has(owner)) return false;
    if (guestOwnerId && owner === String(guestOwnerId)) return false;
    return true;
}

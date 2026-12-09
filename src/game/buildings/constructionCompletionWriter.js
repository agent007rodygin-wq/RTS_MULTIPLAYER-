// A player may render another owner's finished construction locally, but only
// the owner should send its completion write. The server also accepts a valid
// old client's overdue completion request so legacy tabs can converge.
export function shouldPersistConstructionCompletion(ownerId, currentUserId, authReady) {
    return Boolean(authReady && currentUserId && ownerId === currentUserId);
}

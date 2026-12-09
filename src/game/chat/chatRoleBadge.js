export function resolveChatRoleBadge(senderId, sheriffId, deputies) {
    if (!senderId) return 'level';
    if (senderId === sheriffId) return 'sheriff';
    if (deputies.includes(senderId)) return 'deputy';
    return 'level';
}

export function conversationKey(c) {
    const anonymous=Boolean(c.anonymous || c.mode==='private' || c.targetId==='anonymous' || c.chatId?.endsWith('_anon'));
    return JSON.stringify([c.targetId, anonymous ? c.chatId || '' : '', anonymous?'private':'mail', anonymous]);
}
export function openChatWindow(windows, conversation) {
    const key = conversationKey(conversation);
    let found = false;
    const next = windows.map(window => {
        const collapsed = window.key !== key;
        if (!collapsed) found = true;
        return window.collapsed === collapsed ? window : {...window, collapsed};
    });
    if (!found) next.push({...conversation, key, collapsed:false, slot:windows.reduce((max,w)=>Math.max(max,w.slot+1),0)});
    return next;
}
export function setChatWindowCollapsed(windows, key, collapsed) {
    return windows.map(window => {
        const next = window.key === key ? collapsed : (collapsed ? window.collapsed : true);
        return window.collapsed === next ? window : {...window, collapsed:next};
    });
}
export function closeChatWindow(windows, key) { return windows.filter(window=>window.key!==key); }
export function isMessageInConversation(message, conversation, userId) {
    const recipient = message.receiverId || message.recipientId;
    const anonymous = conversation.mode === 'private' || conversation.anonymous || conversation.targetId === 'anonymous';
    const anonymousMessage = message.messageType === 'private' || Boolean(message.chatId?.endsWith('_anon'));
    if (anonymous !== anonymousMessage) return false;
    if (anonymous && conversation.targetId === 'anonymous') return Boolean(conversation.chatId && message.chatId === conversation.chatId);
    if (!anonymous && message.messageType && message.messageType !== 'mail') return false;
    return (message.senderId === userId && recipient === conversation.targetId) ||
        (message.senderId === conversation.targetId && (!recipient || recipient === userId));
}
export function countUnread(messages, conversation, userId) {
    return messages.filter(m=>isMessageInConversation(m,conversation,userId) && m.senderId!==userId &&
        (m.receiverId||m.recipientId)===userId && !m.read && !m.hiddenFor?.includes(userId)).length;
}
export function getMinimizedSlot(slot, width, height) {
    const rows = Math.max(1, Math.floor((height - 100) / 62));
    return { x: Math.max(8, (width - 280) / 2), y: Math.max(8, height - 88 - (slot % rows) * 62) };
}

export function isChatOpenRequestForUser(userId, requestOwner) { return Boolean(userId && userId===requestOwner); }

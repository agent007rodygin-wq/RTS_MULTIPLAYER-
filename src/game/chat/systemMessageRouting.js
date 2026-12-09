export function getChatDisplayTab(message) {
    return message.type==='system'||message.senderId==='system' ? 'loot' : message.tab||'general';
}
export function isChatMessageVisible(message, activeTab, playerClanId) {
    // Rechanneling an automatic clan notice must never disclose it to outsiders.
    if(message.tab==='clan'&&String(message.clanId||'')!==String(playerClanId||''))return false;
    const tab=getChatDisplayTab(message);
    return tab==='all'||tab===activeTab;
}

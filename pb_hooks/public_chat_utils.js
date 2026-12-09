// Public chat actions use existing data JSON; no schema migration.
function parseData(record) {
    var raw = record.get('data');
    if (!raw) return {};
    if (Array.isArray(raw)) raw = decodeURIComponent(raw.map(function(byte) { return '%' + ('0' + Number(byte).toString(16)).slice(-2); }).join(''));
    var data = typeof raw === 'string' ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}
function senderId(record, data) { return String(record.get('senderId') || data.senderId || ''); }
function protectCreate(record, uid) {
    var data = parseData(record);
    var sender = senderId(record, data);
    var type = String(record.get('type') || data.type || '');
    // Preserve existing client-created system notices, which no player owns.
    sender = sender === 'system' && type === 'system' ? 'system' : uid;
    record.set('senderId', sender);
    data.senderId = sender;
    data.hiddenFor = [];
    record.set('data', data);
}
function protectUpdate(record, current) {
    var previous = parseData(current);
    var next = parseData(record);
    var sender = senderId(current, previous);
    record.set('senderId', sender);
    next.senderId = sender;
    var type = String(current.get('type') || previous.type || '');
    record.set('type', type);
    next.type = type;
    if (sender === 'system' && type === 'system') {
        // Expiry cleanup relies on original server receipt time, never a client backdate.
        var timestamp = Number(current.get('timestamp') || previous.timestamp || 0);
        record.set('timestamp', timestamp);
        next.timestamp = timestamp;
    }
    next.hiddenFor = Array.isArray(previous.hiddenFor) ? previous.hiddenFor : [];
    record.set('data', next);
}
function canDeleteMessage(record, uid, now) {
    if (!uid) return false;
    var data = parseData(record);
    var sender = senderId(record, data);
    if (uid === sender) return true;
    var type = String(record.get('type') || data.type || '');
    var timestamp = Number(record.get('timestamp') || data.timestamp || 0);
    // Preserve existing one-hour system notice cleanup, never other players' loot.
    return sender === 'system' && type === 'system' && isFinite(timestamp) && timestamp > 0 && now - timestamp >= 60 * 60 * 1000;
}
function mutateMessage(app, uid, messageId, scope) {
    if (!uid) throw new Error('UNAUTHORIZED');
    if (!messageId || messageId.length > 200 || (scope !== 'self' && scope !== 'both')) throw new Error('BAD_REQUEST');
    app.runInTransaction(function(tx) {
        var record = null;
        try { record = tx.findFirstRecordByFilter('chat_messages', 'gameId = {:id}', {id: messageId}); } catch (_) {}
        if (!record) { try { record = tx.findRecordById('chat_messages', messageId); } catch (_) {} }
        if (!record) throw new Error('NOT_FOUND');
        var data = parseData(record);
        if (scope === 'both') {
            if (uid !== senderId(record, data)) throw new Error('FORBIDDEN');
            tx.delete(record);
        } else {
            var hidden = Array.isArray(data.hiddenFor) ? data.hiddenFor.slice() : [];
            if (hidden.indexOf(uid) >= 0) return;
            hidden.push(uid);
            data.hiddenFor = hidden;
            record.set('data', data);
            tx.save(record);
        }
    });
}
module.exports = {parseData: parseData, senderId: senderId, canDeleteMessage: canDeleteMessage, protectCreate: protectCreate, protectUpdate: protectUpdate, mutateMessage: mutateMessage};

// Authoritative private-message actions. No schema migration: metadata stays in data JSON.
function parseData(record) {
    var raw = record.get('data');
    if (!raw) return {};
    if (Array.isArray(raw)) {
        raw = decodeURIComponent(raw.map(function(byte) { return '%' + ('0' + Number(byte).toString(16)).slice(-2); }).join(''));
    }
    return typeof raw === 'string' ? JSON.parse(raw) : JSON.parse(JSON.stringify(raw));
}
function mutateMessage(app, uid, messageId, scope) {
    if (!uid) throw new Error('UNAUTHORIZED');
    if (!messageId || messageId.length > 200 || (scope !== 'self' && scope !== 'both')) throw new Error('BAD_REQUEST');
    app.runInTransaction(function(tx) {
        var record = null;
        try { record = tx.findFirstRecordByFilter('private_messages', 'gameId = {:id}', {id: messageId}); } catch (_) {}
        if (!record) { try { record = tx.findRecordById('private_messages', messageId); } catch (_) {} }
        if (!record) throw new Error('NOT_FOUND');
        var data = parseData(record);
        // Prefer real columns: data JSON may contain legacy aliases.
        var sender = String(record.get('senderId') || data.senderId || '');
        var receiver = String(record.get('recipientId') || data.receiverId || data.recipientId || '');
        if (uid !== sender && uid !== receiver) throw new Error('FORBIDDEN');
        if (scope === 'both') {
            if (uid !== sender) throw new Error('FORBIDDEN');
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
function editMessage(app, uid, messageId, text) {
    if (!uid || !messageId || messageId.length > 200 || typeof text !== 'string') throw new Error('BAD_REQUEST');
    text = text.trim();
    if (!text || text.length > 4000) throw new Error('BAD_REQUEST');
    app.runInTransaction(function(tx) {
        var record;
        try { record = tx.findFirstRecordByFilter('private_messages', 'gameId = {:id}', {id: messageId}); } catch (_) {}
        if (!record) { try { record = tx.findRecordById('private_messages', messageId); } catch (_) {} }
        if (!record) throw new Error('NOT_FOUND');
        var data = parseData(record);
        if (uid !== String(record.get('senderId') || data.senderId || '')) throw new Error('FORBIDDEN');
        if (Array.isArray(data.hiddenFor) && data.hiddenFor.indexOf(uid) >= 0) throw new Error('NOT_FOUND');
        record.set('text', text);
        data.text = text;
        record.set('data', data);
        tx.save(record);
    });
}
module.exports = {parseData: parseData, mutateMessage: mutateMessage, editMessage: editMessage};

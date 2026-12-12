/// <reference path="../pb_data/types.d.ts" />

// Keep a player's presence online whenever they send a chat or private message.
function touchPresenceFromRecord(rec) {
    try {
        if (!rec) return;
        var uid = String(rec.getString('senderId') || rec.getString('userId') || rec.getString('uid') || '');
        var name = String(rec.getString('senderName') || rec.getString('userName') || '');
        if (!uid) {
            try {
                var rawData = toString(rec.get('data'));
                if (rawData) {
                    var parsed = JSON.parse(rawData);
                    if (parsed && typeof parsed === 'object') {
                        uid = String(parsed.senderId || parsed.userId || parsed.uid || '');
                        if (!name) name = String(parsed.senderName || parsed.userName || '');
                    }
                }
            } catch (_jsonErr) {}
        }
        if (!uid) return;
        var now = Date.now();
        var existing = null;
        try {
            existing = $app.findRecordById('presence', uid);
        } catch (_notFound) {}
        if (!existing) return;
        var prevSeen = Number(existing.get('lastSeen')) || 0;
        if (now - prevSeen < 30000) return;
        existing.set('lastSeen', now);
        if (name && !existing.getString('name')) existing.set('name', name);
        $app.save(existing);
    } catch (_err) {}
}

onRecordAfterCreateSuccess(function (e) {
    touchPresenceFromRecord(e.record);
    e.next();
}, 'chat_messages');

onRecordAfterCreateSuccess(function (e) {
    touchPresenceFromRecord(e.record);
    e.next();
}, 'private_messages');

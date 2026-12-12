/// <reference path="../pb_data/types.d.ts" />

// Keep a player's presence online whenever they send a chat or private message,
// even if their client presence timer stalled or was throttled.
function touchPresenceOnActivity(e) {
    try {
        var rec = e.record;
        if (!rec) return;
        var uid = String(rec.getString('senderId') || rec.getString('userId') || rec.getString('uid') || '');
        if (!uid) {
            try {
                var rawData = toString(rec.get('data'));
                if (rawData) {
                    var parsed = JSON.parse(rawData);
                    if (parsed && typeof parsed === 'object') {
                        uid = String(parsed.senderId || parsed.userId || parsed.uid || '');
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
        $app.save(existing);
    } catch (_err) {}
}

onRecordAfterCreateSuccess(function (e) {
    touchPresenceOnActivity(e);
    e.next();
}, 'chat_messages');

onRecordAfterCreateSuccess(function (e) {
    touchPresenceOnActivity(e);
    e.next();
}, 'private_messages');

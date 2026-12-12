/// <reference path="../pb_data/types.d.ts" />

// Keep a player's presence online whenever they send a chat or private message,
// even if their client presence timer stalled or was throttled.
function touchPresenceFromRequest(e) {
    try {
        var uid = e.auth ? String(e.auth.id || '') : '';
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

onRecordCreateRequest(function (e) {
    touchPresenceFromRequest(e);
    return e.next();
}, 'chat_messages');

onRecordCreateRequest(function (e) {
    touchPresenceFromRequest(e);
    return e.next();
}, 'private_messages');

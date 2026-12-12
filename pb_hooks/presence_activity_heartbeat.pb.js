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
        try {
            var pRaw = toString(existing.get('data'));
            var pData = pRaw ? JSON.parse(pRaw) : {};
            if (pData && typeof pData === 'object') {
                pData.lastSeen = now;
                if (name && !pData.name) pData.name = name;
                existing.set('data', JSON.stringify(pData));
            }
        } catch (_pErr) {}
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

// Also keep any active player online on any authenticated API request (30s throttle).
routerUse(function (e) {
    try {
        return e.next();
    } finally {
        try {
            var uid = e.auth ? String(e.auth.id || '') : '';
            if (uid) {
                var now = Date.now();
                var store = $app.store();
                var cacheKey = 'p_hb_' + uid;
                var lastTouched = Number(store.get(cacheKey)) || 0;
                if ((now - lastTouched) >= 30000) {
                    store.set(cacheKey, now);
                    var existing = null;
                    try {
                        existing = $app.findRecordById('presence', uid);
                    } catch (_nf) {}
                    if (existing) {
                        var prevSeen = Number(existing.get('lastSeen')) || 0;
                        if ((now - prevSeen) >= 30000) {
                            existing.set('lastSeen', now);
                            try {
                                var pRaw = toString(existing.get('data'));
                                var pData = pRaw ? JSON.parse(pRaw) : {};
                                if (pData && typeof pData === 'object') {
                                    pData.lastSeen = now;
                                    existing.set('data', JSON.stringify(pData));
                                }
                            } catch (_pErr) {}
                            $app.save(existing);
                        }
                    }
                }
            }
        } catch (_err) {}
    }
});

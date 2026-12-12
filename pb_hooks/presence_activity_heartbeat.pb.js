/// <reference path="../pb_data/types.d.ts" />

// Keep any active player's presence online on authenticated API activity (throttled 30s per uid in memory).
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
                    try {
                        var existing = $app.findRecordById('presence', uid);
                        if (existing) {
                            var prevSeen = Number(existing.get('lastSeen')) || 0;
                            if ((now - prevSeen) >= 30000) {
                                existing.set('lastSeen', now);
                                $app.save(existing);
                            }
                        }
                    } catch (_notFound) {}
                }
            }
        } catch (_err) {}
    }
});

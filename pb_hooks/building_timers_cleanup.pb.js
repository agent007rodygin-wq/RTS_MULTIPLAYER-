/// <reference path="../pb_data/types.d.ts" />

// Server-authoritative fallback cleanup for dead (hp <= 0) or overdue destroying buildings
// when the owner/initiator went offline before finalizing deletion.
cronAdd('building-timers-cleanup', '*/5 * * * *', function () {
    const now = Date.now();
    // 15s grace period so online clients finish animations/loot drops first
    const overdueCutoff = now - 15000;
    let deletedCount = 0;

    try {
        // Query 1: overdue destroying buildings — uses idx_buildings_isDestroying (fast, no full table scan)
        const candidates = $app.findRecordsByFilter(
            'buildings',
            'data.isDestroying = true && data.destructionEndTime > 0 && data.destructionEndTime < {:cutoff}',
            '',
            100,
            0,
            { cutoff: overdueCutoff }
        );

        for (let i = 0; i < candidates.length; i++) {
            const rec = candidates[i];
            let rawData = rec.get('data');
            let d = null;
            if (typeof rawData === 'string') {
                try { d = JSON.parse(rawData); } catch (_) { d = null; }
            } else if (rawData && typeof rawData === 'object') {
                d = rawData;
            }
            if (!d) continue;

            const isOverdueDestroying =
                d.isDestroying === true &&
                typeof d.destructionEndTime === 'number' &&
                d.destructionEndTime > 0 &&
                d.destructionEndTime < overdueCutoff;

            const isDeadNotDestroying =
                typeof d.hp === 'number' &&
                d.hp <= 0 &&
                !d.isDestroying;

            if (!isOverdueDestroying && !isDeadNotDestroying) continue;

            try {
                $app.delete(rec);
                deletedCount++;
            } catch (delErr) {
                console.log('[BuildingTimersCleanup] delete skip', rec.id, String(delErr));
            }
        }

        if (deletedCount > 0) {
            console.log('[BuildingTimersCleanup] cleaned stale buildings:', deletedCount);
        }
    } catch (err) {
        console.log('[BuildingTimersCleanup] error:', String(err));
    }
});

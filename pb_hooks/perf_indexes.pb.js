/// <reference path="../pb_data/types.d.ts" />

// Ensure SQLite indexes exist on hot lookup columns so queries never full-scan.
onBootstrap(function (e) {
    e.next();
    try {
        var db = $app.db();
        db.newQuery('CREATE INDEX IF NOT EXISTS idx_pm_senderId ON private_messages (senderId)').execute();
        db.newQuery('CREATE INDEX IF NOT EXISTS idx_pm_recipientId ON private_messages (recipientId)').execute();
        console.log('[PerfIndexes] ensured idx_pm_senderId and idx_pm_recipientId');
    } catch (err) {
        console.log('[PerfIndexes] index creation skipped:', String(err));
    }
});

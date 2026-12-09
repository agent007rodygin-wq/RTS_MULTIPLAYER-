// Keep the authoritative read and save in the same transaction: a request
// parsed before a simultaneous claim must not remove its receipt afterwards.
onRecordUpdateRequest(function(e) {
    var originalApp = e.app;
    try {
        originalApp.runInTransaction(function(tx) {
            e.app = tx;
            var current = tx.findRecordById('users', e.record.id);
            require(__hooks + '/achievement_receipts_utils.js').protectReceipts(current, e.record, false);
            e.next();
        });
    } finally { e.app = originalApp; }
}, 'users');
// Internal server saves may add receipts, but no stale save may remove them.
onRecordUpdate(function(e) {
    var originalApp = e.app;
    try {
        originalApp.runInTransaction(function(tx) {
            e.app = tx;
            var current = tx.findRecordById('users', e.record.id);
            require(__hooks + '/achievement_receipts_utils.js').protectReceipts(current, e.record, true);
            e.next();
        });
    } finally { e.app = originalApp; }
}, 'users');

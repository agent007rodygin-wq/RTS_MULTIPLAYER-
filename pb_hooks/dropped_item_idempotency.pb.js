// Deterministic loot IDs start with "l". A retry from an older client can
// reach the create route after another tab or a previous response already
// stored that item. Return the authoritative existing row instead of making
// SQLite reject the same insert on every retry.
var existingDeterministicLoot = new Map();

onRecordCreateRequest(function (e) {
    var id = String(e.record.id || '');
    if (!e.auth || e.auth.collection().name !== 'users' || !/^l[a-z0-9]{14}$/i.test(id)) return e.next();

    var existing = existingDeterministicLoot.get(id);
    if (!existing) {
        try {
            existing = e.app.findRecordById('dropped_items', id).publicExport();
        } catch (_) {
            return e.next();
        }
        existingDeterministicLoot.set(id, existing);
        if (existingDeterministicLoot.size > 1024) {
            existingDeterministicLoot.delete(existingDeterministicLoot.keys().next().value);
        }
    }

    return e.json(200, existing);
}, 'dropped_items');

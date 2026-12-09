onRecordUpdateRequest(function(e) {
    var app = e.app;
    var admin = e.hasSuperuserAuth();
    var rejectedInfo = null;
    try {
        return app.runInTransaction(function(tx) {
            e.app = tx;
            var current = tx.findRecordById('users', e.record.id);
            var body = e.requestInfo().body || {};
            var actor = e.auth ? e.auth.id : '';
            var labels = ['explosion.charge', 'shop.purchase', 'shop.exchange', 'permits.purchase', 'resources.batch', 'theft.reward'];
            var operation = labels.indexOf(body._economyOperation) >= 0 ? body._economyOperation : '';
            var source = admin ? 'superuser.patch' : 'users.patch';
            if (operation) source += '.' + operation;
            var changed = require(__hooks + '/economy_guard.js').guard(current, e.record, body, admin, function(field, reason, oldVal, newVal) {
                rejectedInfo = {
                    userId: e.record.id,
                    field: field,
                    reason: reason,
                    source: source,
                    oldValue: typeof oldVal === 'object' && oldVal !== null ? JSON.stringify(oldVal) : oldVal,
                    newValue: typeof newVal === 'object' && newVal !== null ? JSON.stringify(newVal) : newVal,
                    actor: actor
                };
                console.log('[EconomyGuard] rejected', reason, field, 'account', e.record.id, 'actor', actor);
                throw new ApiError(409, 'Account balance changed. Refresh the game and retry.', {field:field, reason:reason});
            });
            // Use the same transaction as the account guard. Rejections are
            // logged outside this transaction so their audit entry survives.
            var previousData = JSON.parse(current.getString('data') || '{}') || {};
            var nextData = JSON.parse(e.record.getString('data') || '{}') || {};
            if (previousData.giftSenders) nextData.giftSenders = previousData.giftSenders;
            else delete nextData.giftSenders;
            if (previousData.gardenTheftSkills) nextData.gardenTheftSkills = previousData.gardenTheftSkills;
            else delete nextData.gardenTheftSkills;
            var checkpoint = Number(previousData.energyRegenAt) || Date.parse(current.getString('updated'));
            if (Number.isFinite(checkpoint) && checkpoint > 0) nextData.energyRegenAt = checkpoint;
            else delete nextData.energyRegenAt;
            require(__hooks + '/clan_contribution.cjs').applyAccountPatch(tx, current, e.record, previousData, nextData, body);
            e.record.set('data', JSON.stringify(nextData));
            if (!changed) return e.next();
            return require(__hooks + '/economy_audit.js').withContext(tx, {
                source: source, actor: actor
            }, function() { return e.next(); });
        });
    } catch (err) {
        if (rejectedInfo) {
            require(__hooks + '/economy_audit.js').recordRejected(app, rejectedInfo);
        }
        throw err;
    } finally {
        e.app = app;
    }
}, 'users');

onRecordCreateRequest(function(e) {
    var data = JSON.parse(e.record.getString('data') || '{}') || {};
    if (data.giftSenders !== undefined) {
        delete data.giftSenders;
        e.record.set('data', JSON.stringify(data));
    }
    return e.next();
}, 'users');

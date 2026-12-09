routerAdd('POST', '/api/basingse/dropped-item/pickup', function(e) {
    const id = (e.requestInfo().body || {}).id;
    if (typeof id !== 'string' || !id || id.length > 100) throw new BadRequestError('INVALID_DROP');
    let result;
    e.app.runInTransaction(tx => {
        let drop;
        try { drop = tx.findRecordById('dropped_items', id); }
        catch (_) {
            try { drop = tx.findFirstRecordByFilter('dropped_items', 'gameId = {:id}', { id }); }
            catch (_) { result = { collected: false, gone: true }; return; }
        }
        const data = JSON.parse(drop.getString('data') || '{}') || {};
        if (data.collectedAt) { result = { collected: false, gone: true }; return; }
        const rule = drop.collection().deleteRule;
        if (rule == null || !tx.canAccessRecord(drop, e.requestInfo(), rule)) throw new ForbiddenError('DROP_FORBIDDEN');
        const itemId = Number(drop.get('itemId') || data.itemId);
        const amount = data.amount == null ? 1 : Number(data.amount);
        if (!Number.isSafeInteger(itemId) || itemId <= 0 || !Number.isSafeInteger(amount) || amount <= 0) {
            throw new BadRequestError('INVALID_DROP');
        }
        const player = tx.findRecordById('users', e.auth.id);
        const account = JSON.parse(player.getString('data') || '{}') || {};
        if (Math.max(Number(player.get('banEndTime')) || 0, Number(account.banEndTime) || 0) > Date.now()) {
            throw new ForbiddenError('DROP_FORBIDDEN');
        }
        if (itemId === 999) {
            account.gold = (Number(player.get('gold')) || 0) + amount;
            player.set('gold', account.gold);
            if (data.source === 'destruction') {
                require(__hooks + '/clan_contribution.cjs').addCoins(player, account, amount);
            }
        } else {
            const inventory = JSON.parse(player.getString('inventory') || 'null') || account.inventory || {};
            inventory[itemId] = (Number(inventory[itemId]) || 0) + amount;
            account.inventory = inventory;
            player.set('inventory', inventory);
        }
        player.set('data', account);
        require(__hooks + '/economy_audit.js').saveAccount(tx, player, 'loot.pickup', e.auth.id);
        data.collectedAt = Date.now();
        data.amount = 0;
        drop.set('data', data);
        tx.save(drop);
        result = { collected: true, itemId, amount };
    });
    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(1024));

cronAdd('clear-collected-map-loot', '17 * * * *', function() {
    const cutoff = Date.now() - 86400000;
    const items = $app.findRecordsByFilter('dropped_items', 'data.collectedAt > 0 && data.collectedAt < {:cutoff}', '', 500, 0, { cutoff });
    for (const item of items) $app.delete(item);
});

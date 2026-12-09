var MINUTE_MS = 45000;

function readPlayerData(record) {
    return JSON.parse(record.getString('data') || '{}') || {};
}

function energyAfterElapsedTime(energy, level, checkpoint, now) {
    var cap = 600 + (Math.max(1, level) - 1) * 50;
    var minutes = Math.floor(Math.max(0, now - checkpoint) / MINUTE_MS);
    return {
        energy: energy + Math.min(minutes, Math.max(0, cap - energy)),
        checkpoint: checkpoint + minutes * MINUTE_MS
    };
}

function regenerateEnergy(app, uid) {
    var result;
    app.runInTransaction(function(tx) {
        var record = tx.findRecordById('users', uid);
        var data = readPlayerData(record);
        var now = Date.now();
        var saved = Number(data.energyRegenAt);
        var legacy = Date.parse(record.getString('updated'));
        var checkpoint = saved > 0 && saved <= now ? saved : legacy > 0 && legacy <= now ? legacy : now;
        var energy = Math.max(0, Number(record.get('energy')) || 0);
        result = energyAfterElapsedTime(energy, Number(record.get('level')) || 1, checkpoint, now);
        result.previousEnergy = energy;
        if (result.checkpoint === saved) return;
        data.energyRegenAt = result.checkpoint;
        if (Object.prototype.hasOwnProperty.call(data, 'energy')) data.energy = result.energy;
        record.set('energy', result.energy);
        record.set('data', JSON.stringify(data));
        require(__hooks + "/economy_audit.js").saveAccount(tx, record, "energy.regenerate", uid);
    });
    return result;
}

module.exports = {regenerateEnergy: regenerateEnergy, energyAfterElapsedTime: energyAfterElapsedTime};

// Called inside the same PocketBase transaction that credits inventory or freight.
function claimReadyProduction(tx, ownerId, id, buildingId, expectedEndTime, now) {
    var record = tx.findRecordById('buildings', id);
    if (String(record.get('ownerId')) !== ownerId || Number(record.get('buildingId')) !== buildingId) {
        return false;
    }

    var data = JSON.parse(record.getString('data') || '{}') || {};
    if (record.get('isConstructing') || record.get('isDestroying') ||
        data.isConstructing || data.isUpgrading || data.isDestroying || data.isDestroyed || data.isDead) {
        return false;
    }
    var hp = Number(record.get('maxHp')) > 0 ? record.get('hp') : data.hp;
    if (hp != null && Number(hp) <= 0) return false;

    var state = record.getString('workState') || data.workState;
    var endTime = Number(record.get('workEndTime') || data.workEndTime || 0);
    // If server already marked workState='finished' (and cleared workEndTime to 0),
    // allow collection even if the client sent a stale pre-completion timestamp.
    var finishedWithoutTimer = state === 'finished' && endTime === 0;
    if (!finishedWithoutTimer && endTime !== expectedEndTime) return false;
    var ready = state === 'finished' || (state === 'working' && endTime > 0 && endTime <= now);
    if (!ready) return false;

    data.workState = 'idle';
    delete data.workEndTime;
    delete data.railwayCycleEndsAt;
    record.set('workState', 'idle');
    record.set('workEndTime', 0);
    record.set('data', JSON.stringify(data));
    tx.save(record);
    return true;
}

module.exports = {claimReadyProduction: claimReadyProduction};

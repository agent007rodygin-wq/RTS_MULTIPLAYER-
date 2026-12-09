// Atomic inventory return. Only this server catalog authorizes item identities.
function parseObject(raw) {
  if (raw === null || raw === undefined || raw === '') return {};
  if (typeof raw === 'object' && typeof raw.length === 'number') {
    var encoded = '';
    for (var i = 0; i < raw.length; i++) encoded += '%' + ('0' + Number(raw[i]).toString(16)).slice(-2);
    raw = decodeURIComponent(encoded);
  }
  var obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('INVALID_SAVED_DATA');
  return obj;
}
function unload(app, auth, id, catalog) {
  if (!auth || auth.collection().name !== 'users') return {status:401, body:{success:false,error:'AUTH_REQUIRED'}};
  if (typeof id !== 'string' || !id.trim() || id.length > 100) return {status:400,body:{success:false,error:'MISSING_BUILDING'}};
  try {
    var out;
    app.runInTransaction(function(tx) {
      var building = null;
      try { building = tx.findRecordById('buildings', id); } catch (_) {}
      if (!building) { try { building = tx.findFirstRecordByFilter('buildings', 'gameId = {:gid}', {gid:id}); } catch (_) {} }
      if (!building) throw new Error('NOT_FOUND');
      if (String(building.get('ownerId')) !== String(auth.id)) throw new Error('FORBIDDEN');
      var bid = Number(building.get('buildingId'));
      if (!Object.prototype.hasOwnProperty.call(catalog, String(bid))) throw new Error('UNSUPPORTED_BUILDING');
      var data = parseObject(building.get('data'));
      function active(key) { return Boolean(building.get(key)) || Boolean(data[key]); }
      function positive(key) { return Number(building.get(key)) > 0 || Number(data[key]) > 0; }
      var now = Date.now();
      function future(key) { return Number(building.get(key)) > now || Number(data[key]) > now; }
      if (active('isConstructing') || active('isUpgrading') || active('isDestroying') || active('isDestroyed') || active('isDead') ||
          future('constructionEndTime') || future('upgradeEndTime') || positive('destructionEndTime') || positive('destructionExpiresAt') || positive('destructionStartedAt') || positive('expiresAt') || positive('expirationTime') || positive('giftExpiresAt') || positive('pendingDamage') ||
          future('workEndTime') || (building.get('workState') && building.get('workState') !== 'idle') || (data.workState && data.workState !== 'idle') ||
          data.destructionStatus === 'active' || data.status === 'dead' || data.status === 'destroyed') throw new Error('BUILDING_BUSY');
      var rawHp = building.get('hp'), rawMaxHp = building.get('maxHp');
      // Legacy records may store health only in JSON; zero-default migration
      // columns must not mask that saved health. A native zero with positive
      // maxHp is a genuinely dead building and stays rejected.
      if (rawHp === null || rawHp === undefined || (Number(rawMaxHp) <= 0 && data.hp !== undefined)) rawHp = data.hp;
      if (rawMaxHp === null || rawMaxHp === undefined || Number(rawMaxHp) <= 0) rawMaxHp = data.maxHp !== undefined ? data.maxHp : catalog[String(bid)];
      var hp = Number(rawHp), maxHp = Number(rawMaxHp);
      if (rawHp === null || rawHp === undefined || !Number.isFinite(hp) || !Number.isFinite(maxHp) || hp < catalog[String(bid)] || maxHp <= 0 || hp < maxHp) throw new Error('BUILDING_DAMAGED');
      var user = tx.findRecordById('users', auth.id);
      var inventory = parseObject(user.get('inventory'));
      var key = String(bid), count = Object.prototype.hasOwnProperty.call(inventory,key) ? inventory[key] : 0;
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count >= Number.MAX_SAFE_INTEGER) throw new Error('INVALID_SAVED_DATA');
      inventory[key] = count + 1;
      user.set('inventory', JSON.stringify(inventory));
      if (data.giftSenderName) {
        var account = parseObject(user.get('data'));
        require(__hooks + '/gift_attribution.cjs').add(account, key, data.giftSenderName);
        account.inventory = inventory;
        user.set('data', JSON.stringify(account));
      }
      tx.save(user);
      tx.delete(building);
      out = {success:true,buildingId:bid,removedBuildingId:String(building.get('gameId') || building.id),recordId:building.id,inventory:inventory};
    });
    return {status:200,body:out};
  } catch (err) {
    var code = String(err.message || err);
    var statuses = {NOT_FOUND:404,FORBIDDEN:403,UNSUPPORTED_BUILDING:400,BUILDING_BUSY:409,BUILDING_DAMAGED:409,INVALID_SAVED_DATA:409};
    return {status:statuses[code] || 500,body:{success:false,error:statuses[code] ? code : 'INTERNAL_ERROR'}};
  }
}
module.exports = {unload:unload,parseObject:parseObject};

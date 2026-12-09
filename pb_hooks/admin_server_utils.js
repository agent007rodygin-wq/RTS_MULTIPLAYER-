var ADMIN_PASSWORD_FILE = "basingse_admin.json";
var ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
var ADMIN_TOKEN_ISSUER = "basingse-admin";
var ADMIN_LIMITS = {
  balance: 1000000000000,
  amount: 1000000000,
  level: 1000000
};
var adminRestartState = null;

function adminCreateSystemMessage(text) {
  var chat = $app.findCollectionByNameOrId("chat_messages");
  var record = new Record(chat);
  record.set("userId", "system");
  record.set("userName", "Система");
  record.set("text", text);
  record.set("timestamp", Date.now());
  record.set("data", JSON.stringify({ sender: "Система", senderId: "system", type: "system", tab: "all" }));
  $app.save(record);
  return record;
}

function adminFail(status, code, message) {
  return { status: status, body: { success: false, error: code, message: message } };
}

function adminReadConfig() {
  return $app.settings();
}

function adminPasswordHash(settings, password, salt) {
  salt = String(salt || "");
  if (!salt) return "";
  return salt + ":" + $security.sha256(salt + ":" + String(password));
}

function adminReadPasswordFile() {
  try {
    var raw = $os.readFile(ADMIN_PASSWORD_FILE);
    if (typeof raw !== "string") raw = String.fromCharCode.apply(null, raw);
    var parsed = JSON.parse(raw);
    if (parsed && /^[a-zA-Z0-9]+$/.test(String(parsed.salt || "")) && /^[a-f0-9]{64}$/.test(String(parsed.hash || ""))) return parsed;
  } catch (_e) {}
  return null;
}

function adminWritePasswordFile(salt, hash) {
  $os.writeFile(ADMIN_PASSWORD_FILE, JSON.stringify({ version: 1, salt: salt, hash: hash }), 384);
}

function adminEnsurePassword(settings) {
  var stored = adminReadPasswordFile();
  if (stored) return stored;
  var salt = $security.randomString(32);
  var hash = adminPasswordHash(settings, "1111", salt).split(":")[1];
  adminWritePasswordFile(salt, hash);
  return { salt: salt, hash: hash };
}

function adminVerifyPassword(settings, password, credentials) {
  var supplied = adminPasswordHash(settings, password, credentials.salt);
  var stored = String(credentials.salt || "") + ":" + String(credentials.hash || "");
  return !!credentials.hash && $security.equal(stored, supplied);
}

function adminParseBody(e) {
  return e.requestInfo().body || {};
}

function adminAuthRecord(e) {
  var info = e.requestInfo();
  var headers = info.headers || {};
  var token = String(headers.Authorization || headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try { return $app.findAuthRecordByToken(token); } catch (_e) { return null; }
}

function adminActorName(actor) {
  return String(actor.get("name") || actor.get("username") || actor.get("displayName") || "");
}

function isGameAdmin(profileId) {
  return profileId === "uxiuqgl79m6cn0w" || profileId === "c7se17ug8lgpoi7";
}

function adminVerifySession(e, settings, credentials) {
  var token = String(adminParseBody(e).adminToken || "");
  if (!token) return null;
  var claims;
  try { claims = $security.parseJWT(token, credentials.hash); } catch (_e) { return null; }
  if (!claims || claims.iss !== ADMIN_TOKEN_ISSUER || Number(claims.exp || 0) * 1000 <= Date.now()) return null;
  var authRecord = adminAuthRecord(e);
  if (!authRecord || authRecord.id !== String(claims.sub || "")) return null;
  var profile = null;
  try { profile = adminFindRecord("users", authRecord.id); } catch (_e2) { return null; }
  if (!isGameAdmin(String(profile.id))) return null;
  return authRecord;
}

function adminFindRecord(collectionName, id) {
  var value = String(id || "");
  if (!value || value.length > 100 || /['\\\n\r]/.test(value)) throw new Error("INVALID_ID");
  var escaped = value.replace(/'/g, "''");
  try { return $app.findRecordById(collectionName, value); } catch (_e) {}
  if (collectionName === "chat_messages") {
    try { return $app.findFirstRecordByFilter(collectionName, "gameId = {:id}", { id: value }); } catch (_chatErr) {}
  }
  var record = null;
  try { record = $app.findFirstRecordByFilter(collectionName, "gameId = '" + escaped + "'"); } catch (_e2) { record = null; }
  if (record) return record;
  if (collectionName === "users") {
    try { record = $app.findFirstRecordByFilter(collectionName, "uid = '" + escaped + "'"); } catch (_e3) { record = null; }
    if (record) return record;
  }
  throw new Error("NOT_FOUND");
}

function adminRecordData(record, field) {
  var raw = record.get(field);
  if (Array.isArray(raw)) raw = record.getString(field);
  if (typeof raw === "string") {
    try { return JSON.parse(raw) || {}; } catch (_e) { return {}; }
  }
  return raw && typeof raw === "object" ? raw : {};
}

function adminSaveRecordData(record, field, value) {
  record.set(field, JSON.stringify(value));
}

function adminAudit(actor, action, targetId, details) {
  console.log("[AdminAudit] " + JSON.stringify({
    actorId: actor.id,
      actorName: adminActorName(actor),
    action: action,
    targetId: targetId || null,
    details: details || {},
    at: Date.now()
  }));
}

function adminListUsers(actor) {
  var users = [];
  var pageSize = 100;
  var total = $app.countRecords("users");
  for (var offset = 0; offset < total; offset += pageSize) {
    var rows = $app.findRecordsByFilter("users", "", "name", pageSize, offset);
    for (var i = 0; i < rows.length; i++) {
      var record = rows[i];
      var data = adminRecordData(record, "data");
      users.push({
        id: record.id,
        uid: String(record.get("uid") || record.id),
        name: String(record.get("name") || record.get("username") || "Без имени"),
        level: Number(record.get("level") || data.level) || 1,
        gold: Number(record.get("gold") || data.gold) || 0,
        rubies: Number(record.get("rubies") || data.rubies) || 0,
        energy: Number(record.get("energy") || data.energy) || 0,
        inventory: adminRecordData(record, "inventory"),
        bannedUntil: Number(record.get("banEndTime") || data.banEndTime) || 0
      });
    }
  }
  adminAudit(actor, "list_users", null, { count: users.length, recordCount: total });
  return users;
}

function adminUpdatePlayer(actor, payload) {
  var field = String(payload.field || "");
  var operation = String(payload.operation || "");
  var amount = Number(payload.amount);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > ADMIN_LIMITS.amount) throw new Error("INVALID_AMOUNT");
  var allowed = { gold: "gold", rubies: "rubies", energy: "energy" };
  if (field === "level") {
    if ((operation !== "set" && operation !== "add") || amount < 1 || amount > ADMIN_LIMITS.level) throw new Error("INVALID_LEVEL");
  } else if (!allowed[field] && !/^inventory:\d+$/.test(field)) {
    throw new Error("INVALID_FIELD");
  }
  if (["add", "set", "remove"].indexOf(operation) < 0) throw new Error("INVALID_OPERATION");
  var result;
  $app.runInTransaction(function(tx) {
    // The admin picker supplies the PocketBase primary key; never resolve a different account by alias.
    var target = tx.findRecordById("users", String(payload.targetId || ""));
    if (target.id === actor.id && !(actor.id === "uxiuqgl79m6cn0w" && field === "gold")) throw new Error("SELF_ADMIN_CHANGE_BLOCKED");
    var data = adminRecordData(target, "data");
    var inventoryField = field.indexOf("inventory:") === 0;
    var key = inventoryField ? field.slice("inventory:".length) : field;
    var inventory = inventoryField ? adminRecordData(target, "inventory") : null;
    var before = Number(inventoryField ? inventory[key] : target.get(key)) || 0;
    var after = operation === "set" ? amount : (operation === "remove" ? Math.max(0, before - amount) : before + amount);
    if (!Number.isSafeInteger(after) || after > ADMIN_LIMITS.balance) throw new Error("VALUE_LIMIT_EXCEEDED");
    if (inventoryField) {
      if (after === 0) delete inventory[key]; else inventory[key] = after;
      adminSaveRecordData(target, "inventory", inventory);
      data.inventory = inventory;
    } else {
      target.set(field, after);
      data[field] = after;
    }
    adminSaveRecordData(target, "data", data);
    require(__hooks + "/economy_audit.js").withContext(tx, {
      source: "admin." + operation + "." + field, actor: actor.id
    }, function() { tx.save(target); });
    result = { targetId: target.id, field: field, before: before, after: after };
  });
  adminAudit(actor, "player_update", result.targetId, result);
  return result;
}

function adminDeleteChatMessage(actor, messageId) {
  var record = adminFindRecord("chat_messages", messageId);
  var details = { sender: String(record.get("sender") || record.get("senderName") || ""), type: String(record.get("type") || ""), text: String(record.get("text") || "").slice(0, 240) };
  $app.delete(record);
  adminAudit(actor, "delete_chat_message", record.id, details);
  return { messageId: record.id };
}

function adminWorldList(actor, query) {
  var result = [];
  var collections = ["buildings", "map_resources", "dropped_items"];
  var needle = String(query || "").toLowerCase();
  for (var c = 0; c < collections.length; c++) {
    var name = collections[c];
    var total = $app.countRecords(name);
    var start = Math.max(0, total - 500);
    var rows = $app.findRecordsByFilter(name, "", "-created", 500, start);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var data = adminRecordData(r, "data");
      var kind = name === "buildings" ? String(r.get("buildingId") || data.buildingId || "") : (name === "map_resources" ? String(r.get("type") || data.type || "") : String(r.get("itemId") || data.itemId || ""));
      var gameId = String(r.get("gameId") || r.id);
      var owner = String(r.get("ownerId") || data.ownerId || "");
      var searchable = (gameId + " " + kind + " " + owner + " " + name).toLowerCase();
      if (needle && searchable.indexOf(needle) < 0) continue;
      result.push({ id: gameId, collection: name, kind: kind, ownerId: owner, x: Number(r.get("x") || data.x) || 0, y: Number(r.get("y") || data.y) || 0 });
    }
  }
  adminAudit(actor, "world_list", null, { count: result.length, query: needle.slice(0, 80) });
  return result;
}

function adminWorldCommand(actor, payload) {
  var command = String(payload.command || "");
  var collectionName = String(payload.collection || "");
  var allowedCollections = ["buildings", "map_resources", "dropped_items"];
  if (allowedCollections.indexOf(collectionName) < 0) throw new Error("INVALID_WORLD_COLLECTION");
  if (command === "delete" || command === "move") {
    var record = adminFindRecord(collectionName, payload.objectId);
    if (command === "delete") {
      var deletedId = String(record.get("gameId") || record.id);
      $app.delete(record);
      adminAudit(actor, "world_delete", deletedId, { collection: collectionName });
      return { id: deletedId };
    }
    var x = Number(payload.x); var y = Number(payload.y);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0 || x > 100000 || y > 100000) throw new Error("INVALID_COORDINATES");
    record.set("x", x); record.set("y", y);
    var moveData = adminRecordData(record, "data");
    moveData.x = x; moveData.y = y; moveData.zoneId = Math.floor(x / 20) + "_" + Math.floor(y / 20);
    adminSaveRecordData(record, "data", moveData);
    record.set("zoneId", moveData.zoneId);
    $app.save(record);
    adminAudit(actor, "world_move", String(record.get("gameId") || record.id), { collection: collectionName, x: x, y: y });
    return { id: String(record.get("gameId") || record.id), x: x, y: y };
  }
  if (command === "create") {
    var createX = Number(payload.x); var createY = Number(payload.y);
    if (!Number.isSafeInteger(createX) || !Number.isSafeInteger(createY) || createX < 0 || createY < 0 || createX > 100000 || createY > 100000) throw new Error("INVALID_COORDINATES");
    var kind = String(payload.kind || "");
    var ownerId = String(payload.ownerId || "");
    var col = $app.findCollectionByNameOrId(collectionName);
    var created = new Record(col);
    var gameId = "admin_" + $security.randomString(18);
    created.set("gameId", gameId); created.set("x", createX); created.set("y", createY);
    created.set("zoneId", Math.floor(createX / 20) + "_" + Math.floor(createY / 20));
    if (collectionName === "buildings") {
      if (!/^\d+$/.test(kind)) throw new Error("INVALID_BUILDING_ID");
      var buildingId = Number(kind);
      created.set("buildingId", kind); created.set("ownerId", ownerId || actor.id); created.set("ownerName", String(payload.ownerName || "Администратор")); created.set("buildingType", ""); created.set("level", 1);
      var isNeutralTerrain = buildingId === 50004 || buildingId === 50005;
      created.set("ownerId", isNeutralTerrain ? "-1" : (ownerId || actor.id));
      created.set("ownerName", isNeutralTerrain ? "" : String(payload.ownerName || "Администратор"));
      created.set("data", JSON.stringify({ isConstructing: false, constructionEndTime: 0, hp: 999999, maxHp: 999999, zoneId: Math.floor(createX / 20) + "_" + Math.floor(createY / 20) }));
    } else if (collectionName === "map_resources") {
      if (["tree", "oil", "chest", "quarry", "arcade"].indexOf(kind) < 0) throw new Error("INVALID_RESOURCE_TYPE");
      created.set("type", kind);
      created.set("data", JSON.stringify({ hp: 100, maxHp: 100, zoneId: Math.floor(createX / 20) + "_" + Math.floor(createY / 20) }));
    } else {
      var itemId = Number(kind); var amount = Number(payload.amount || 1);
      if (!Number.isSafeInteger(itemId) || itemId <= 0 || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) throw new Error("INVALID_DROPPED_ITEM");
      created.set("itemId", String(itemId)); created.set("quantity", amount); created.set("userId", ownerId); created.set("userName", String(payload.ownerName || "")); created.set("itemName", String(payload.itemName || "Предмет")); created.set("timestamp", Date.now());
      created.set("data", JSON.stringify({ amount: amount, zoneId: Math.floor(createX / 20) + "_" + Math.floor(createY / 20) }));
    }
    $app.save(created);
    adminAudit(actor, "world_create", gameId, { collection: collectionName, kind: kind, x: createX, y: createY, ownerId: ownerId });
    return { id: gameId };
  }
  throw new Error("INVALID_WORLD_COMMAND");
}

function adminAcceleratePlayer(actor, payload) {
  var target = adminFindRecord("users", payload.targetId);
  var mode = String(payload.mode || "all");
  if (["construction", "production", "all"].indexOf(mode) < 0) throw new Error("INVALID_ACCELERATION_MODE");
  var rows = $app.findRecordsByFilter("buildings", "ownerId = {:ownerId}", "", 1000, 0, { ownerId: target.id });
  var updated = 0;
  for (var i = 0; i < rows.length; i++) {
    var building = rows[i];
    if (mode !== "production" && Number(building.get("constructionEndTime") || 0) > 0) {
      
      var buildData = adminRecordData(building, "data"); buildData.constructionEndTime = 0; buildData.isConstructing = false;
      adminSaveRecordData(building, "data", buildData); $app.save(building); updated++;
    }
    if (mode !== "construction" && Number(building.get("workEndTime") || 0) > 0) {
      var workData = adminRecordData(building, "data"); workData.workEndTime = 0; workData.workState = "finished";
      adminSaveRecordData(building, "data", workData); $app.save(building); updated++;
    }
  }
  adminAudit(actor, "player_accelerate", target.id, { mode: mode, updated: updated });
  return { updated: updated };
}

function adminBuildToken(actor, settings) {
  var credentials = adminReadPasswordFile();
  if (!credentials) throw new Error("ADMIN_PASSWORD_FILE_MISSING");
  return $security.createJWT({ sub: actor.id, iss: ADMIN_TOKEN_ISSUER }, credentials.hash, ADMIN_TOKEN_TTL_MS / 1000);
}

function processAdminRequest(e, action) {
  if (!adminPasswordRateLimit(e)) return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
  var settings = adminReadConfig();
  var credentials = adminEnsurePassword(settings);
  var payload;
  try { payload = adminParseBody(e); } catch (_e) { return e.json(400, { success: false, error: "INVALID_BODY" }); }
  if (action === "login") {
    var actor = adminAuthRecord(e);
    if (!actor) return e.json(401, { success: false, error: "AUTH_REQUIRED" });
    var profile = null;
    try { profile = adminFindRecord("users", actor.id); } catch (_e4) { return e.json(403, { success: false, error: "PROFILE_REQUIRED" }); }
    var name = adminActorName(profile);
    if (!isGameAdmin(String(profile.id))) return e.json(403, { success: false, error: "ADMIN_ACCOUNT_REQUIRED" });
    if (!adminVerifyPassword(settings, payload.password, credentials)) return e.json(403, { success: false, error: "INVALID_PASSWORD" });
    return e.json(200, { success: true, adminToken: adminBuildToken(actor, settings) });
  }
  var sessionActor = adminVerifySession(e, settings, credentials);
  if (!sessionActor) return e.json(403, { success: false, error: "ADMIN_SESSION_REQUIRED" });
  try {
    if (action === "change-password") {
      if (!adminVerifyPassword(settings, payload.currentPassword, credentials)) return e.json(403, { success: false, error: "INVALID_PASSWORD" });
      var next = String(payload.newPassword || "");
      if (next.length < 8 || next.length > 128) return e.json(400, { success: false, error: "INVALID_NEW_PASSWORD", message: "Пароль должен содержать от 8 до 128 символов" });
      var nextSalt = $security.randomString(32);
      adminWritePasswordFile(nextSalt, adminPasswordHash(settings, next, nextSalt).split(":")[1]);
      adminAudit(sessionActor, "change_admin_password", null, {});
      return e.json(200, { success: true });
    }
    if (action === "users") return e.json(200, { success: true, users: adminListUsers(sessionActor) });
    if (action === "player-update") return e.json(200, { success: true, result: adminUpdatePlayer(sessionActor, payload) });
    if (action === "world-list") return e.json(200, { success: true, objects: adminWorldList(sessionActor, payload.query) });
    if (action === "world-command") return e.json(200, { success: true, result: adminWorldCommand(sessionActor, payload) });
    if (action === "player-accelerate") return e.json(200, { success: true, result: adminAcceleratePlayer(sessionActor, payload) });
    if (action === "ban") {
      var target = adminFindRecord("users", payload.targetId);
      if (target.id === sessionActor.id) return e.json(400, { success: false, error: "SELF_MODERATION_BLOCKED" });
      var reason = String(payload.reason || "").trim();
      if (reason.length < 3 || reason.length > 300) return e.json(400, { success: false, error: "INVALID_REASON" });
      var targetData = adminRecordData(target, "data");
      var details = { reason: reason };
      var durationMinutes = Number(payload.durationMinutes);
      if (!Number.isSafeInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 525600) return e.json(400, { success: false, error: "INVALID_BAN_DURATION" });
      var until = Date.now() + durationMinutes * 60000;
      targetData.banEndTime = until;
      targetData.adminBanReason = reason;
      details.durationMinutes = durationMinutes;
      details.bannedUntil = until;
      adminCreateSystemMessage("Игрок " + String(target.get("name") || target.get("username") || "Игрок") + " заблокирован. Причина: " + reason);
      adminSaveRecordData(target, "data", targetData);
      $app.save(target);
      adminAudit(sessionActor, action, target.id, details);
      return e.json(200, { success: true, result: details });
    }
    if (action === "restart") {
      var delayMinutes = Number(payload.delayMinutes);
      var warningMinutes = Number(payload.warningMinutes || 1);
      var restartMessage = String(payload.message || "Сервер будет перезапущен по расписанию.").trim();
      if (!Number.isSafeInteger(delayMinutes) || delayMinutes < 1 || delayMinutes > 60) return e.json(400, { success: false, error: "INVALID_RESTART_DELAY" });
      if (!Number.isSafeInteger(warningMinutes) || warningMinutes < 0 || warningMinutes > delayMinutes) return e.json(400, { success: false, error: "INVALID_WARNING_DELAY" });
      adminRestartState = { requestedBy: sessionActor.id, dueAt: Date.now() + delayMinutes * 60000, warningAt: Date.now() + (delayMinutes - warningMinutes) * 60000, message: restartMessage, warned: false };
      adminCreateSystemMessage(restartMessage + " Перезапуск через " + delayMinutes + " мин.");
      adminAudit(sessionActor, "restart_schedule", null, { delayMinutes: delayMinutes, warningMinutes: warningMinutes });
      return e.json(200, { success: true, dueAt: adminRestartState.dueAt });
    }
    if (action === "restart-cancel") {
      if (!adminRestartState) return e.json(200, { success: true, cancelled: false });
      var cancelledDueAt = adminRestartState.dueAt;
      adminRestartState = null;
      adminAudit(sessionActor, "restart_cancel", null, { dueAt: cancelledDueAt });
      return e.json(200, { success: true, cancelled: true });
    }
    if (action === "chat-delete") return e.json(200, { success: true, result: adminDeleteChatMessage(sessionActor, payload.messageId) });
    if (action === "chat-list") {
      var messages = $app.findRecordsByFilter("chat_messages", "", "-created", 100, 0);
      var result = [];
      for (var i = 0; i < messages.length; i++) { var messageData = adminRecordData(messages[i], "data"); result.push({ id: String(messages[i].get("gameId") || messages[i].id), sender: String(messages[i].get("userName") || messageData.sender || ""), senderId: String(messages[i].get("userId") || messageData.senderId || ""), type: String(messageData.type || ""), text: String(messages[i].get("text") || ""), timestamp: Number(messages[i].get("timestamp")) || Date.parse(messages[i].get("created")) || 0 }); }
      return e.json(200, { success: true, messages: result });
    }
    if (action === "system-message") {
      var text = String(payload.text || "").trim();
      if (!text || text.length > 1000) return e.json(400, { success: false, error: "INVALID_MESSAGE" });
       var record = adminCreateSystemMessage(text);
      adminAudit(sessionActor, "system_message", record.id, { text: text });
      return e.json(200, { success: true, messageId: record.id });
    }
    return e.json(404, { success: false, error: "UNKNOWN_ACTION" });
  } catch (error) {
    var code = String(error && error.message || error);
    var status = code === "NOT_FOUND" ? 404 : (code === "SELF_ECONOMY_CHANGE_BLOCKED" ? 400 : 400);
    return e.json(status, { success: false, error: code });
  }
}

function processAdminRestartTick() {
  if (!adminRestartState) return;
  var now = Date.now();
  if (!adminRestartState.warned && now >= adminRestartState.warningAt && now < adminRestartState.dueAt) {
    adminCreateSystemMessage("Предупреждение: " + adminRestartState.message);
    adminRestartState.warned = true;
  }
  if (now < adminRestartState.dueAt) return;
  var dueAt = adminRestartState.dueAt;
  adminRestartState = null;
  $app.runInTransaction(function (txApp) {
    txApp.restart();
  });
  console.log("[AdminAudit] scheduled PocketBase restart executed at " + dueAt);
}

var adminRateWindows = {};
function adminPasswordRateLimit(e) {
  var info = e.requestInfo();
  var key = String(info.remoteIP || "unknown");
  var now = Date.now();
  var state = adminRateWindows[key] || { start: now, count: 0 };
  if (now - state.start > 60000) state = { start: now, count: 0 };
  state.count += 1;
  adminRateWindows[key] = state;
  return state.count <= 20;
}

module.exports = { processAdminRequest: processAdminRequest, processAdminRestartTick: processAdminRestartTick };

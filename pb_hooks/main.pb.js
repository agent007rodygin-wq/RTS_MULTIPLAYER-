/// <reference path="../pb_data/types.d.ts" />

routerAdd(
  "POST",
  "/api/basingse/tree-hit",
  function (e) {
    var treeUtils = require(__hooks + "/tree_server_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    // 2026-11 security pass: each hit pays out server-side rewards, so cap
    // request rate per player (150/min — far above any human chop cadence).
    if (!secUtils.checkRateLimit("tree-hit:" + secUtils.requestKey(e), 150)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/tree-hit" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком частые удары по дереву, притормозите" });
    }

    var payload = new DynamicModel({
      resourceId: "",
      id: "",
    });

    try {
      // PocketBase v0.22.57: bindBody не существует — читаем requestInfo().body
      var _body = e.requestInfo().body || {};
      payload.resourceId = String(_body.resourceId || _body.id || "");
      payload.id = String(_body.id || "");
    } catch (error) {
      console.log("[TreeHit Debug][route][bind-error]", String(error));
      return e.json(400, {
        success: false,
        error: "INVALID_REQUEST_BODY",
        details: {
          message: String(error),
        },
      });
    }

    var authRecord = null;
    try {
      var _h = e.requestInfo().headers;
      var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
      if (_token) authRecord = $app.findAuthRecordByToken(_token);
    } catch (_e) { authRecord = null; }
    var authUserId = authRecord ? authRecord.id : null;
    var incomingBody = null;
    try {
      incomingBody = e.requestInfo().body;
    } catch (error) {
      incomingBody = { error: String(error) };
    }

    var logicalResourceId = payload.resourceId || payload.id || "";
    if (typeof $os !== "undefined" && $os.getenv("BASINGSE_TREE_DEBUG") === "1") console.log("[TreeHit Debug][route][request]", JSON.stringify({
      authUserId: authUserId,
      body: incomingBody,
      resourceId: payload.resourceId,
      fallbackId: payload.id,
      logicalResourceId: logicalResourceId,
    }));

    var result = treeUtils.processTreeHit($app, authRecord, logicalResourceId);
    if (typeof $os !== "undefined" && $os.getenv("BASINGSE_TREE_DEBUG") === "1") console.log("[TreeHit Debug][route][response]", JSON.stringify({
      authUserId: authUserId,
      logicalResourceId: logicalResourceId,
      status: result.status,
      body: result.body,
    }));
    return e.json(result.status, result.body);
  },
);

routerAdd(
  "POST",
  "/api/basingse/chest-collect",
  function (e) {
    var chestUtils = require(__hooks + "/chest_server_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    // 2026-11 security pass: server-rolled rewards → cap per player (30/min).
    if (!secUtils.checkRateLimit("chest:" + secUtils.requestKey(e), 30)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/chest-collect" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var payload = new DynamicModel({
      resourceId: "",
      mode: "",
    });

    try {
      var _body = e.requestInfo().body || {};
      payload.resourceId = String(_body.resourceId || _body.id || "");
      payload.mode = String(_body.mode || "");
    } catch (error) {
      console.log("[ChestCollect Debug][route][bind-error]", String(error));
      return e.json(400, {
        success: false,
        error: "INVALID_REQUEST_BODY",
        details: {
          message: String(error),
        },
      });
    }

    var authRecord = null;
    try {
      var _h = e.requestInfo().headers;
      var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
      if (_token) authRecord = $app.findAuthRecordByToken(_token);
    } catch (_e) { authRecord = null; }
    var authUserId = authRecord ? authRecord.id : null;

    console.log("[ChestCollect Debug][route][request]", JSON.stringify({
      authUserId: authUserId,
      resourceId: payload.resourceId,
      mode: payload.mode,
    }));

    var result = chestUtils.processChestCollect($app, authRecord, payload.resourceId, payload.mode);
    console.log("[ChestCollect Debug][route][response]", JSON.stringify({
      authUserId: authUserId,
      resourceId: payload.resourceId,
      mode: payload.mode,
      status: result.status,
      body: result.body,
    }));
    return e.json(result.status, result.body);
  },
);

routerAdd(
  "POST",
  "/api/basingse/gift-send",
  function (e) {
    var giftUtils = require(__hooks + "/gift_server_utils.js");
    var targetUserId = "";
    var buildingId = "";

    try {
      var _body = e.requestInfo().body || {};
      targetUserId = String(_body.targetUserId || _body.targetId || "");
      buildingId = String(_body.buildingId || "");
    } catch (error) {
      console.log("[GiftSend Debug][route][bind-error]", String(error));
      return e.json(400, {
        success: false,
        error: "INVALID_REQUEST_BODY",
        details: {
          message: String(error),
        },
      });
    }

    var authRecord = null;
    try {
      var _h = e.requestInfo().headers;
      var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
      if (_token) authRecord = $app.findAuthRecordByToken(_token);
    } catch (_e) { authRecord = null; }

    var result = giftUtils.processGiftSend($app, authRecord, targetUserId, buildingId);
    console.log("[GiftSend Debug][route][response]", JSON.stringify({
      authUserId: authRecord ? authRecord.id : null,
      targetUserId: targetUserId,
      buildingId: buildingId,
      status: result.status,
      body: result.body,
    }));
    return e.json(result.status, result.body);
  },
);

function handleMarketBuyRequest(e) {
  var secUtils = require(__hooks + "/security_utils.js");
  if (!secUtils.checkRateLimit("market-buy:" + secUtils.requestKey(e), 60)) {
    return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком частые покупки, притормозите" });
  }
  var body = e.requestInfo().body || {};
  var result = require(__hooks + "/market_server_utils.js").processMarketBuy(
    $app, e.auth, String(body.listingId || body.id || "").trim(), body
  );
  return e.json(result.status, result.body);
}

routerAdd("POST", "/api/basingse/market-buy", handleMarketBuyRequest, $apis.requireAuth("users"));
routerAdd("POST", "/api/basingse/market-buy-quantity", handleMarketBuyRequest, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/market-cancel", function (e) {
  var body = e.requestInfo().body || {};
  var result = require(__hooks + "/market_server_utils.js").processMarketCancel($app, e.auth, String(body.listingId || ""));
  return e.json(result.status, result.body);
}, $apis.requireAuth("users"));

cronAdd("tree-respawn-manager", "*/1 * * * *", function () {
  var treeUtils = require(__hooks + "/tree_server_utils.js");
  treeUtils.processDueTreeRespawns($app);
});

cronAdd("admin-restart-manager", "*/1 * * * *", function () {
  require(__hooks + "/admin_server_utils.js").processAdminRestartTick();
});

cronAdd("expired-system-chat-cleanup", "*/10 * * * *", function () {
  try {
    var cutoff = Date.now() - 60 * 60 * 1000;
    $app.db().newQuery(
      "DELETE FROM chat_messages WHERE timestamp > 0 AND timestamp < {:cutoff} AND json_extract(data, '$.type') = 'system'"
    ).bind({ cutoff: cutoff }).execute();
  } catch (err) {
    console.error("[SystemChatCleanup] error:", String(err));
  }
});

cronAdd("daily-map-restart-kiev", "* * * * *", function () {
  var treeUtils = require(__hooks + "/tree_server_utils.js");
  var kp = treeUtils.getKievTimeParts(new Date());
  var sendSys = function (text) {
    try {
      var chat = $app.findCollectionByNameOrId("chat_messages");
      var rec = new Record(chat);
      rec.set("userId", "system");
      rec.set("userName", "Система");
      rec.set("text", text);
      rec.set("timestamp", Date.now());
      rec.set("data", JSON.stringify({ sender: "Система", senderId: "system", type: "system", tab: "all" }));
      $app.save(rec);
    } catch (_e) {}
  };
  if (kp.hour === 23 && (kp.minute === 30 || kp.minute === 35 || kp.minute === 40 || kp.minute === 45 || kp.minute === 50 || kp.minute === 55)) {
    var minsLeft = 60 - kp.minute;
    var msg = minsLeft === 30
      ? "⚠️ Уважаемые игроки! Через 30 минут (в 00:00 по Киеву) состоится ежедневный рестарт карты и очистка лута."
      : "⚠️ Внимание! Рестарт карты через " + minsLeft + " минут.";
    sendSys(msg);
  }
  if (kp.hour === 0 && kp.minute === 0) {
    try {
      treeUtils.resetAllMapResourcesAndLoot($app);
      require(__hooks + '/player_history_utils.cjs').cleanup($app, Date.now());
    } catch (err) {
      console.error("[DailyMapRestart] error:", String(err));
    }
    sendSys("🔄 Ежедневный рестарт карты выполнен! Лут очищен, растения восстановлены.");
  }
});

routerAdd("GET", "/api/basingse/maintenance-status", function (e) {
  var treeUtils = require(__hooks + "/tree_server_utils.js");
  return e.json(200, treeUtils.getMaintenanceStatus());
});

routerAdd("POST", "/api/basingse/clear-forest-tiles", function (e) {
  var secUtils = require(__hooks + "/security_utils.js");
  var authRecord = secUtils.resolveAuthRecord(e);
  if (!authRecord) {
    return e.json(401, { success: false, error: "UNAUTHORIZED" });
  }
  if (!secUtils.checkRateLimit("clearforest:" + authRecord.id, 60)) {
    return e.json(429, { success: false, error: "RATE_LIMITED" });
  }
  var body = e.requestInfo().body || {};
  var tiles = Array.isArray(body.tiles) ? body.tiles : [];
  var result = require(__hooks + "/tree_server_utils.js").clearForestTiles($app, tiles);
  return e.json(200, { success: true, cleared: result.cleared });
});

routerAdd("POST", "/api/basingse/police-stipend", function (e) {
  var secUtils = require(__hooks + "/security_utils.js");
  var dailyUtils = require(__hooks + "/daily_reward_utils.js");
  var authRecord = secUtils.resolveAuthRecord(e);
  if (!authRecord) {
    return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
  }
  if (!secUtils.checkRateLimit("policestipend:" + authRecord.id, 10)) {
    return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов" });
  }

  var isSheriffOrDeputy = false;
  try {
    var electionRecs = $app.findRecordsByFilter(
      "elections",
      "gameId = {:id} || id = {:recordId}",
      "",
      1,
      0,
      { id: "police", recordId: "police000000000" }
    ) || [];
    if (electionRecs.length > 0) {
      var election = electionRecs[0];
      var eData = dailyUtils.parseUserData(election);
      var sheriffId = eData.sheriffId === undefined ? String(election.get("sheriffId") || "") : String(eData.sheriffId || "");
      var deputies = Array.isArray(eData.deputies) ? eData.deputies : [];
      if (sheriffId === authRecord.id || deputies.indexOf(authRecord.id) !== -1) {
        isSheriffOrDeputy = true;
      }
    }
  } catch (_e) {}

  if (!isSheriffOrDeputy) {
    return e.json(403, { success: false, error: "FORBIDDEN", message: "Выплата доступна только шерифу и его помощникам" });
  }

  var now = Date.now();
  var nextRecs = 0;
  var remainSec = 0;
  $app.runInTransaction(function(tx) {
    var player = tx.findRecordById("users", authRecord.id);
    var userData = dailyUtils.parseUserData(player);
    var lastAt = Number(userData.lastPoliceStipendAt || 0);
    if (lastAt > 0 && now - lastAt < 3600000) {
      remainSec = Math.ceil((3600000 - (now - lastAt)) / 1000);
      return;
    }
    var rawInventory = player.getString("inventory") || player.get("inventory");
    var inv = {};
    try { inv = typeof rawInventory === "string" ? JSON.parse(rawInventory) : rawInventory || {}; } catch (_err) {}
    if (!inv || typeof inv !== "object" || Array.isArray(inv)) inv = {};
    nextRecs = (Number(inv["10032"]) || 0) + 1;
    inv["10032"] = nextRecs;
    player.set("inventory", JSON.stringify(inv));
    userData.inventory = inv;
    userData.lastPoliceStipendAt = now;
    dailyUtils.setUserData(player, userData);
    tx.save(player);
  });
  if (remainSec) return e.json(400, { success: false, error: "COOLDOWN", message: "Ещё не прошёл 1 час с прошлой выплаты", remainSec: remainSec });

  return e.json(200, {
    success: true,
    recommendations: nextRecs,
    lastPoliceStipendAt: now
  });
});

routerAdd("POST", "/api/basingse/admin/login", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "login"); });
routerAdd("GET", "/api/basingse/chat-poll", function(e) {
  var auth = require(__hooks + "/security_utils.js").resolveAuthRecord(e);
  if (!auth) return e.json(401,{success:false,error:"UNAUTHORIZED"});
  return e.json(200,{success:true,poll:require(__hooks + "/chat_poll_utils.js").current($app,auth.id)});
});
routerAdd("POST", "/api/basingse/chat-poll/vote", function(e) {
  var security = require(__hooks + "/security_utils.js");
  var auth = security.resolveAuthRecord(e);
  if (!auth) return e.json(401,{success:false,error:"UNAUTHORIZED"});
  if (!security.checkRateLimit("chatpoll:"+auth.id,2)) return e.json(429,{success:false,error:"RATE_LIMITED"});
  var body=e.requestInfo().body||{};
  try { return e.json(200,{success:true,poll:require(__hooks + "/chat_poll_utils.js").vote($app,body.pollId,auth.id,Number(body.optionIndex))}); }
  catch(err) { return e.json(400,{success:false,error:String(err.message||err)}); }
});
routerAdd("POST", "/api/basingse/admin/poll-list", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "poll-list"); });
routerAdd("POST", "/api/basingse/admin/poll-create", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "poll-create"); });
routerAdd("POST", "/api/basingse/admin/poll-visibility", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "poll-visibility"); });
routerAdd("POST", "/api/basingse/admin/change-password", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "change-password"); });
routerAdd("POST", "/api/basingse/admin/users", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "users"); });
routerAdd("POST", "/api/basingse/admin/player-update", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "player-update"); });
routerAdd("POST", "/api/basingse/admin/chat-list", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "chat-list"); });
routerAdd("POST", "/api/basingse/admin/chat-delete", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "chat-delete"); });
routerAdd("POST", "/api/basingse/admin/system-message", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "system-message"); });
routerAdd("POST", "/api/basingse/admin/ban", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "ban"); });
routerAdd("POST", "/api/basingse/admin/restart", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "restart"); });
routerAdd("POST", "/api/basingse/admin/restart-cancel", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "restart-cancel"); });
routerAdd("POST", "/api/basingse/admin/world-list", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "world-list"); });
routerAdd("POST", "/api/basingse/admin/world-command", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "world-command"); });
routerAdd("POST", "/api/basingse/admin/player-accelerate", function (e) { return require(__hooks + "/admin_server_utils.js").processAdminRequest(e, "player-accelerate"); });

var BAN_PRICES = {
  1: 9000,
  5: 15000,
  30: 25000,
  60: 45000,
  1440: 100000,
};

function decodeUtf8Bytes(raw) {
  if (!raw) return "";
  if (typeof raw === "string") return raw;
  var out = "";
  var i = 0;
  var len = raw.length;
  while (i < len) {
    var c = raw[i++] & 0xff;
    if ((c & 0x80) === 0) {
      out += String.fromCharCode(c);
    } else if ((c & 0xe0) === 0xc0) {
      if (i < len) {
        var c2 = raw[i++] & 0xff;
        out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
      }
    } else if ((c & 0xf0) === 0xe0) {
      if (i + 1 < len) {
        var c2 = raw[i++] & 0xff;
        var c3 = raw[i++] & 0xff;
        out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
      }
    } else if ((c & 0xf8) === 0xf0) {
      if (i + 2 < len) {
        var c2 = raw[i++] & 0xff;
        var c3 = raw[i++] & 0xff;
        var c4 = raw[i++] & 0xff;
        var cp = (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
    } else {
      out += String.fromCharCode(c);
    }
  }
  return out;
}

function parseDataField(record) {
  var raw = record.getString("data") || record.get("data");
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  var str = Array.isArray(raw) ? decodeUtf8Bytes(raw) : (typeof raw === "string" ? raw : "");
  if (!str) return {};
  try {
    var parsed = JSON.parse(str);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch (error) {
    console.log("[parseDataField] decode failed:", String(error));
  }
  return {};
}

function setDataField(record, obj) {
  record.set("data", JSON.stringify(obj));
}

function parseInventoryField(record) {
  var raw = record.get("inventory");
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  var str = Array.isArray(raw) ? decodeUtf8Bytes(raw) : (typeof raw === "string" ? raw : "");
  if (!str) return {};
  try {
    var parsed = JSON.parse(str);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch (_) {}
  return {};
}

function finitePositive(value) {
  var n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

routerAdd(
  "POST",
  "/api/game/ban-player",
  function (e) {
    var BAN_PRICES = {
      1: 9000,
      5: 15000,
      30: 25000,
      60: 45000,
      1440: 100000,
    };

    var decodeUtf8Bytes = function (raw) {
      if (!raw) return "";
      if (typeof raw === "string") return raw;
      var out = "";
      var i = 0;
      var len = raw.length;
      while (i < len) {
        var c = raw[i++] & 0xff;
        if ((c & 0x80) === 0) {
          out += String.fromCharCode(c);
        } else if ((c & 0xe0) === 0xc0) {
          if (i < len) {
            var c2 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
          }
        } else if ((c & 0xf0) === 0xe0) {
          if (i + 1 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
          }
        } else if ((c & 0xf8) === 0xf0) {
          if (i + 2 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            var c4 = raw[i++] & 0xff;
            var cp = (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
          }
        } else {
          out += String.fromCharCode(c);
        }
      }
      return out;
    };

    var parseDataField = function (record) {
      var raw = record.getString("data") || record.get("data");
      if (!raw) return {};
      if (typeof raw === "object" && !Array.isArray(raw)) return raw;
      var str = Array.isArray(raw) ? decodeUtf8Bytes(raw) : (typeof raw === "string" ? raw : "");
      if (!str) return {};
      try {
        var parsed = JSON.parse(str);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch (error) {
        console.log("[ban-player:parseDataField] decode failed:", String(error));
      }
      return {};
    };

    var setDataField = function (record, obj) {
      record.set("data", JSON.stringify(obj));
    };

    var finitePositive = function (value) {
      var n = Number(value);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };

    var payload = new DynamicModel({
      targetUserId: "",
      durationMinutes: 0,
    });

    try {
      try { e.bindBody(payload); } catch (err) {
        throw new Error("INVALID_REQUEST_BODY: " + String(err));
      }

      var authRecord = e.auth;
      if (!authRecord) {
        return e.json(401, { success: false, error: "AUTH_REQUIRED" });
      }
      var issuerId = authRecord.id;

      var targetId = (payload.targetUserId || "").trim();
      var duration = Number(payload.durationMinutes) || 0;

      console.log("[ban-player] request", JSON.stringify({
        issuerId: issuerId,
        targetId: targetId ? targetId.substring(0, 8) + "..." : "",
        duration: duration,
      }));

      if (!targetId) {
        return e.json(400, { success: false, error: "MISSING_TARGET" });
      }
      if (targetId === issuerId) {
        return e.json(400, { success: false, error: "CANNOT_BAN_SELF" });
      }

      console.log("[ban-player] before price lookup", JSON.stringify({
        duration: duration,
        pricesType: typeof BAN_PRICES,
        priceKeys: typeof BAN_PRICES === "object" ? Object.keys(BAN_PRICES).join(",") : "N/A",
      }));

      var cost = BAN_PRICES && BAN_PRICES[duration] ? BAN_PRICES[duration] : 0;

      console.log("[ban-player] after price lookup", JSON.stringify({
        duration: duration,
        cost: cost,
      }));

      if (!cost) {
        return e.json(400, { success: false, error: "INVALID_DURATION" });
      }

      var result = null;
      var resolvedIssuerGold = 0;
      var resolvedCost = cost;

      $app.runInTransaction(function (txApp) {
        console.log("[ban-player] transaction started");

        var issuerRecord = txApp.findRecordById("users", issuerId);
        console.log("[ban-player] issuer found:", !!issuerRecord);

        var targetRecord = txApp.findRecordById("users", targetId);
        console.log("[ban-player] target found:", !!targetRecord);

        var issuerData = parseDataField(issuerRecord);
        var targetData = parseDataField(targetRecord);

        console.log("[ban-player] parsed issuerData", JSON.stringify({
          type: typeof issuerData,
          isArray: Array.isArray(issuerData),
          keys: Object.keys(issuerData || {}),
          value: issuerData
        }));

        console.log("[ban-player] parsed targetData", JSON.stringify({
          type: typeof targetData,
          isArray: Array.isArray(targetData),
          keys: Object.keys(targetData || {}),
          banEndTime: targetData && targetData.banEndTime,
          value: targetData
        }));

        var issuerGold = Number(issuerRecord.get("gold") || issuerData.gold || 0);

        console.log("[ban-player] issuer data", JSON.stringify({
          topGold: issuerRecord.get("gold"),
          dataGold: issuerData.gold,
          resolvedGold: issuerGold,
        }));

        console.log("[ban-player] resolved", JSON.stringify({
          issuerGold: issuerGold,
          cost: cost,
          targetFound: !!targetRecord,
        }));

        resolvedIssuerGold = issuerGold;

        if (issuerGold < cost) {
          throw new Error("INSUFFICIENT_GOLD|" + cost + "|" + issuerGold);
        }

        // Normalize data to objects if they are arrays
        if (Array.isArray(targetData)) {
          targetData = {};
        }
        if (Array.isArray(issuerData)) {
          issuerData = {};
        }

        console.log("[ban-player] target data before ban", JSON.stringify(targetData));

        console.log("[ban-player] target ban sources", JSON.stringify({
          topLevel: targetRecord.get("banEndTime"),
          dataBanEndTime: targetData && targetData.banEndTime,
          firstItemBanEndTime: targetData && targetData[0] && targetData[0].banEndTime
        }));

        var existingTargetBanEnd = Math.max(
          finitePositive(targetRecord.get("banEndTime")) || 0,
          finitePositive(targetData.banEndTime) || 0
        );
        var now = Date.now();
        var newBanEndTime = Math.max(existingTargetBanEnd, now) + duration * 60 * 1000;

        console.log("[ban-player] ban calc", JSON.stringify({
          existingBanEnd: existingTargetBanEnd,
          now: now,
          newBanEndTime: newBanEndTime,
        }));

        // Write gold to top-level field (authoritative)
        issuerRecord.set("gold", issuerGold - cost);
        // Also sync to data for consistency with client
        issuerData.gold = issuerGold - cost;

        // Authoritative ban storage: save to top-level schema column AND data.json
        targetRecord.set("banEndTime", newBanEndTime);
        targetData.banEndTime = newBanEndTime;

        console.log("[ban-player] target data after assign (before save)", JSON.stringify(targetData));

        setDataField(issuerRecord, issuerData);
        setDataField(targetRecord, targetData);

        console.log("[ban-player] saving records");
        txApp.save(issuerRecord);
        txApp.save(targetRecord);

        var reloadedTarget = txApp.findRecordById("users", targetId);
        var reloadedData = parseDataField(reloadedTarget);

        console.log("[ban-player] persisted target data (after save + reload)", JSON.stringify(reloadedData));

        result = {
          success: true,
          targetUserId: targetId,
          durationMinutes: duration,
          cost: cost,
          banEndTime: newBanEndTime,
          issuerGold: issuerGold - cost,
        };
      });

      console.log("[ban-player] success", JSON.stringify(result));
      return e.json(200, result);

    } catch (err) {
      var detail = String(err);

      if (detail.indexOf("INSUFFICIENT_GOLD") !== -1) {
        var parts = detail.split("|");
        return e.json(409, {
          success: false,
          error: "INSUFFICIENT_GOLD",
          required: Number(parts[1]) || resolvedCost,
          available: Number(parts[2]) || resolvedIssuerGold,
        });
      }

      console.log("[ban-player] FAILED:", detail);
      console.log("[ban-player] stack:", (err && err.stack) ? String(err.stack) : "no stack");
      return e.json(500, {
        success: false,
        error: "INTERNAL_ERROR",
        detail: detail.substring(0, 200),
      });
    }
  },
);

// ─── Curse player (turn into animal) ────────────────────────────────────────
// The users collection update rule only allows self-updates ("id = @request.auth.id"),
// so the client cannot write another player's record directly. This endpoint performs
// the write with elevated (hook) privileges and uses the server-side price table.
routerAdd(
  "POST",
  "/api/game/curse-player",
  function (e) {
    // Server-authoritative options (mirrors src/game/ui/actionOptions.ts CURSE_OPTIONS)
    var CURSE_OPTIONS = [
      { durationMinutes: 1, cost: 4000, prefix: "(ква-ква-ква)", animalName: "Жаба" },
      { durationMinutes: 2, cost: 8000, prefix: "(му-му-му)", animalName: "Корова" },
      { durationMinutes: 3, cost: 12000, prefix: "(гаф-гаф)", animalName: "Собака" },
      { durationMinutes: 4, cost: 16000, prefix: "(хрю-хрю)", animalName: "Свинья" },
      { durationMinutes: 5, cost: 20000, prefix: "(бе-бе-бе)", animalName: "Барашек" },
    ];

    var decodeUtf8Bytes = function (raw) {
      if (!raw) return "";
      if (typeof raw === "string") return raw;
      var out = "";
      var i = 0;
      var len = raw.length;
      while (i < len) {
        var c = raw[i++] & 0xff;
        if ((c & 0x80) === 0) {
          out += String.fromCharCode(c);
        } else if ((c & 0xe0) === 0xc0) {
          if (i < len) {
            var c2 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
          }
        } else if ((c & 0xf0) === 0xe0) {
          if (i + 1 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
          }
        } else if ((c & 0xf8) === 0xf0) {
          if (i + 2 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            var c4 = raw[i++] & 0xff;
            var cp = (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
          }
        } else {
          out += String.fromCharCode(c);
        }
      }
      return out;
    };

    var parseDataField = function (record) {
      var raw = record.getString("data") || record.get("data");
      if (!raw) return {};
      if (typeof raw === "object" && !Array.isArray(raw)) return raw;
      var str = Array.isArray(raw) ? decodeUtf8Bytes(raw) : (typeof raw === "string" ? raw : "");
      if (!str) return {};
      try {
        var parsed = JSON.parse(str);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch (error) {
        console.log("[curse-player:parseDataField] decode failed:", String(error));
      }
      return {};
    };

    var setDataField = function (record, obj) {
      record.set("data", JSON.stringify(obj));
    };

    try {
      var body = e.requestInfo().body || {};
      var targetId = String(body.targetUserId || "").trim();
      var duration = Number(body.durationMinutes) || 0;

      var authRecord = null;
      try {
        var _h = e.requestInfo().headers;
        var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
        if (_token) authRecord = $app.findAuthRecordByToken(_token);
      } catch (_e) { authRecord = null; }
      if (!authRecord) {
        return e.json(401, { success: false, error: "AUTH_REQUIRED" });
      }
      var issuerId = authRecord.id;

      if (!targetId) {
        return e.json(400, { success: false, error: "MISSING_TARGET" });
      }

      var option = null;
      for (var i = 0; i < CURSE_OPTIONS.length; i++) {
        if (CURSE_OPTIONS[i].durationMinutes === duration) option = CURSE_OPTIONS[i];
      }
      if (!option) {
        return e.json(400, { success: false, error: "INVALID_DURATION" });
      }

      var result = null;

      $app.runInTransaction(function (txApp) {
        var issuerRecord = txApp.findRecordById("users", issuerId);
        var targetRecord = txApp.findRecordById("users", targetId);

        var issuerGold = Number(issuerRecord.get("gold") || 0);
        if (issuerGold < option.cost) {
          throw new Error("INSUFFICIENT_GOLD|" + option.cost + "|" + issuerGold);
        }

        var issuerData = parseDataField(issuerRecord);
        if (Array.isArray(issuerData)) issuerData = {};
        var targetData = parseDataField(targetRecord);
        if (Array.isArray(targetData)) targetData = {};

        var now = Date.now();
        var activeCurse = {
          prefix: option.prefix,
          animalName: option.animalName,
          endTime: now + option.durationMinutes * 60 * 1000,
        };

        issuerRecord.set("gold", issuerGold - option.cost);
        issuerData.gold = issuerGold - option.cost;
        setDataField(issuerRecord, issuerData);

        targetData.activeCurse = activeCurse;
        setDataField(targetRecord, targetData);

        txApp.save(issuerRecord);
        txApp.save(targetRecord);

        result = {
          success: true,
          targetUserId: targetId,
          cost: option.cost,
          durationMinutes: option.durationMinutes,
          activeCurse: activeCurse,
          issuerGold: issuerGold - option.cost,
        };
      });

      return e.json(200, result);
    } catch (err) {
      var detail = String(err);
      if (detail.indexOf("INSUFFICIENT_GOLD") !== -1) {
        var parts = detail.split("|");
        return e.json(409, {
          success: false,
          error: "INSUFFICIENT_GOLD",
          required: Number(parts[1]) || 0,
          available: Number(parts[2]) || 0,
        });
      }
      if (detail.indexOf("sql: no rows in result set") !== -1 || detail.indexOf("not found") !== -1) {
        return e.json(404, { success: false, error: "TARGET_NOT_FOUND" });
      }
      console.log("[curse-player] FAILED:", detail);
      return e.json(500, { success: false, error: "INTERNAL_ERROR", detail: detail.substring(0, 200) });
    }
  }
);

// ─── Punish player (glory penalty for rubies) ───────────────────────────────
// Same rule constraint as curse-player: writes the TARGET player's glory with
// hook privileges and deducts rubies from the issuer using the server-side table.
routerAdd(
  "POST",
  "/api/game/punish-player",
  function (e) {
    // Server-authoritative options (mirrors src/game/ui/actionOptions.ts PUNISHMENT_OPTIONS)
    var PUNISHMENT_OPTIONS = [
      { cost: 1, gloryPenalty: 500 },
      { cost: 2, gloryPenalty: 1000 },
      { cost: 3, gloryPenalty: 2400 },
      { cost: 4, gloryPenalty: 5500 },
      { cost: 5, gloryPenalty: 9000 },
    ];

    var decodeUtf8Bytes = function (raw) {
      if (!raw) return "";
      if (typeof raw === "string") return raw;
      var out = "";
      var i = 0;
      var len = raw.length;
      while (i < len) {
        var c = raw[i++] & 0xff;
        if ((c & 0x80) === 0) {
          out += String.fromCharCode(c);
        } else if ((c & 0xe0) === 0xc0) {
          if (i < len) {
            var c2 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
          }
        } else if ((c & 0xf0) === 0xe0) {
          if (i + 1 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
          }
        } else if ((c & 0xf8) === 0xf0) {
          if (i + 2 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            var c4 = raw[i++] & 0xff;
            var cp = (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
          }
        } else {
          out += String.fromCharCode(c);
        }
      }
      return out;
    };

    var parseDataField = function (record) {
      var raw = record.get("data");
      if (!raw) return {};
      if (typeof raw === "object" && !Array.isArray(raw)) return raw;
      var str = Array.isArray(raw) ? decodeUtf8Bytes(raw) : (typeof raw === "string" ? raw : "");
      if (!str) return {};
      try {
        var parsed = JSON.parse(str);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch (error) {
        console.log("[punish-player:parseDataField] decode failed:", String(error));
      }
      return {};
    };

    var setDataField = function (record, obj) {
      record.set("data", JSON.stringify(obj));
    };

    try {
      var body = e.requestInfo().body || {};
      var targetId = String(body.targetUserId || "").trim();
      var cost = Number(body.cost) || 0;

      var authRecord = null;
      try {
        var _h = e.requestInfo().headers;
        var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
        if (_token) authRecord = $app.findAuthRecordByToken(_token);
      } catch (_e) { authRecord = null; }
      if (!authRecord) {
        return e.json(401, { success: false, error: "AUTH_REQUIRED" });
      }
      var issuerId = authRecord.id;

      if (!targetId) {
        return e.json(400, { success: false, error: "MISSING_TARGET" });
      }

      var option = null;
      for (var i = 0; i < PUNISHMENT_OPTIONS.length; i++) {
        if (PUNISHMENT_OPTIONS[i].cost === cost) option = PUNISHMENT_OPTIONS[i];
      }
      if (!option) {
        return e.json(400, { success: false, error: "INVALID_COST" });
      }

      var result = null;

      $app.runInTransaction(function (txApp) {
        var issuerRecord = txApp.findRecordById("users", issuerId);
        var targetRecord = txApp.findRecordById("users", targetId);

        var issuerRubies = Number(issuerRecord.get("rubies") || 0);
        if (issuerRubies < option.cost) {
          throw new Error("INSUFFICIENT_RUBIES|" + option.cost + "|" + issuerRubies);
        }

        var issuerData = parseDataField(issuerRecord);
        if (Array.isArray(issuerData)) issuerData = {};
        var targetData = parseDataField(targetRecord);
        if (Array.isArray(targetData)) targetData = {};

        // Queen privilege: once per day a glory penalty is fully absorbed by royal immunity.
        var royalUtils = require(__hooks + "/royal_server_utils.js");
        if (royalUtils.royalTryAbsorbGloryHit(txApp, targetRecord)) {
          // Immunity consumed: issuer still pays rubies.
          issuerRecord.set("rubies", issuerRubies - option.cost);
          issuerData.rubies = issuerRubies - option.cost;
          setDataField(issuerRecord, issuerData);
          txApp.save(issuerRecord);

          result = {
            success: true,
            targetUserId: targetId,
            cost: option.cost,
            gloryPenalty: 0,
            absorbedByQueenImmunity: true,
            targetGlory: Number(targetRecord.get("glory") || 0),
            issuerRubies: issuerRubies - option.cost,
          };
          return;
        }

        var targetGlory = Number(targetRecord.get("glory") || 0);
        var nextTargetGlory = Math.max(0, targetGlory - option.gloryPenalty);

        issuerRecord.set("rubies", issuerRubies - option.cost);
        issuerData.rubies = issuerRubies - option.cost;
        setDataField(issuerRecord, issuerData);

        targetRecord.set("glory", nextTargetGlory);
        targetData.glory = nextTargetGlory;
        setDataField(targetRecord, targetData);

        txApp.save(issuerRecord);
        txApp.save(targetRecord);

        result = {
          success: true,
          targetUserId: targetId,
          cost: option.cost,
          gloryPenalty: option.gloryPenalty,
          targetGlory: nextTargetGlory,
          issuerRubies: issuerRubies - option.cost,
        };
      });

      return e.json(200, result);
    } catch (err) {
      var detail = String(err);
      if (detail.indexOf("INSUFFICIENT_RUBIES") !== -1) {
        var parts = detail.split("|");
        return e.json(409, {
          success: false,
          error: "INSUFFICIENT_RUBIES",
          required: Number(parts[1]) || 0,
          available: Number(parts[2]) || 0,
        });
      }
      if (detail.indexOf("sql: no rows in result set") !== -1 || detail.indexOf("not found") !== -1) {
        return e.json(404, { success: false, error: "TARGET_NOT_FOUND" });
      }
      console.log("[punish-player] FAILED:", detail);
      return e.json(500, { success: false, error: "INTERNAL_ERROR", detail: detail.substring(0, 200) });
    }
  }
);

routerAdd(
  "POST",
  "/api/game/reputation-action",
  function (e) {
    var RECOMMENDATION_ID = 10032;
    var MAX_REPUTATION = 950;

    var decodeUtf8Bytes = function (raw) {
      if (!raw) return "";
      if (typeof raw === "string") return raw;
      var out = "";
      var i = 0;
      var len = raw.length;
      while (i < len) {
        var c = raw[i++] & 0xff;
        if ((c & 0x80) === 0) {
          out += String.fromCharCode(c);
        } else if ((c & 0xe0) === 0xc0) {
          if (i < len) {
            var c2 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
          }
        } else if ((c & 0xf0) === 0xe0) {
          if (i + 1 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
          }
        } else if ((c & 0xf8) === 0xf0) {
          if (i + 2 < len) {
            var c2 = raw[i++] & 0xff;
            var c3 = raw[i++] & 0xff;
            var c4 = raw[i++] & 0xff;
            var cp = (((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)) - 0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
          }
        } else {
          out += String.fromCharCode(c);
        }
      }
      return out;
    };

    var parseInventoryField = function (record) {
      var raw = record.get("inventory");
      if (!raw) return {};
      if (typeof raw === "object" && !Array.isArray(raw)) return raw;
      var str = Array.isArray(raw) ? decodeUtf8Bytes(raw) : (typeof raw === "string" ? raw : "");
      if (!str) return {};
      try {
        var parsed = JSON.parse(str);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch (_) {}
      return {};
    };

    var authRecord = e.auth;
    if (!authRecord) {
      try {
        var _h = e.requestInfo().headers;
        var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
        if (_token) authRecord = $app.findAuthRecordByToken(_token);
      } catch (_e) { authRecord = null; }
    }

    if (!authRecord) {
      return e.json(401, { success: false, error: "AUTH_REQUIRED" });
    }

    var _body = {};
    try {
      _body = e.requestInfo().body || {};
    } catch (err) {
      return e.json(400, { success: false, error: "INVALID_REQUEST_BODY" });
    }

    var issuerId = authRecord.id;
    var targetId = String(_body.targetUserId || "").trim();
    var action = String(_body.action || "praise").trim().toLowerCase();
    if (action !== "praise" && action !== "complain") {
      action = "praise";
    }

    if (!targetId) {
      return e.json(400, { success: false, error: "MISSING_TARGET" });
    }

    var issuerEmail = String(authRecord.get("email") || "");
    var isAdmin = issuerEmail === "fabiosluco@gmail.com";
    if (targetId === issuerId && !isAdmin) {
      return e.json(400, { success: false, error: "CANNOT_PRAISE_SELF" });
    }

    var result = null;

    try {
      $app.runInTransaction(function (txApp) {
        var issuerRecord = txApp.findRecordById("users", issuerId);
        if (!issuerRecord) {
          throw new Error("ISSUER_NOT_FOUND");
        }

        var targetRecord = null;
        try {
          targetRecord = txApp.findRecordById("users", targetId);
        } catch (_) {}
        if (!targetRecord) {
          try {
            var list = txApp.findRecordsByFilter("users", "id = '" + targetId + "' || gameId = '" + targetId + "'", "-created", 1);
            if (list && list.length > 0) {
              targetRecord = list[0];
            }
          } catch (_) {}
        }
        if (!targetRecord) {
          throw new Error("TARGET_NOT_FOUND");
        }

        if (targetRecord.id === issuerId && !isAdmin) {
          throw new Error("CANNOT_PRAISE_SELF");
        }

        var inv = parseInventoryField(issuerRecord);
        var recKey = String(RECOMMENDATION_ID);
        var recCount = Number(inv[RECOMMENDATION_ID] !== undefined ? inv[RECOMMENDATION_ID] : (inv[recKey] || 0));

        if (recCount < 1 && !isAdmin) {
          throw new Error("INSUFFICIENT_RECOMMENDATIONS");
        }

        if (!isAdmin) {
          var remainingRecs = Math.max(0, recCount - 1);
          inv[RECOMMENDATION_ID] = remainingRecs;
          inv[recKey] = remainingRecs;
          issuerRecord.set("inventory", JSON.stringify(inv));
          txApp.save(issuerRecord);
        }

        var currentRep = Number(targetRecord.get("reputation") || 0);
        var delta = action === "complain" ? -1 : 1;
        var newRep = currentRep + delta;
        if (newRep < 0) newRep = 0;
        if (newRep > MAX_REPUTATION) newRep = MAX_REPUTATION;

        targetRecord.set("reputation", newRep);
        txApp.save(targetRecord);

        result = {
          success: true,
          action: action,
          targetUserId: targetRecord.id,
          targetName: targetRecord.get("name") || "Игрок",
          targetReputation: newRep,
          issuerRecommendations: !isAdmin ? (inv[RECOMMENDATION_ID] || 0) : recCount,
        };
      });

      console.log("[reputation-action] success:", JSON.stringify(result));
      return e.json(200, result);
    } catch (err) {
      var detail = String(err);
      console.log("[reputation-action] failed:", detail);

      if (detail.indexOf("INSUFFICIENT_RECOMMENDATIONS") !== -1) {
        return e.json(400, { success: false, error: "INSUFFICIENT_RECOMMENDATIONS" });
      }
      if (detail.indexOf("CANNOT_PRAISE_SELF") !== -1) {
        return e.json(400, { success: false, error: "CANNOT_PRAISE_SELF" });
      }
      if (detail.indexOf("TARGET_NOT_FOUND") !== -1) {
        return e.json(404, { success: false, error: "TARGET_NOT_FOUND" });
      }
      return e.json(500, { success: false, error: "INTERNAL_ERROR", detail: detail.substring(0, 200) });
    }
  }
);

// --- BasingSe Telegram Link & Daily Reward API ---
// 2026-11 security pass: all mutating Telegram routes now require
// authentication. Two access paths:
//   1. Backend/bot path  — "X-Internal-Secret" header matching the
//      TELEGRAM_LINK_SECRET env var (shared secret, never exposed to browsers).
//   2. Mini App path     — Bearer auth token + freshly signed Telegram
//      initData (HMAC-validated server-side); linking is forced to the
//      authenticated player's own account.
// Everything else is rejected with 401 and security-logged.

routerAdd(
  "POST",
  "/api/basingse/telegram-link",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    if (!secUtils.checkRateLimit("tg-link:" + secUtils.requestKey(e), 15)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/telegram-link" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var _body = e.requestInfo().body || {};
    var authRecord = secUtils.resolveAuthRecord(e);
    var hasInternal = secUtils.verifyInternalSecret(e);

    var userId = String(_body.userId || "");
    var telegramId = String(_body.telegramId || "");
    var telegramUsername = String(_body.telegramUsername || "");

    if (!hasInternal) {
      // Mini App path: proof of Telegram identity must be freshly signed initData
      // tied to the authenticated player. Anything else is rejected.
      var tgUser = null;
      var botToken = secUtils.getTelegramBotToken();
      var initData = String(_body.initData || "");
      if (authRecord && botToken && initData) {
        var v = secUtils.validateTelegramInitData(initData, botToken, 86400);
        if (v.ok) tgUser = v.user;
      }
      if (!authRecord || !tgUser) {
        secUtils.securityLog("rejected", {
          route: "/api/basingse/telegram-link",
          reason: tgUser ? "NO_AUTH" : "BAD_OR_MISSING_INITDATA",
          hasAuth: !!authRecord
        });
        return e.json(401, {
          success: false,
          error: "UNAUTHORIZED",
          message: "Требуется авторизация (Bearer-токен и подписанный Telegram initData) или внутренний секрет"
        });
      }
      // Force the link onto the authenticated player's own record with the
      // initData-verified Telegram identity — never trust body-supplied ids here.
      userId = authRecord.id;
      telegramId = String(tgUser.id || "");
      telegramUsername = String(tgUser.username || tgUser.first_name || "");
    }

    if (!secUtils.isValidTelegramId(telegramId)) {
      return e.json(400, { success: false, error: "INVALID_TELEGRAM_ID", message: "Некорректный telegramId" });
    }

    var result = dailyUtils.linkTelegram($app, userId, telegramId, telegramUsername);
    return e.json(result.status, result.body);
  }
);

routerAdd(
  "POST",
  "/api/basingse/telegram-status",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    if (!secUtils.checkRateLimit("tg-status:" + secUtils.requestKey(e), 15)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/telegram-status" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var authRecord = secUtils.resolveAuthRecord(e);
    var hasInternal = secUtils.verifyInternalSecret(e);
    if (!authRecord && !hasInternal) {
      secUtils.securityLog("rejected", { route: "/api/basingse/telegram-status", reason: "NO_AUTH_OR_SECRET" });
      return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Требуется авторизация или внутренний секрет" });
    }

    var _body = e.requestInfo().body || {};
    var result = dailyUtils.getTelegramStatus($app, _body.telegramId);
    return e.json(result.status, result.body);
  }
);

routerAdd(
  "POST",
  "/api/basingse/claim-daily-reward",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    var authRecord = secUtils.resolveAuthRecord(e);
    if (!authRecord) {
      secUtils.securityLog("rejected", { route: "/api/basingse/claim-daily-reward", reason: "NO_AUTH" });
      return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
    }

    if (!secUtils.checkRateLimit("daily:" + authRecord.id, 6)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/claim-daily-reward", userId: authRecord.id });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    // 2026-11 security pass: the body-supplied fallback userId was removed —
    // rewards can only ever be claimed for the token's own account, and the
    // read-check-save sequence now runs inside a transaction so concurrent
    // claims cannot double-apply the reward.
    var result = null;
    $app.runInTransaction(function (txApp) {
      result = dailyUtils.claimDailyReward(txApp, authRecord);
    });
    return e.json(result.status, result.body);
  }
);

routerAdd(
  "POST",
  "/api/basingse/validate-promo",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    // Stays unauthenticated by design: it is called during registration, before
    // the player has a session. It is read-only — rate limited to slow down
    // promo-code enumeration.
    if (!secUtils.checkRateLimit("promo:" + secUtils.requestKey(e), 30)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/validate-promo" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var _body = e.requestInfo().body || {};
    var result = dailyUtils.validatePromoCode($app, _body.promoCode, _body.currentName);
    return e.json(result.status, result.body);
  }
);

routerAdd(
  "POST",
  "/api/basingse/complete-referral-tutorial",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    var authRecord = secUtils.resolveAuthRecord(e);
    if (!authRecord) {
      secUtils.securityLog("rejected", { route: "/api/basingse/complete-referral-tutorial", reason: "NO_AUTH" });
      return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
    }

    if (!secUtils.checkRateLimit("referral:" + authRecord.id, 10)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/complete-referral-tutorial", userId: authRecord.id });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    // 2026-11 security pass: the tutorial completion (and referrer payout) is
    // attributed to the authenticated player only — the body userId is ignored.
    var result = dailyUtils.processReferralTutorialCompleted($app, authRecord.id);
    return e.json(result.status, result.body);
  }
);

routerAdd(
  "GET",
  "/api/basingse/my-referrals",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    var authRecord = secUtils.resolveAuthRecord(e);
    if (!authRecord) {
      return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
    }

    if (!secUtils.checkRateLimit("myref:" + authRecord.id, 30)) {
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var result = dailyUtils.getMyReferrals($app, authRecord.id);
    return e.json(result.status, result.body);
  }
);

routerAdd(
  "POST",
  "/api/basingse/clan/invite",
  function (e) {
    var dailyUtils = require(__hooks + "/daily_reward_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");

    var authRecord = secUtils.resolveAuthRecord(e);
    if (!authRecord) {
      return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
    }
    if (!secUtils.checkRateLimit("claninvite:" + authRecord.id, 20)) {
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много приглашений, попробуйте позже" });
    }

    var body = e.requestInfo().body || {};
    var targetUserId = String(body.targetUserId || "").trim();
    if (!targetUserId || targetUserId === authRecord.id) {
      return e.json(400, { success: false, error: "INVALID_TARGET", message: "Некорректный получатель" });
    }

    var inviterData = dailyUtils.parseUserData(authRecord);
    var clanId = inviterData.clanId != null ? String(inviterData.clanId) : String(authRecord.get("clanId") || "");
    if (!clanId || clanId === "0" || clanId === "null") {
      try {
        var ownClanByLeader = $app.findFirstRecordByFilter("clans", "leaderId = {:uid}", { uid: authRecord.id });
        if (ownClanByLeader) {
          clanId = String(ownClanByLeader.get("docId") || ownClanByLeader.id);
        }
      } catch (_e) {}
    }
    if (!clanId || clanId === "0" || clanId === "null") {
      return e.json(400, { success: false, error: "NO_CLAN", message: "Вы не состоите в клане" });
    }

    var clanRecord = null;
    try {
      clanRecord = $app.findRecordById("clans", clanId);
    } catch (_e) { clanRecord = null; }
    if (!clanRecord) {
      try {
        clanRecord = $app.findFirstRecordByFilter("clans", "docId = {:cid}", { cid: clanId });
      } catch (_e) { clanRecord = null; }
    }
    if (!clanRecord) {
      try {
        clanRecord = $app.findFirstRecordByFilter("clans", "leaderId = {:uid}", { uid: authRecord.id });
      } catch (_e) { clanRecord = null; }
    }
    if (!clanRecord) {
      try {
        var allClans = $app.findRecordsByFilter("clans", "id != ''", "", 500, 0) || [];
        for (var ci = 0; ci < allClans.length; ci++) {
          var cr = allClans[ci];
          var cd = dailyUtils.parseUserData(cr);
          if (String(cr.id) === clanId || String(cr.get("docId") || "") === clanId || String(cd.id || "") === clanId) {
            clanRecord = cr;
            break;
          }
        }
      } catch (_e) {}
    }
    if (!clanRecord) {
      return e.json(404, { success: false, error: "CLAN_NOT_FOUND", message: "Клан не найден" });
    }

    var clanData = dailyUtils.parseUserData(clanRecord);
    var resolvedClanId = String(clanRecord.get("gameId") || clanData.id || clanRecord.get("docId") || clanRecord.id);
    var leaderId = String(clanRecord.get("leaderId") || clanRecord.get("leaderUid") || clanData.leaderId || clanData.leaderUid || "");
    var clanPolicy = require(__hooks + '/clan_roles_utils.cjs');
    var canInvite = clanPolicy.allowed(clanData, leaderId, authRecord.id, 'invite',
      Number(inviterData.rank || authRecord.get('rank') || 0), inviterData.clanPermissions,
      Number(authRecord.get('level') || inviterData.level || 1));
    if (!canInvite) {
      return e.json(403, { success: false, error: "FORBIDDEN", message: "У вас нет прав на приглашение в клан" });
    }

    var targetRecord = null;
    try {
      targetRecord = $app.findRecordById("users", targetUserId);
    } catch (_e) { targetRecord = null; }
    if (!targetRecord) {
      return e.json(404, { success: false, error: "TARGET_NOT_FOUND", message: "Игрок не найден" });
    }

    var targetData = dailyUtils.parseUserData(targetRecord);
    if (Number(targetRecord.get('level') || targetData.level || 1) < Number(clanData.joinMinLevel || 1)) {
      return e.json(403, { success: false, error: 'CLAN_LEVEL_REQUIRED', message: 'Недостаточный уровень для вступления в клан' });
    }
    var targetClanId = targetData.clanId != null ? String(targetData.clanId) : String(targetRecord.get("clanId") || "");
    if (targetClanId && targetClanId !== "0" && targetClanId !== "null" && targetClanId !== "undefined") {
      return e.json(400, { success: false, error: "ALREADY_IN_CLAN", message: "Человек уже в клане" });
    }

    var clanName = String(clanRecord.get("name") || clanData.name || ("Клан #" + resolvedClanId));
    var inviterName = String(authRecord.get("name") || inviterData.name || "Игрок");
    targetData.pendingClanInvite = {
      clanId: Number(resolvedClanId) || resolvedClanId,
      clanName: clanName,
      inviterId: authRecord.id,
      inviterName: inviterName,
      createdAt: Date.now()
    };
    dailyUtils.setUserData(targetRecord, targetData);
    $app.save(targetRecord);

    return e.json(200, {
      success: true,
      clanId: clanId,
      clanName: clanName,
      targetUserId: targetUserId
    });
  }
);

// --- BasingSe Achievements Stats & Join Order API ---

routerAdd(
  "GET",
  "/api/basingse/achievements-stats",
  function (e) {
    var secUtils = require(__hooks + "/security_utils.js");

    // Scans up to ~2000 user records per call — rate limit anonymous bulk reads.
    if (!secUtils.checkRateLimit("achstats:" + secUtils.requestKey(e), 10)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/achievements-stats" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var parseRecordData = function (record) {
      if (!record) return {};
      var raw = record.getString("data") || record.get("data");
      if (!raw) return {};
      if (Array.isArray(raw)) {
        try {
          var pb = JSON.parse(record.getString("data"));
          if (pb && typeof pb === "object" && !Array.isArray(pb)) return pb;
        } catch (_e) {}
      }
      if (typeof raw === "string") {
        try {
          var ps = JSON.parse(raw);
          if (ps && typeof ps === "object" && !Array.isArray(ps)) return ps;
        } catch (_e) {}
      }
      if (typeof raw === "object" && !Array.isArray(raw)) return raw;
      return {};
    };

    try {
      var records = [];
      try {
        records = $app.findRecordsByFilter("users", "1=1", "-created", 2000);
      } catch (_e) { records = []; }
      var totalUsers = Math.max(1, records.length);
      var counts = {};
      for (var i = 0; i < records.length; i++) {
        var uData = parseRecordData(records[i]);
        var achList = uData.achievements || [];
        if (Array.isArray(achList)) {
          for (var j = 0; j < achList.length; j++) {
            var aid = achList[j];
            counts[aid] = (counts[aid] || 0) + 1;
          }
        }
      }
      var percentages = {};
      for (var key in counts) {
        percentages[key] = Math.round((counts[key] / totalUsers) * 1000) / 10;
      }
      return e.json(200, {
        success: true,
        totalUsers: totalUsers,
        counts: counts,
        percentages: percentages
      });
    } catch (err) {
      return e.json(500, { success: false, error: String(err) });
    }
  }
);

routerAdd(
  "POST",
  "/api/basingse/player-order",
  function (e) {
    var secUtils = require(__hooks + "/security_utils.js");

    // 2026-11 security pass: this route writes joinNumber onto a user record,
    // so it now requires authentication (any logged-in player may look up any
    // profile's static number, matching the in-game profile UI).
    var authRecord = secUtils.resolveAuthRecord(e);
    if (!authRecord) {
      secUtils.securityLog("rejected", { route: "/api/basingse/player-order", reason: "NO_AUTH" });
      return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
    }

    if (!secUtils.checkRateLimit("order:" + authRecord.id, 20)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/player-order", userId: authRecord.id });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var parseRecordData = function (record) {
      if (!record) return {};
      var raw = record.getString("data") || record.get("data");
      if (!raw) return {};
      if (Array.isArray(raw)) {
        try {
          var pb = JSON.parse(record.getString("data"));
          if (pb && typeof pb === "object" && !Array.isArray(pb)) return pb;
        } catch (_e) {}
      }
      if (typeof raw === "string") {
        try {
          var ps = JSON.parse(raw);
          if (ps && typeof ps === "object" && !Array.isArray(ps)) return ps;
        } catch (_e) {}
      }
      if (typeof raw === "object" && !Array.isArray(raw)) return raw;
      return {};
    };

    try {
      var _body = e.requestInfo().body || {};
      var userId = _body.userId;
      if (!userId) return e.json(400, { success: false, error: "Missing userId" });
      var userRecord = null;
      try {
        userRecord = $app.findRecordById("users", userId);
      } catch (_e) { userRecord = null; }
      if (!userRecord) return e.json(404, { success: false, error: "User not found" });

      var uData = parseRecordData(userRecord);
      if (typeof uData.joinNumber === "number" && uData.joinNumber > 0) {
        return e.json(200, { success: true, joinNumber: uData.joinNumber });
      }
      var userCreated = userRecord.get("created");
      var olderRecords = [];
      try {
        olderRecords = $app.findRecordsByFilter("users", "created <= {:created}", "+created", 5000, 0, { created: userCreated });
      } catch (_e2) { olderRecords = []; }
      var joinNumber = olderRecords.length || 1;
      uData.joinNumber = joinNumber;
      userRecord.set("data", JSON.stringify(uData));
      try {
        $app.save(userRecord);
      } catch (_e3) {}
      return e.json(200, { success: true, joinNumber: joinNumber });
    } catch (err) {
      return e.json(500, { success: false, error: String(err) });
    }
  }
);

// ==============================================================================
//  🏰 Server-side Protection: Building Placement & Town Hall Uniqueness
// ==============================================================================

// Serialize multi-cell placement and inventory-gift consumption with insertion.
onRecordCreateRequest(function (e) {
  var bridges = require(__hooks + '/bridge_tiles.cjs');
  var buildingId = e.record.get("buildingId");
  var data = JSON.parse(e.record.getString("data") || "{}") || {};
  var fromGiftInventory = data.fromGiftInventory === true;
  if (!fromGiftInventory && (data.giftSenderName !== undefined || data.fromGiftInventory !== undefined)) {
    delete data.giftSenderName;
    delete data.fromGiftInventory;
    e.record.set("data", JSON.stringify(data));
  }
  if (!fromGiftInventory && !bridges.axis(buildingId) && !require(__hooks + '/airport_tiles.cjs').footprint(buildingId)) return e.next();
  var originalApp = e.app;
  try {
    return originalApp.runInTransaction(function (tx) {
      e.app = tx;
      if (fromGiftInventory) {
        if (!e.auth || e.auth.collection().name !== 'users' || String(e.record.get('ownerId')) !== e.auth.id) {
          throw new ForbiddenError('GIFT_PLACEMENT_FORBIDDEN');
        }
        var catalog = require(__hooks + '/gift_server_utils.js').GIFT_BUILDING_CATALOG;
        if (!Object.prototype.hasOwnProperty.call(catalog, String(buildingId))) throw new BadRequestError('INVALID_GIFT_BUILDING');
        var player = tx.findRecordById('users', e.auth.id);
        var account = JSON.parse(player.getString('data') || '{}') || {};
        var inventory = JSON.parse(player.getString('inventory') || '{}') || {};
        try {
          require(__hooks + '/gift_attribution.cjs').place(account, inventory, String(buildingId), data);
        } catch (err) {
          if (String(err.message) === 'GIFT_NOT_IN_INVENTORY') throw new ApiError(409, 'GIFT_NOT_IN_INVENTORY');
          throw err;
        }
        account.inventory = inventory;
        player.set('inventory', JSON.stringify(inventory));
        player.set('data', JSON.stringify(account));
        tx.save(player);
        e.record.set('data', JSON.stringify(data));
      }
      return e.next();
    });
  } finally {
    e.app = originalApp;
  }
}, "buildings");

onRecordUpdateRequest(function (e) {
  var body = e.requestInfo().body || {};
  if (body.data === undefined) return e.next();
  var rawNext = e.record.getString('data') || '';
  var rawPrev = e.record.original().getString('data') || '';
  if (rawNext.indexOf('gift') === -1 && rawPrev.indexOf('gift') === -1) {
    return e.next();
  }
  var next = JSON.parse(rawNext || '{}') || {};
  var previous = JSON.parse(rawPrev || '{}') || {};
  if (previous.giftSenderName !== undefined || next.giftSenderName !== undefined || next.fromGiftInventory !== undefined) {
    if (previous.giftSenderName) next.giftSenderName = previous.giftSenderName;
    else delete next.giftSenderName;
    delete next.fromGiftInventory;
    e.record.set('data', JSON.stringify(next));
  }
  return e.next();
}, 'buildings');

onRecordCreate(function (e) {
  var TOWN_HALL_IDS_LIST = [301, 306, 312, 331, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 360, 361, 371, 381, 413, 414, 452, 726, 752];

  var parseRecordData = function (record) {
    if (!record) return {};
    var raw = record.getString("data") || record.get("data");
    if (!raw) return {};
    if (Array.isArray(raw)) {
      try {
        var pb = JSON.parse(record.getString("data"));
        if (pb && typeof pb === "object" && !Array.isArray(pb)) return pb;
      } catch (_e) {}
    }
    if (typeof raw === "string") {
      try {
        var ps = JSON.parse(raw);
        if (ps && typeof ps === "object" && !Array.isArray(ps)) return ps;
      } catch (_e) {}
    }
    if (typeof raw === "object" && !Array.isArray(raw)) return raw;
    return {};
  };

  var bId = Number(e.record.get("buildingId") || 0);
  var ownerId = String(e.record.get("ownerId") || "");
  var x = Number(e.record.get("x"));
  var y = Number(e.record.get("y"));

  require(__hooks + '/airport_tiles.cjs').guard(e.app, e.record, parseRecordData);

  // 1. One Town Hall per player check
  if (ownerId && ownerId !== "-1" && ownerId !== "0" && ownerId !== "monster" && TOWN_HALL_IDS_LIST.indexOf(bId) !== -1) {
    var thFilter = "ownerId = {:ownerId} && (" + TOWN_HALL_IDS_LIST.map(function(id) { return "buildingId = '" + id + "'"; }).join(" || ") + ")";
    var existingTh = e.app.findRecordsByFilter("buildings", thFilter, "", 10, 0, { ownerId: ownerId });
    if (existingTh && existingTh.length > 0) {
      for (var i = 0; i < existingTh.length; i++) {
        if (existingTh[i].id !== e.record.id) {
          var thData = parseRecordData(existingTh[i]);
          var hp = thData.hp !== undefined ? Number(thData.hp) : 1;
          if (hp > 0 && !thData.isDestroying) {
            throw new BadRequestError("У игрока уже есть Главное здание!");
          }
        }
      }
    }
  }

  // 2. Prevent stacking: no two alive buildings on the exact same tile
  if (Number.isFinite(x) && Number.isFinite(y)) {
    var existingAtTile = e.app.findRecordsByFilter("buildings", "x = {:x} && y = {:y}", "", 0, 0, { x: x, y: y });
    var bridges = require(__hooks + '/bridge_tiles.cjs');
    var bridge = bridges.axis(bId);
    if (bridge && !bridges.canPlace(e.app, bId, x, y, existingAtTile, parseRecordData)) {
      if (bridges.railBridge(bId)) {
        throw new BadRequestError("Железнодорожный мост ставится на свободную клетку реки.");
      }
      var surface = bridges.pavedConnector(bId) ? "готовыми участками мостовой." : "готовыми дорогами.";
      var construction = bridges.crossing(bId) ? "Переезд ставится на прямые рельсы" : "Мост ставится на реку";
      throw new BadRequestError(bridges.crossing(bId) ? construction + " между двумя " + surface : "Мост ставится на свободную клетку реки.");
    }
    if (existingAtTile && existingAtTile.length > 0) {
      for (var j = 0; j < existingAtTile.length; j++) {
        if (existingAtTile[j].id !== e.record.id) {
          var bData = parseRecordData(existingAtTile[j]);
          var bHp = bData.hp !== undefined ? Number(bData.hp) : 1;
          if ((ownerId==="monster"||ownerId==="-1"||ownerId==="0") &&
              require(__hooks+"/owned_monster_tile_utils.js").ROAD_IDS.indexOf(Number(existingAtTile[j].get("buildingId")))>=0) {
            throw new BadRequestError("Дикие монстры не могут находиться на дороге!");
          }
          if (bHp > 0 && !bData.isDestroying) {
            if (bridge && bridges.base(bId, existingAtTile[j].get("buildingId"))) continue;
            if(require(__hooks + "/owned_monster_tile_utils.js").canShareOccupiedTile(bId,ownerId,existingAtTile[j].get("buildingId"),existingAtTile[j].get("ownerId"),false))continue;
            throw new BadRequestError("Клетка [" + x + ", " + y + "] уже занята другим зданием!");
          }
        }
      }
    }
  }

  e.next();
}, "buildings");

onRecordUpdate(function (e) {
  var ownerId = String(e.record.get("ownerId") || "");
  // Mobile wild monsters must obey server occupancy rules too.
  var incomingType=Number(e.record.get("buildingId"));
  if ((ownerId === "monster" || ownerId === "-1" || ownerId === "0") && !(incomingType>=70001&&incomingType<=70012)) {
    e.next();
    return;
  }

  // Fast path: skip query if position did not change (e.g. HP, production, combat updates)
  try {
    var orig = typeof e.record.original === "function" ? e.record.original() : null;
    if (orig && Number(orig.get("x")) === Number(e.record.get("x")) && Number(orig.get("y")) === Number(e.record.get("y"))) {
      e.next();
      return;
    }
  } catch (_origErr) {}

  var parseRecordData = function (record) {
    if (!record) return {};
    var raw = record.getString("data") || record.get("data");
    if (!raw) return {};
    if (Array.isArray(raw)) {
      try {
        var pb = JSON.parse(record.getString("data"));
        if (pb && typeof pb === "object" && !Array.isArray(pb)) return pb;
      } catch (_e) {}
    }
    if (typeof raw === "string") {
      try {
        var ps = JSON.parse(raw);
        if (ps && typeof ps === "object" && !Array.isArray(ps)) return ps;
      } catch (_e) {}
    }
    if (typeof raw === "object" && !Array.isArray(raw)) return raw;
    return {};
  };

  var x = Number(e.record.get("x"));
  var y = Number(e.record.get("y"));

  require(__hooks + '/airport_tiles.cjs').guard(e.app, e.record, parseRecordData);

  // Prevent moving a building onto an occupied tile
  if (Number.isFinite(x) && Number.isFinite(y)) {
    var existingAtTile = e.app.findRecordsByFilter("buildings", "x = {:x} && y = {:y}", "", 0, 0, { x: x, y: y });
    var bridges = require(__hooks + '/bridge_tiles.cjs');
    if (bridges.axis(incomingType)) throw new BadRequestError("Мост можно перестроить на другой клетке.");
    if (bridges.rail(incomingType) && orig && e.app.findRecordsByFilter("buildings",
      'x = {:x} && y = {:y} && (buildingId = "500093" || buildingId = "500094" || buildingId = "500097" || buildingId = "500098")',
      "",1,0,{x:orig.get("x"),y:orig.get("y")}).length) {
      throw new BadRequestError("Сначала уберите переезд, чтобы освободить рельсы.");
    }
    if (bridges.river(incomingType) && orig && e.app.findRecordsByFilter("buildings",
      'x = {:x} && y = {:y} && (buildingId = "500091" || buildingId = "500092" || buildingId = "500095" || buildingId = "500096" || buildingId = "500099" || buildingId = "500100" || buildingId = "5000826" || buildingId = "5000827" || buildingId = "5000828" || buildingId = "5000829" || buildingId = "5000830" || buildingId = "5000831")',
      "",1,0,{x:orig.get("x"),y:orig.get("y")}).length) {
      throw new BadRequestError("Сначала уберите мост, чтобы освободить речную клетку.");
    }
    var bridgeMove = bridges.monsterPolicy(e.app,e.record,orig,existingAtTile,parseRecordData);
    if (bridgeMove.badExit) throw new BadRequestError("С моста можно выйти только по его направлению.");
    if (existingAtTile && existingAtTile.length > 0) {
      for (var j = 0; j < existingAtTile.length; j++) {
        if (existingAtTile[j].id !== e.record.id) {
          var bData = parseRecordData(existingAtTile[j]);
          var bHp = bData.hp !== undefined ? Number(bData.hp) : 1;
          if ((ownerId==="monster"||ownerId==="-1"||ownerId==="0") &&
              require(__hooks+"/owned_monster_tile_utils.js").ROAD_IDS.indexOf(Number(existingAtTile[j].get("buildingId")))>=0) {
            throw new BadRequestError("Дикие монстры не могут находиться на дороге!");
          }
          if (bHp > 0 && !bData.isDestroying) {
            var occupiedId = existingAtTile[j].get("buildingId");
            if (bridgeMove.crossing && (bridges.river(occupiedId) || bridges.axis(occupiedId))) continue;
            if (bridgeMove.bank && bridges.road(occupiedId)) continue;
            if(require(__hooks + "/owned_monster_tile_utils.js").canShareOccupiedTile(e.record.get("buildingId"),ownerId,existingAtTile[j].get("buildingId"),existingAtTile[j].get("ownerId"),true))continue;
            throw new BadRequestError("Клетка [" + x + ", " + y + "] уже занята другим зданием!");
          }
        }
      }
    }
  }

  e.next();
}, "buildings");


// 2026-11 security pass: the unauthenticated "GET /api/dev-token" route was
// REMOVED here. It minted a valid auth token for any user id without any
// authentication — a full account-takeover backdoor. Use
// $app.findAuthRecordByToken-based routes or the PocketBase superuser API for
// tooling instead.

// ==============================================================================
//  🛡️ 2026-11 security pass: signup/login helpers replacing anonymous reads
// ==============================================================================
// Once the "users" collection list/view rules are tightened to authenticated
// users, the client can no longer (a) check nickname uniqueness during
// registration and (b) resolve a nickname to the auth identity for Cyrillic
// names. These two rate-limited routes provide exactly that functionality
// without exposing user records.

routerAdd(
  "POST",
  "/api/basingse/check-name",
  function (e) {
    var secUtils = require(__hooks + "/security_utils.js");

    if (!secUtils.checkRateLimit("check-name:" + secUtils.requestKey(e), 30)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/check-name" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var _body = e.requestInfo().body || {};
    var name = String(_body.name || "").trim();
    if (name.length < 3 || name.length > 150) {
      return e.json(200, { success: true, taken: false, valid: false });
    }
    // bind params ({:name}) are escaped by PocketBase — pass the raw value
    var existing = [];
    try {
      existing = $app.findRecordsByFilter("users", "name = {:name} || username = {:name}", "", 1, 0, { name: name });
    } catch (_err) { existing = []; }
    return e.json(200, { success: true, taken: existing && existing.length > 0 });
  }
);

routerAdd(
  "POST",
  "/api/basingse/resolve-identity",
  function (e) {
    var secUtils = require(__hooks + "/security_utils.js");

    if (!secUtils.checkRateLimit("resolve-id:" + secUtils.requestKey(e), 15)) {
      secUtils.securityLog("rate_limit", { route: "/api/basingse/resolve-identity" });
      return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, попробуйте позже" });
    }

    var _body = e.requestInfo().body || {};
    var identity = String(_body.identity || "").trim();
    if (!identity || identity.length > 150) {
      return e.json(200, { success: true, found: false });
    }
    // bind params ({:identity}) are escaped by PocketBase — pass the raw value
    var matched = [];
    try {
      matched = $app.findRecordsByFilter("users", "name = {:identity} || username = {:identity}", "", 1, 0, { identity: identity });
    } catch (_err) { matched = []; }
    if (matched && matched.length > 0) {
      var email = "";
      try { email = String(matched[0].email() || ""); } catch (_e1) {}
      if (!email) { try { email = String(matched[0].get("email") || ""); } catch (_e2) { email = ""; } }
      if (email) {
        return e.json(200, { success: true, found: true, email: email });
      }
    }
    return e.json(200, { success: true, found: false });
  }
);

// ==============================================================================
//  🛡️ Server-side Protection: users starting economy (2026-11 security pass)
// ==============================================================================
// Registration is a public create on the "users" collection (it has to be for
// sign-up). Without this hook a modified client could POST arbitrary starting
// gold / rubies / energy and mint free currency on account creation. The
// values below mirror the legacy legit signup payload in src/pocketbase.ts —
// no balance change, only enforcement.
onRecordCreate(function (e) {
  var START_GOLD = 100;
  var START_RUBIES = 10;
  var START_ENERGY = 500;

  var rec = e.record;
  var gold = Number(rec.get("gold") || 0);
  var rubies = Number(rec.get("rubies") || 0);
  var energy = Number(rec.get("energy") || 0);

  if (gold !== START_GOLD) {
    console.log("[SECURITY] users.create: forced starting gold", gold, "->", START_GOLD, "for", rec.get("name"));
    rec.set("gold", START_GOLD);
  }
  if (rubies !== START_RUBIES) {
    console.log("[SECURITY] users.create: forced starting rubies", rubies, "->", START_RUBIES, "for", rec.get("name"));
    rec.set("rubies", START_RUBIES);
  }
  if (energy !== START_ENERGY) {
    console.log("[SECURITY] users.create: forced starting energy", energy, "->", START_ENERGY, "for", rec.get("name"));
    rec.set("energy", START_ENERGY);
  }

  e.next();
}, "users");

// ==============================================================================
//  🛡️ Server-side Protection: users rubies anti-cheat / anti-exploit
// ==============================================================================
onRecordUpdateRequest(function (e) {
  try {
    var rec = e.record;
    var appInstance = e.app || $app;
    var existing = null;
    try {
      existing = appInstance.findRecordById("users", rec.id);
    } catch (_ex) {
      existing = null;
    }

    if (existing) {
      var oldRubies = Number(existing.get("rubies") || 0);
      var newRubies = Number(rec.get("rubies") || 0);

      var isSuperuser = false;
      try {
        if (typeof e.hasSuperuserAuth === "function") isSuperuser = e.hasSuperuserAuth();
      } catch (_s) {}

      if (!isSuperuser && newRubies > oldRubies) {
        console.log("[SECURITY] Blocked direct rubies increment for " + rec.get("name") + " (" + rec.id + "): " + oldRubies + " -> " + newRubies);
        rec.set("rubies", oldRubies);
        var raw = rec.get("data");
        try {
          var d = JSON.parse(typeof raw === "string" ? raw : JSON.stringify(raw));
          if (d && typeof d === "object" && typeof d.rubies !== "undefined") {
            d.rubies = oldRubies;
            rec.set("data", JSON.stringify(d));
          }
        } catch (_err) {}
      }
    }
  } catch (globalErr) {
    console.log("[SECURITY onRecordUpdateRequest Error]", String(globalErr));
  }

  e.next();
}, "users");

// ==============================================================================
//  🏆 Server-Authoritative Achievements Claim API
// ==============================================================================
routerAdd("POST", "/api/basingse/claim-achievement", function (e) {
  var achUtils = require(__hooks + "/achievements_server_utils.js");
  var secUtils = require(__hooks + "/security_utils.js");

  var authRecord = secUtils.resolveAuthRecord(e);
  if (!authRecord) {
    secUtils.securityLog("rejected", { route: "/api/basingse/claim-achievement", reason: "NO_AUTH" });
    return e.json(401, { success: false, error: "UNAUTHORIZED", message: "Необходима авторизация" });
  }

  if (!secUtils.checkRateLimit("claimach:" + authRecord.id, 15)) {
    secUtils.securityLog("rate_limit", { route: "/api/basingse/claim-achievement", userId: authRecord.id });
    return e.json(429, { success: false, error: "RATE_LIMITED", message: "Слишком много запросов, подождите немного" });
  }

  var body = e.requestInfo().body || {};
  var tierId = body.tierId ? String(body.tierId).trim() : null;
  var claimAll = Boolean(body.claimAll);

  var result = null;
  $app.runInTransaction(function (txApp) {
    result = achUtils.claimAchievementRewards(txApp, authRecord, tierId, claimAll, body.preview === true);
  });

  return e.json(result.status, result.body);
});

// ==============================================================================
//  🖼️ Ephemeral Chat Images Upload & Protection (10-minute TTL, max 30 limit)
// ==============================================================================
cronAdd("clean-ephemeral-chat-images", "*/1 * * * *", function () {
  try {
    var chatUtils = require(__hooks + "/chat_image_utils.js");
    chatUtils.cleanExpiredChatImages();
  } catch (err) {
    console.log("[EphemeralChat Cron Error]", String(err));
  }
});

routerAdd("POST", "/api/chat-image-upload", function (e) {
  try {
    var chatUtils = require(__hooks + "/chat_image_utils.js");
    return chatUtils.handleImageUpload(e, $app);
  } catch (err) {
    console.log("[EphemeralChat Route Error]", String(err));
    return e.json(500, { success: false, error: String(err) });
  }
});

// ==============================================================================
//  ⚡ Fast Batch Collect for Financial Production (1-click collection)
// ==============================================================================
routerAdd("POST", "/api/basingse/batch-collect", function (e) {
  var authRecord = null;
  try {
    var _h = e.requestInfo().headers;
    var _token = (_h["Authorization"] || _h["authorization"] || "").replace(/^Bearer\s+/i, "");
    if (_token) authRecord = $app.findAuthRecordByToken(_token);
  } catch (_e) { authRecord = null; }

  if (!authRecord) {
    return e.json(401, { success: false, error: "AUTH_REQUIRED" });
  }

  var body = e.requestInfo().body || {};
  var updates = Array.isArray(body.updates) ? body.updates : [];
  if (updates.length === 0) {
    return e.json(200, { success: true, count: 0 });
  }

  var userId = authRecord.id;
  var updatedCount = 0;

  $app.runInTransaction(function (txApp) {
    for (var i = 0; i < updates.length; i++) {
      var item = updates[i];
      if (!item || !item.id) continue;
      var bid = String(item.id).trim();
      if (!bid) continue;

      try {
        var record = txApp.findRecordById("buildings", bid);
        if (!record || record.get("ownerId") !== userId) continue;
        if (require(__hooks + '/garden_theft_domain.cjs').FINAL_GARDEN_STAGES.has(Number(record.get('buildingId')))) continue;


        if (item.buildingId !== undefined) {
          record.set("buildingId", String(item.buildingId));
        }

        var dataObj = JSON.parse(record.getString("data") || "{}") || {};

        dataObj.workState = "idle";
        delete dataObj.workEndTime;
        if (item.buildingId !== undefined) dataObj.buildingId = String(item.buildingId);
        if (item.hp !== undefined) dataObj.hp = item.hp;
        if (item.maxHp !== undefined) dataObj.maxHp = item.maxHp;
        if (item.type !== undefined) dataObj.type = item.type;

        record.set("workState", "idle");
        record.set("workEndTime", 0);
        if (item.hp !== undefined) record.set("hp", item.hp);
        if (item.maxHp !== undefined) record.set("maxHp", item.maxHp);
        if (item.type !== undefined) record.set("type", item.type);
        record.set("data", JSON.stringify(dataObj));
        txApp.save(record);
        updatedCount++;
      } catch (err) {
        // Continue
      }
    }
  });

  return e.json(200, { success: true, count: updatedCount });
});

// ─── Royal privileges (queen-only, daily quotas server-enforced) ────────────
routerAdd(
  "POST",
  "/api/basingse/royal/pardon",
  function (e) {
    try {
      var royalUtils = require(__hooks + "/royal_server_utils.js");
      var authRecord = royalUtils.royalAuthRecord(e);
      if (!authRecord) return e.json(401, { success: false, error: "AUTH_REQUIRED" });
      if (royalUtils.royalGetQueenId($app) !== authRecord.id) {
        return e.json(403, { success: false, error: "ROYAL_ONLY" });
      }
      var out = null;
      $app.runInTransaction(function (txApp) {
        var record = txApp.findRecordById("users", authRecord.id);
        var data = royalUtils.royalParseData(record);
        var daily = royalUtils.royalDailyPrivileges(data);
        if (daily.pardonUsed) throw new Error("PARDON_ALREADY_USED_TODAY");
        var banEnd = Number(record.get("banEndTime") || 0) || Number(data.banEndTime || 0) || 0;
        if (banEnd <= Date.now()) throw new Error("NO_ACTIVE_BAN");
        daily.pardonUsed = true;
        data.royalPrivileges = daily;
        data.banEndTime = 0;
        delete data.adminBanReason;
        record.set("banEndTime", 0);
        record.set("data", JSON.stringify(data));
        txApp.save(record);
        out = { success: true, pardonUsed: true };
        console.log("[RoyalPrivilege] ban pardoned for queen " + authRecord.id);
      });
      return e.json(200, out);
    } catch (err) {
      var detail = String(err);
      if (detail.indexOf("PARDON_ALREADY_USED_TODAY") !== -1) return e.json(409, { success: false, error: "PARDON_ALREADY_USED_TODAY" });
      if (detail.indexOf("NO_ACTIVE_BAN") !== -1) return e.json(400, { success: false, error: "NO_ACTIVE_BAN" });
      return e.json(500, { success: false, error: "INTERNAL_ERROR", detail: detail.substring(0, 200) });
    }
  }
);

routerAdd(
  "POST",
  "/api/basingse/royal/protect",
  function (e) {
    try {
      var royalUtils = require(__hooks + "/royal_server_utils.js");
      var authRecord = royalUtils.royalAuthRecord(e);
      if (!authRecord) return e.json(401, { success: false, error: "AUTH_REQUIRED" });
      if (royalUtils.royalGetQueenId($app) !== authRecord.id) {
        return e.json(403, { success: false, error: "ROYAL_ONLY" });
      }
      var body = e.requestInfo().body || {};
      var buildingId = String(body.buildingId || "").trim();
      if (!buildingId || buildingId.length > 100) return e.json(400, { success: false, error: "MISSING_BUILDING" });
      var out = null;
      $app.runInTransaction(function (txApp) {
        var userRecord = txApp.findRecordById("users", authRecord.id);
        var userData = royalUtils.royalParseData(userRecord);
        var daily = royalUtils.royalDailyPrivileges(userData);
        if (daily.protectUsed) throw new Error("PROTECT_ALREADY_USED_TODAY");

        var building = null;
        try { building = txApp.findRecordById("buildings", buildingId); } catch (_e) {
          building = txApp.findFirstRecordByFilter("buildings", "gameId = {:gid}", { gid: buildingId });
        }
        if (!building) throw new Error("BUILDING_NOT_FOUND");
        var bOwner = String(building.get("ownerId") || "");
        var bData = royalUtils.royalParseData(building);
        if (!bOwner && bData.ownerId) bOwner = String(bData.ownerId);
        if (bOwner !== authRecord.id) throw new Error("NOT_YOUR_BUILDING");

        var until = Date.now() + royalUtils.ROYAL_PROTECT_DURATION_MS;
        bData.protectionEndTime = until;
        building.set("data", JSON.stringify(bData));
        txApp.save(building);

        daily.protectUsed = true;
        userData.royalPrivileges = daily;
        userRecord.set("data", JSON.stringify(userData));
        txApp.save(userRecord);

        out = { success: true, buildingId: String(building.get("gameId") || building.id), protectionEndTime: until };
        console.log("[RoyalPrivilege] building protected for queen " + authRecord.id);
      });
      return e.json(200, out);
    } catch (err) {
      var detail = String(err);
      if (detail.indexOf("PROTECT_ALREADY_USED_TODAY") !== -1) return e.json(409, { success: false, error: "PROTECT_ALREADY_USED_TODAY" });
      if (detail.indexOf("BUILDING_NOT_FOUND") !== -1) return e.json(404, { success: false, error: "BUILDING_NOT_FOUND" });
      if (detail.indexOf("NOT_YOUR_BUILDING") !== -1) return e.json(403, { success: false, error: "NOT_YOUR_BUILDING" });
      return e.json(500, { success: false, error: "INTERNAL_ERROR", detail: detail.substring(0, 200) });
    }
  }
);

// Owner commands are separate from full JSON movement/combat snapshots.
onRecordUpdateRequest(function(e){
  var body = e.requestInfo().body || {};
  if (!body._monsterOrders && !Object.prototype.hasOwnProperty.call(body, "data")) {
    e.next();
    return;
  }
  var ownerId = String(e.record.get("ownerId") || "");
  if (!ownerId || ownerId === "monster" || ownerId === "-1" || ownerId === "0") {
    e.next();
    return;
  }
  var id = Number(e.record.get("buildingId"));
  if (id < 70001 || id > 70012 || !Number.isFinite(id)) return e.next();
  var originalApp = e.app;
    try {
      return originalApp.runInTransaction(function(tx) {
        e.app = tx;
        var saved = tx.findRecordById("buildings", e.record.id);
        var isOwner = Boolean(e.auth && String(e.auth.id) === String(saved.get("ownerId")));
        var next = require(__hooks + "/monster_order_utils.js").mergeOrders(saved.getString("data"), e.record.getString("data"), body._monsterOrders, isOwner);
        e.record.set("data", next);
        e.next();
      });
    } finally {
      e.app = originalApp;
    }
},"buildings");

// Guard against premature construction completion by observers with skewed client clocks.
onRecordUpdateRequest(function(e) {
  var body = e.requestInfo().body || {};
  var rawData = e.record.getString("data") || "";
  if (body.isConstructing !== false && rawData.indexOf("isConstructing") === -1) {
    return e.next();
  }
  var incomingData = {};
  try {
    incomingData = rawData ? JSON.parse(rawData) : {};
  } catch (_e) {
    incomingData = {};
  }
  var wantsFinish = body.isConstructing === false || incomingData.isConstructing === false;
  if (!wantsFinish) {
    return e.next();
  }
  var originalApp = e.app;
  try {
    return originalApp.runInTransaction(function(tx) {
      e.app = tx;
      var saved = tx.findRecordById("buildings", e.record.id);
      var savedData = {};
      try {
        savedData = saved.getString("data") ? JSON.parse(saved.getString("data")) : {};
      } catch (_e) {
        savedData = {};
      }
      var wasConstructing = Boolean(saved.get("isConstructing") || savedData.isConstructing);
      var endMs = Number(saved.get("constructionEndTime") || savedData.constructionEndTime || 0);
      if (wasConstructing && Number.isFinite(endMs) && endMs > 0) {
        var nowMs = Date.now();
        var ownerId = String(saved.get("ownerId") || "");
        var isOwner = Boolean(e.auth && String(e.auth.id) === ownerId);
        var isSpeedUp = isOwner && (body.constructionEndTime === 0 || incomingData.constructionEndTime === 0);
        if (!isSpeedUp && (!e.auth || nowMs < endMs - 5000)) {
          // Reject premature completion (e.g. from another client with a skewed system clock)
          if (incomingData && typeof incomingData === "object") {
            incomingData.isConstructing = true;
            incomingData.constructionEndTime = endMs;
            e.record.set("data", JSON.stringify(incomingData));
          }
          e.record.set("isConstructing", true);
          e.record.set("constructionEndTime", endMs);
        } else {
          // The timer is due according to the server. The incoming JSON may
          // still contain the old true value after a partial PATCH merge.
          incomingData.isConstructing = false;
          e.record.set("data", JSON.stringify(incomingData));
          e.record.set("isConstructing", false);
        }
      } else if (!wasConstructing) {
        // A stale partial update must not turn a completed road back into
        // an active construction after another client has finished it.
        incomingData.isConstructing = false;
        e.record.set("data", JSON.stringify(incomingData));
        e.record.set("isConstructing", false);
      }
      return e.next();
    });
  } finally {
    e.app = originalApp;
  }
}, "buildings");

/// <reference path="../pb_data/types.d.ts" />

onBootstrap(function (e) {
    e.next();
    require(__hooks + "/clan_voice_utils.js").ensureVoiceCollections(e.app);
});

cronAdd("clan-voice-cleanup", "*/1 * * * *", function () {
    require(__hooks + "/clan_voice_utils.js").cleanupAllExpired($app, Date.now());
});

routerAdd("GET", "/api/basingse/clan-voice/state", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var res = utils.getState($app, e.auth, Date.now());
        return e.json(200, { success: true, userId: res.userId, room: res.room, peers: res.peers });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" ? 403 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/basingse/clan-voice/signals", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var query = e.requestInfo().query || {};
        var since = Number(query.since || 0) || 0;
        var res = utils.getPendingSignals($app, e.auth, since, Date.now());
        return e.json(200, { success: true, signals: res.signals });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" ? 403 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/join", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var body = e.requestInfo().body || {};
        var res = utils.joinRoom($app, e.auth, body, Date.now());
        return e.json(200, { success: true, room: res.room, peers: res.peers, peer: res.peer });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" || code === "VOICE_DISABLED" ? 403 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/heartbeat", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var body = e.requestInfo().body || {};
        var res = utils.heartbeatRoom($app, e.auth, body, Date.now());
        return e.json(200, { success: true, ok: res.ok, leaderMuted: res.leaderMuted, enabled: res.enabled });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" || code === "VOICE_DISABLED" ? 403 : code === "NOT_IN_VOICE" ? 404 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/leave", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var res = utils.leaveRoom($app, e.auth);
        return e.json(200, { success: true, ok: res.ok });
    } catch (err) {
        return e.json(500, { success: false, error: "CLAN_VOICE_ERROR" });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/self-mute", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var body = e.requestInfo().body || {};
        var res = utils.setSelfMute($app, e.auth, Boolean(body.muted), Date.now());
        return e.json(200, { success: true, ok: res.ok, peer: res.peer });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" ? 403 : code === "NOT_IN_VOICE" ? 404 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/toggle-enabled", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var body = e.requestInfo().body || {};
        var res = utils.toggleVoiceEnabled($app, e.auth, Boolean(body.enabled), Date.now());
        return e.json(200, { success: true, room: res.room, peers: res.peers });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" || code === "NOT_CLAN_LEADER" ? 403 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/leader-mute", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    try {
        var body = e.requestInfo().body || {};
        var res = utils.setLeaderMute($app, e.auth, body.targetUserId, Boolean(body.muted), Date.now());
        return e.json(200, { success: true, room: res.room, peers: res.peers });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" || code === "NOT_CLAN_LEADER" || code === "TARGET_NOT_IN_CLAN" ? 403 : code === "NOT_FOUND" ? 404 : code === "BAD_REQUEST" ? 400 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/basingse/clan-voice/signal", function (e) {
    var utils = require(__hooks + "/clan_voice_utils.js");
    var secUtils = require(__hooks + "/security_utils.js");
    if (!secUtils.checkRateLimit("clan-voice-signal:" + e.auth.id, 300)) {
        return e.json(429, { success: false, error: "RATE_LIMITED" });
    }
    try {
        var body = e.requestInfo().body || {};
        var res = utils.sendSignal($app, e.auth, body, Date.now());
        return e.json(200, { success: true, ok: res.ok, id: res.id });
    } catch (err) {
        var code = String(err && err.message ? err.message : err);
        var status = code === "NOT_IN_CLAN" || code === "VOICE_DISABLED" ? 403 : code === "PEER_NOT_IN_VOICE" ? 404 : code === "BAD_REQUEST" || code === "PAYLOAD_TOO_LARGE" ? 400 : 500;
        return e.json(status, { success: false, error: status === 500 ? "CLAN_VOICE_ERROR" : code });
    }
}, $apis.requireAuth("users"));

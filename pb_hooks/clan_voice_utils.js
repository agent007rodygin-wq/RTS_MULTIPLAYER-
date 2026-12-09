// Server-authoritative clan voice room, peer presence, leader mute, and WebRTC signaling.
// Pure ES5-compatible module so both PocketBase goja JSVM and Node tests can require() it.

var PEER_TTL_MS = 55000;
var SIGNAL_TTL_MS = 60000;

function parseJsonValue(raw, fallback) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch (_e) {
            return fallback;
        }
    }
    if (Array.isArray(raw)) {
        // PocketBase goja may expose JSONRaw as a byte array when read via .get()
        var looksLikeBytes = raw.length > 0 && typeof raw[0] === 'number' && (raw[0] === 123 || raw[0] === 91);
        if (looksLikeBytes) {
            try {
                var decoded = decodeURIComponent(raw.map(function (byte) {
                    return '%' + ('0' + (Number(byte) & 255).toString(16)).slice(-2);
                }).join(''));
                return JSON.parse(decoded);
            } catch (_e2) {
                return fallback;
            }
        }
        return raw.slice();
    }
    try {
        return JSON.parse(JSON.stringify(raw));
    } catch (_e3) {
        return fallback;
    }
}

function parseRecordJson(record, field, fallback) {
    if (!record) return fallback;
    var raw = typeof record.getString === 'function' ? record.getString(field) : '';
    if (raw) {
        var parsed = parseJsonValue(raw, null);
        if (parsed !== null) return parsed;
    }
    return parseJsonValue(typeof record.get === 'function' ? record.get(field) : record[field], fallback);
}

function normalizeMutedUids(raw) {
    var list = Array.isArray(raw) ? raw : [];
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
        var uid = String(list[i] || '').trim();
        if (uid && !seen[uid]) {
            seen[uid] = true;
            out.push(uid);
        }
    }
    return out;
}

function ensureVoiceCollections(app) {
    if (typeof Collection === 'undefined') return;
    var specs = [
        {
            name: 'clan_voice_rooms',
            listRule: '@request.auth.id != ""',
            viewRule: '@request.auth.id != ""',
            fields: [
                { name: 'clanId', type: 'text', required: true },
                { name: 'enabled', type: 'bool' },
                { name: 'mutedUids', type: 'json' },
                { name: 'updatedBy', type: 'text' },
                { name: 'updatedAtMs', type: 'number' }
            ],
            indexes: [
                'CREATE UNIQUE INDEX idx_cvr_clan ON clan_voice_rooms (clanId)'
            ]
        },
        {
            name: 'clan_voice_peers',
            listRule: '@request.auth.id != ""',
            viewRule: '@request.auth.id != ""',
            fields: [
                { name: 'clanId', type: 'text', required: true },
                { name: 'userId', type: 'text', required: true },
                { name: 'userName', type: 'text' },
                { name: 'selfMuted', type: 'bool' },
                { name: 'leaderMuted', type: 'bool' },
                { name: 'joinedAt', type: 'number' },
                { name: 'lastSeen', type: 'number' }
            ],
            indexes: [
                'CREATE UNIQUE INDEX idx_cvp_clan_user ON clan_voice_peers (clanId, userId)'
            ]
        },
        {
            name: 'clan_voice_signals',
            listRule: '@request.auth.id != "" && @request.auth.id = toUserId',
            viewRule: '@request.auth.id != "" && @request.auth.id = toUserId',
            fields: [
                { name: 'clanId', type: 'text', required: true },
                { name: 'fromUserId', type: 'text', required: true },
                { name: 'toUserId', type: 'text', required: true },
                { name: 'kind', type: 'text', required: true },
                { name: 'payload', type: 'json' },
                { name: 'createdAtMs', type: 'number' }
            ],
            indexes: [
                'CREATE INDEX idx_cvs_to_clan ON clan_voice_signals (toUserId, clanId)'
            ]
        }
    ];

    for (var i = 0; i < specs.length; i++) {
        var spec = specs[i];
        var existing = null;
        try { existing = app.findCollectionByNameOrId(spec.name); } catch (_e) { existing = null; }
        if (existing) continue;
        var col = new Collection({
            type: 'base',
            name: spec.name,
            listRule: spec.listRule,
            viewRule: spec.viewRule,
            createRule: null,
            updateRule: null,
            deleteRule: null,
            fields: spec.fields,
            indexes: spec.indexes
        });
        app.save(col);
    }
}

function getUserClanIdString(userRecord) {
    var top = String(userRecord.getString('clanId') || '').trim();
    if (top && top !== 'null' && top !== 'undefined' && top !== '0') return top;
    var data = parseRecordJson(userRecord, 'data', {});
    var fromData = data && data.clanId !== null && data.clanId !== undefined ? String(data.clanId).trim() : '';
    if (fromData && fromData !== 'null' && fromData !== 'undefined' && fromData !== '0') return fromData;
    return '';
}

function resolveUserClan(app, userRecord) {
    if (!userRecord) throw new Error('UNAUTHORIZED');
    var rawClanId = getUserClanIdString(userRecord);
    var clanRecord = null;
    if (rawClanId) {
        try {
            clanRecord = app.findFirstRecordByFilter('clans', 'gameId = {:cid} || id = {:cid}', { cid: rawClanId });
        } catch (_e) {
            clanRecord = null;
        }
    }
    if (!clanRecord) {
        try {
            clanRecord = app.findFirstRecordByFilter('clans', 'leaderId = {:uid}', { uid: userRecord.id });
        } catch (_e2) {
            clanRecord = null;
        }
    }
    if (!clanRecord) throw new Error('NOT_IN_CLAN');
    var clanData = parseRecordJson(clanRecord, 'data', {});
    var leaderId = String(clanRecord.getString('leaderId') || clanData.leaderUid || clanData.leaderId || '').trim();
    var clanId = String(clanRecord.getString('gameId') || clanData.gameId || clanRecord.id).trim();
    return {
        clanRecord: clanRecord,
        clanId: clanId,
        leaderId: leaderId,
        isLeader: Boolean(leaderId && leaderId === userRecord.id)
    };
}

function getOrCreateRoomRecord(app, clanId, nowMs) {
    var room = null;
    try {
        room = app.findFirstRecordByFilter('clan_voice_rooms', 'clanId = {:cid}', { cid: clanId });
    } catch (_e) {
        room = null;
    }
    if (room) return room;
    var col = app.findCollectionByNameOrId('clan_voice_rooms');
    room = new Record(col);
    room.set('clanId', clanId);
    room.set('enabled', true);
    room.set('mutedUids', []);
    room.set('updatedBy', '');
    room.set('updatedAtMs', nowMs);
    app.save(room);
    return room;
}

function serializePeer(rec) {
    return {
        id: rec.id,
        clanId: String(rec.getString('clanId') || ''),
        userId: String(rec.getString('userId') || ''),
        userName: String(rec.getString('userName') || 'Игрок'),
        selfMuted: Boolean(rec.getBool('selfMuted')),
        leaderMuted: Boolean(rec.getBool('leaderMuted')),
        joinedAt: Number(rec.get('joinedAt') || 0),
        lastSeen: Number(rec.get('lastSeen') || 0)
    };
}

function serializeRoom(roomRec, clanInfo) {
    var mutedUids = normalizeMutedUids(parseRecordJson(roomRec, 'mutedUids', []));
    return {
        id: roomRec.id,
        clanId: clanInfo.clanId,
        leaderId: clanInfo.leaderId,
        isLeader: clanInfo.isLeader,
        enabled: Boolean(roomRec.getBool('enabled')),
        mutedUids: mutedUids,
        updatedAtMs: Number(roomRec.get('updatedAtMs') || 0)
    };
}

function cleanupExpiredForClan(app, clanId, nowMs) {
    var peerCutoff = nowMs - PEER_TTL_MS;
    try {
        var stalePeers = app.findRecordsByFilter('clan_voice_peers', 'clanId = {:cid} && lastSeen < {:cutoff}', '', 100, 0, {
            cid: clanId,
            cutoff: peerCutoff
        });
        for (var i = 0; i < stalePeers.length; i++) {
            app.delete(stalePeers[i]);
        }
    } catch (_e) {}

    var signalCutoff = nowMs - SIGNAL_TTL_MS;
    try {
        var staleSignals = app.findRecordsByFilter('clan_voice_signals', 'clanId = {:cid} && createdAtMs < {:cutoff}', '', 200, 0, {
            cid: clanId,
            cutoff: signalCutoff
        });
        for (var j = 0; j < staleSignals.length; j++) {
            app.delete(staleSignals[j]);
        }
    } catch (_e2) {}
}

function listClanPeers(app, clanId) {
    try {
        var records = app.findRecordsByFilter('clan_voice_peers', 'clanId = {:cid}', 'joinedAt', 100, 0, { cid: clanId });
        var list = [];
        for (var i = 0; i < records.length; i++) {
            list.push(serializePeer(records[i]));
        }
        return list;
    } catch (_e) {
        return [];
    }
}

function getState(app, userRecord, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    cleanupExpiredForClan(app, clanInfo.clanId, nowMs);
    var room = getOrCreateRoomRecord(app, clanInfo.clanId, nowMs);
    var peers = room.getBool('enabled') ? listClanPeers(app, clanInfo.clanId) : [];
    return {
        userId: userRecord.id,
        room: serializeRoom(room, clanInfo),
        peers: peers
    };
}

function joinRoom(app, userRecord, body, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    cleanupExpiredForClan(app, clanInfo.clanId, nowMs);
    var room = getOrCreateRoomRecord(app, clanInfo.clanId, nowMs);
    if (!room.getBool('enabled')) {
        throw new Error('VOICE_DISABLED');
    }

    var mutedUids = normalizeMutedUids(parseRecordJson(room, 'mutedUids', []));
    var isLeaderMuted = mutedUids.indexOf(userRecord.id) >= 0;
    var userName = String((body && body.userName) || userRecord.getString('name') || userRecord.getString('username') || 'Игрок').slice(0, 64);
    var selfMuted = Boolean(body && body.selfMuted);

    var peer = null;
    try {
        peer = app.findFirstRecordByFilter('clan_voice_peers', 'clanId = {:cid} && userId = {:uid}', {
            cid: clanInfo.clanId,
            uid: userRecord.id
        });
    } catch (_e) {
        peer = null;
    }

    if (!peer) {
        var col = app.findCollectionByNameOrId('clan_voice_peers');
        peer = new Record(col);
        peer.set('clanId', clanInfo.clanId);
        peer.set('userId', userRecord.id);
    }
    // Always refresh joinedAt so a page reload or quick rejoin forces peers to renegotiate WebRTC.
    peer.set('joinedAt', nowMs);
    peer.set('userName', userName);
    peer.set('selfMuted', selfMuted);
    peer.set('leaderMuted', isLeaderMuted);
    peer.set('lastSeen', nowMs);
    app.save(peer);

    return {
        userId: userRecord.id,
        room: serializeRoom(room, clanInfo),
        peers: listClanPeers(app, clanInfo.clanId),
        peer: serializePeer(peer)
    };
}

function heartbeatRoom(app, userRecord, body, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    cleanupExpiredForClan(app, clanInfo.clanId, nowMs);
    var room = getOrCreateRoomRecord(app, clanInfo.clanId, nowMs);
    if (!room.getBool('enabled')) {
        throw new Error('VOICE_DISABLED');
    }
    var mutedUids = normalizeMutedUids(parseRecordJson(room, 'mutedUids', []));
    var isLeaderMuted = mutedUids.indexOf(userRecord.id) >= 0;

    var peer = null;
    try {
        peer = app.findFirstRecordByFilter('clan_voice_peers', 'clanId = {:cid} && userId = {:uid}', {
            cid: clanInfo.clanId,
            uid: userRecord.id
        });
    } catch (_e) {
        peer = null;
    }
    if (!peer) throw new Error('NOT_IN_VOICE');

    peer.set('lastSeen', nowMs);
    peer.set('leaderMuted', isLeaderMuted);
    if (body && typeof body.selfMuted === 'boolean') {
        peer.set('selfMuted', body.selfMuted);
    }
    app.save(peer);
    return {
        ok: true,
        leaderMuted: isLeaderMuted,
        enabled: true
    };
}

function leaveRoom(app, userRecord) {
    if (!userRecord) throw new Error('UNAUTHORIZED');
    try {
        var peers = app.findRecordsByFilter('clan_voice_peers', 'userId = {:uid}', '', 20, 0, { uid: userRecord.id });
        for (var i = 0; i < peers.length; i++) {
            app.delete(peers[i]);
        }
    } catch (_e) {}

    try {
        var signals = app.findRecordsByFilter('clan_voice_signals', 'fromUserId = {:uid} || toUserId = {:uid}', '', 100, 0, { uid: userRecord.id });
        for (var j = 0; j < signals.length; j++) {
            app.delete(signals[j]);
        }
    } catch (_e2) {}
    return { ok: true };
}

function setSelfMute(app, userRecord, muted, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    var peer = null;
    try {
        peer = app.findFirstRecordByFilter('clan_voice_peers', 'clanId = {:cid} && userId = {:uid}', {
            cid: clanInfo.clanId,
            uid: userRecord.id
        });
    } catch (_e) {
        peer = null;
    }
    if (!peer) throw new Error('NOT_IN_VOICE');
    peer.set('selfMuted', Boolean(muted));
    peer.set('lastSeen', nowMs);
    app.save(peer);
    return {
        ok: true,
        peer: serializePeer(peer)
    };
}

function toggleVoiceEnabled(app, userRecord, enabled, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    if (!clanInfo.isLeader) throw new Error('NOT_CLAN_LEADER');
    var nextEnabled = Boolean(enabled);
    var room = getOrCreateRoomRecord(app, clanInfo.clanId, nowMs);
    room.set('enabled', nextEnabled);
    room.set('updatedBy', userRecord.id);
    room.set('updatedAtMs', nowMs);
    app.save(room);

    if (!nextEnabled) {
        try {
            var activePeers = app.findRecordsByFilter('clan_voice_peers', 'clanId = {:cid}', '', 100, 0, { cid: clanInfo.clanId });
            for (var i = 0; i < activePeers.length; i++) {
                app.delete(activePeers[i]);
            }
        } catch (_e) {}
        try {
            var activeSignals = app.findRecordsByFilter('clan_voice_signals', 'clanId = {:cid}', '', 200, 0, { cid: clanInfo.clanId });
            for (var j = 0; j < activeSignals.length; j++) {
                app.delete(activeSignals[j]);
            }
        } catch (_e2) {}
    }

    return {
        room: serializeRoom(room, clanInfo),
        peers: nextEnabled ? listClanPeers(app, clanInfo.clanId) : []
    };
}

function setLeaderMute(app, userRecord, targetUserId, muted, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    if (!clanInfo.isLeader) throw new Error('NOT_CLAN_LEADER');
    var targetId = String(targetUserId || '').trim();
    if (!targetId || targetId === userRecord.id) throw new Error('BAD_REQUEST');

    var targetUser = null;
    try {
        targetUser = app.findRecordById('users', targetId);
    } catch (_e) {
        targetUser = null;
    }
    if (!targetUser) throw new Error('NOT_FOUND');

    var targetClanId = getUserClanIdString(targetUser);
    if (targetClanId !== clanInfo.clanId && targetClanId !== clanInfo.clanRecord.id) {
        throw new Error('TARGET_NOT_IN_CLAN');
    }

    var room = getOrCreateRoomRecord(app, clanInfo.clanId, nowMs);
    var mutedUids = normalizeMutedUids(parseRecordJson(room, 'mutedUids', []));
    var shouldMute = Boolean(muted);
    if (shouldMute) {
        if (mutedUids.indexOf(targetId) < 0) mutedUids.push(targetId);
    } else {
        mutedUids = mutedUids.filter(function (id) { return id !== targetId; });
    }
    room.set('mutedUids', mutedUids);
    room.set('updatedBy', userRecord.id);
    room.set('updatedAtMs', nowMs);
    app.save(room);

    try {
        var peer = app.findFirstRecordByFilter('clan_voice_peers', 'clanId = {:cid} && userId = {:uid}', {
            cid: clanInfo.clanId,
            uid: targetId
        });
        if (peer) {
            peer.set('leaderMuted', shouldMute);
            app.save(peer);
        }
    } catch (_e2) {}

    return {
        room: serializeRoom(room, clanInfo),
        peers: listClanPeers(app, clanInfo.clanId)
    };
}

function sendSignal(app, userRecord, body, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    var toUserId = String((body && body.toUserId) || '').trim();
    var kind = String((body && body.kind) || '').trim();
    if (!toUserId || toUserId === userRecord.id) throw new Error('BAD_REQUEST');
    if (kind !== 'offer' && kind !== 'answer' && kind !== 'ice') throw new Error('BAD_REQUEST');

    var room = getOrCreateRoomRecord(app, clanInfo.clanId, nowMs);
    if (!room.getBool('enabled')) throw new Error('VOICE_DISABLED');

    var fromPeer = null;
    var toPeer = null;
    try {
        fromPeer = app.findFirstRecordByFilter('clan_voice_peers', 'clanId = {:cid} && userId = {:uid}', {
            cid: clanInfo.clanId,
            uid: userRecord.id
        });
    } catch (_e) { fromPeer = null; }
    try {
        toPeer = app.findFirstRecordByFilter('clan_voice_peers', 'clanId = {:cid} && userId = {:uid}', {
            cid: clanInfo.clanId,
            uid: toUserId
        });
    } catch (_e2) { toPeer = null; }

    if (!fromPeer || !toPeer) throw new Error('PEER_NOT_IN_VOICE');

    var payload = body && body.payload ? body.payload : {};
    var serializedSize = JSON.stringify(payload).length;
    if (serializedSize > 32768) throw new Error('PAYLOAD_TOO_LARGE');

    var col = app.findCollectionByNameOrId('clan_voice_signals');
    var sig = new Record(col);
    sig.set('clanId', clanInfo.clanId);
    sig.set('fromUserId', userRecord.id);
    sig.set('toUserId', toUserId);
    sig.set('kind', kind);
    sig.set('payload', payload);
    sig.set('createdAtMs', nowMs);
    app.save(sig);

    return { ok: true, id: sig.id };
}

function getPendingSignals(app, userRecord, sinceMs, nowMs) {
    var clanInfo = resolveUserClan(app, userRecord);
    var cutoff = Math.max(Number(sinceMs || 0) || 0, nowMs - SIGNAL_TTL_MS);
    try {
        var records = app.findRecordsByFilter(
            'clan_voice_signals',
            'clanId = {:cid} && toUserId = {:uid} && createdAtMs >= {:since}',
            'createdAtMs',
            200,
            0,
            { cid: clanInfo.clanId, uid: userRecord.id, since: cutoff }
        );
        var signals = [];
        for (var i = 0; i < records.length; i++) {
            var r = records[i];
            signals.push({
                id: r.id,
                clanId: String(r.getString('clanId') || ''),
                fromUserId: String(r.getString('fromUserId') || ''),
                toUserId: String(r.getString('toUserId') || ''),
                kind: String(r.getString('kind') || ''),
                payload: parseRecordJson(r, 'payload', {}),
                createdAtMs: Number(r.get('createdAtMs') || 0)
            });
        }
        return { signals: signals };
    } catch (_e) {
        return { signals: [] };
    }
}

function cleanupAllExpired(app, nowMs) {
    var peerCutoff = nowMs - PEER_TTL_MS;
    var signalCutoff = nowMs - SIGNAL_TTL_MS;
    try {
        var peers = app.findRecordsByFilter('clan_voice_peers', 'lastSeen < {:cutoff}', '', 200, 0, { cutoff: peerCutoff });
        for (var i = 0; i < peers.length; i++) app.delete(peers[i]);
    } catch (_e) {}
    try {
        var signals = app.findRecordsByFilter('clan_voice_signals', 'createdAtMs < {:cutoff}', '', 500, 0, { cutoff: signalCutoff });
        for (var j = 0; j < signals.length; j++) app.delete(signals[j]);
    } catch (_e2) {}
}

module.exports = {
    PEER_TTL_MS: PEER_TTL_MS,
    SIGNAL_TTL_MS: SIGNAL_TTL_MS,
    parseJsonValue: parseJsonValue,
    parseRecordJson: parseRecordJson,
    normalizeMutedUids: normalizeMutedUids,
    ensureVoiceCollections: ensureVoiceCollections,
    resolveUserClan: resolveUserClan,
    getState: getState,
    joinRoom: joinRoom,
    heartbeatRoom: heartbeatRoom,
    leaveRoom: leaveRoom,
    setSelfMute: setSelfMute,
    toggleVoiceEnabled: toggleVoiceEnabled,
    setLeaderMute: setLeaderMute,
    sendSignal: sendSignal,
    getPendingSignals: getPendingSignals,
    cleanupAllExpired: cleanupAllExpired
};

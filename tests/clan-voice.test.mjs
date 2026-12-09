import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const utilsPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../pb_hooks/clan_voice_utils.js');
const utilsSource = readFileSync(utilsPath, 'utf8');
const hookModule = { exports: {} };
new Function('module', 'exports', utilsSource)(hookModule, hookModule.exports);
const utils = hookModule.exports;

function makeRecord(collectionName, initial = {}) {
    const fields = { ...initial };
    const id = fields.id || `${collectionName}_${Math.random().toString(36).slice(2, 10)}`;
    fields.id = id;
    return {
        id,
        __collection: collectionName,
        __fields: fields,
        get(k) {
            return this.__fields[k];
        },
        getString(k) {
            const v = this.__fields[k];
            if (v === undefined || v === null) return '';
            if (typeof v === 'object') return JSON.stringify(v);
            return String(v);
        },
        getBool(k) {
            return Boolean(this.__fields[k]);
        },
        set(k, v) {
            this.__fields[k] = v;
        },
    };
}

function createFakeApp() {
    let seq = 1;
    const collections = {
        clans: [],
        users: [],
        clan_voice_rooms: [],
        clan_voice_peers: [],
        clan_voice_signals: [],
    };

    globalThis.Record = function FakeRecord(col) {
        return makeRecord(col.name, { id: `${col.name}_${seq++}` });
    };

    function matchesFilter(rec, filter, params = {}) {
        // Minimal evaluator for our specific filter expressions
        if (filter === 'gameId = {:cid} || id = {:cid}') {
            return rec.getString('gameId') === params.cid || rec.id === params.cid;
        }
        if (filter === 'leaderId = {:uid}') {
            return rec.getString('leaderId') === params.uid;
        }
        if (filter === 'clanId = {:cid}') {
            return rec.getString('clanId') === params.cid;
        }
        if (filter === 'clanId = {:cid} && userId = {:uid}') {
            return rec.getString('clanId') === params.cid && rec.getString('userId') === params.uid;
        }
        if (filter === 'userId = {:uid}') {
            return rec.getString('userId') === params.uid;
        }
        if (filter === 'fromUserId = {:uid} || toUserId = {:uid}') {
            return rec.getString('fromUserId') === params.uid || rec.getString('toUserId') === params.uid;
        }
        if (filter === 'clanId = {:cid} && lastSeen < {:cutoff}') {
            return rec.getString('clanId') === params.cid && Number(rec.get('lastSeen')) < params.cutoff;
        }
        if (filter === 'clanId = {:cid} && createdAtMs < {:cutoff}') {
            return rec.getString('clanId') === params.cid && Number(rec.get('createdAtMs')) < params.cutoff;
        }
        if (filter === 'lastSeen < {:cutoff}') {
            return Number(rec.get('lastSeen')) < params.cutoff;
        }
        if (filter === 'createdAtMs < {:cutoff}') {
            return Number(rec.get('createdAtMs')) < params.cutoff;
        }
        if (filter === 'clanId = {:cid} && toUserId = {:uid} && createdAtMs >= {:since}') {
            return rec.getString('clanId') === params.cid && rec.getString('toUserId') === params.uid && Number(rec.get('createdAtMs')) >= params.since;
        }
        throw new Error(`Unsupported filter in test mock: ${filter}`);
    }

    return {
        collections,
        findCollectionByNameOrId(name) {
            if (!collections[name]) throw new Error('Collection not found: ' + name);
            return { name };
        },
        findFirstRecordByFilter(col, filter, params) {
            const hit = (collections[col] || []).find(r => matchesFilter(r, filter, params));
            if (!hit) throw new Error('Not found');
            return hit;
        },
        findRecordsByFilter(col, filter, _sort, _limit, _offset, params) {
            return (collections[col] || []).filter(r => matchesFilter(r, filter, params));
        },
        findRecordById(col, id) {
            const hit = (collections[col] || []).find(r => r.id === id);
            if (!hit) throw new Error('Not found');
            return hit;
        },
        save(rec) {
            const list = collections[rec.__collection];
            const idx = list.findIndex(r => r.id === rec.id);
            if (idx >= 0) list[idx] = rec;
            else list.push(rec);
        },
        delete(rec) {
            const list = collections[rec.__collection];
            collections[rec.__collection] = list.filter(r => r.id !== rec.id);
        },
    };
}

function seedClanApp() {
    const app = createFakeApp();
    const leader = makeRecord('users', { id: 'u_leader', name: 'Leader', clanId: '1001' });
    const member = makeRecord('users', { id: 'u_member', name: 'Member', clanId: '1001' });
    const outsider = makeRecord('users', { id: 'u_other', name: 'Outsider', clanId: '2002' });
    const clan = makeRecord('clans', { id: '100100', gameId: '1001', name: 'Sparta', leaderId: 'u_leader', data: {} });
    const otherClan = makeRecord('clans', { id: '200200', gameId: '2002', name: 'Athens', leaderId: 'u_other', data: {} });
    app.collections.users.push(leader, member, outsider);
    app.collections.clans.push(clan, otherClan);
    return { app, leader, member, outsider };
}

test('clan voice join, self-mute, and signaling work between clan members', () => {
    const { app, leader, member, outsider } = seedClanApp();
    const now = 1_000_000;

    const j1 = utils.joinRoom(app, leader, { userName: 'Leader', selfMuted: false }, now);
    assert.equal(j1.room.enabled, true);
    assert.equal(j1.room.isLeader, true);
    assert.equal(j1.peers.length, 1);

    const j2 = utils.joinRoom(app, member, { userName: 'Member', selfMuted: true }, now + 100);
    assert.equal(j2.room.isLeader, false);
    assert.equal(j2.peers.length, 2);

    const muteRes = utils.setSelfMute(app, member, false, now + 200);
    assert.equal(muteRes.peer.selfMuted, false);

    const sig = utils.sendSignal(app, leader, {
        toUserId: 'u_member',
        kind: 'offer',
        payload: { type: 'offer', sdp: 'v=0...' },
    }, now + 300);
    assert.equal(sig.ok, true);
    assert.equal(app.collections.clan_voice_signals.length, 1);

    assert.throws(() => {
        utils.sendSignal(app, outsider, { toUserId: 'u_member', kind: 'offer', payload: {} }, now + 400);
    }, /PEER_NOT_IN_VOICE/);
});

test('only clan leader can disable/enable voice chat and disabling disconnects peers', () => {
    const { app, leader, member } = seedClanApp();
    const now = 2_000_000;

    utils.joinRoom(app, leader, { userName: 'Leader' }, now);
    utils.joinRoom(app, member, { userName: 'Member' }, now);
    assert.equal(app.collections.clan_voice_peers.length, 2);

    assert.throws(() => utils.toggleVoiceEnabled(app, member, false, now + 10), /NOT_CLAN_LEADER/);

    const off = utils.toggleVoiceEnabled(app, leader, false, now + 20);
    assert.equal(off.room.enabled, false);
    assert.equal(off.peers.length, 0);
    assert.equal(app.collections.clan_voice_peers.length, 0);

    assert.throws(() => utils.joinRoom(app, member, { userName: 'Member' }, now + 30), /VOICE_DISABLED/);

    const on = utils.toggleVoiceEnabled(app, leader, true, now + 40);
    assert.equal(on.room.enabled, true);
    const rejoined = utils.joinRoom(app, member, { userName: 'Member' }, now + 50);
    assert.equal(rejoined.peers.length, 1);
});

test('leader mute enforces mute across active session and re-join, and self-mute cannot override it', () => {
    const { app, leader, member, outsider } = seedClanApp();
    const now = 3_000_000;

    utils.joinRoom(app, member, { userName: 'Member', selfMuted: false }, now);

    assert.throws(() => utils.setLeaderMute(app, member, 'u_leader', true, now + 10), /NOT_CLAN_LEADER/);
    assert.throws(() => utils.setLeaderMute(app, leader, 'u_other', true, now + 10), /TARGET_NOT_IN_CLAN/);
    assert.throws(() => utils.setLeaderMute(app, leader, 'u_leader', true, now + 10), /BAD_REQUEST/);

    const muted = utils.setLeaderMute(app, leader, 'u_member', true, now + 20);
    assert.deepEqual(muted.room.mutedUids, ['u_member']);
    assert.equal(muted.peers[0].leaderMuted, true);

    const selfAttempt = utils.setSelfMute(app, member, false, now + 30);
    assert.equal(selfAttempt.peer.leaderMuted, true);

    utils.leaveRoom(app, member);
    const rejoin = utils.joinRoom(app, member, { userName: 'Member', selfMuted: false }, now + 40);
    assert.equal(rejoin.peer.leaderMuted, true);

    const unmuted = utils.setLeaderMute(app, leader, 'u_member', false, now + 50);
    assert.deepEqual(unmuted.room.mutedUids, []);
    assert.equal(unmuted.peers[0].leaderMuted, false);
});

test('stale peers expire automatically after PEER_TTL_MS', () => {
    const { app, member } = seedClanApp();
    const now = 4_000_000;
    utils.joinRoom(app, member, { userName: 'Member' }, now);
    assert.equal(app.collections.clan_voice_peers.length, 1);

    const state = utils.getState(app, member, now + utils.PEER_TTL_MS + 1000);
    assert.equal(state.peers.length, 0);
});

test('rejoin refreshes joinedAt and getPendingSignals returns missed signals', () => {
    const { app, leader, member } = seedClanApp();
    const now = 5_000_000;

    const j1 = utils.joinRoom(app, leader, { userName: 'Leader' }, now);
    const j2 = utils.joinRoom(app, member, { userName: 'Member' }, now + 100);
    assert.equal(j2.peer.joinedAt, now + 100);

    utils.sendSignal(app, leader, {
        toUserId: 'u_member',
        kind: 'offer',
        payload: { type: 'offer', sdp: 'sdp1' },
    }, now + 200);

    const pending = utils.getPendingSignals(app, member, now, now + 300);
    assert.equal(pending.signals.length, 1);
    assert.equal(pending.signals[0].kind, 'offer');

    const j2Rejoin = utils.joinRoom(app, member, { userName: 'Member' }, now + 5000);
    assert.equal(j2Rejoin.peer.joinedAt, now + 5000);
    assert.notEqual(j2Rejoin.peer.joinedAt, j2.peer.joinedAt);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const utilsPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../pb_hooks/public_chat_voice_utils.js');
const utilsSource = readFileSync(utilsPath, 'utf8');
const hookModule = { exports: {} };
new Function('module', 'exports', utilsSource)(hookModule, hookModule.exports);
const utils = hookModule.exports;

test('voiceFormat detects WebM, Ogg, MP4, WAV and rejects garbage', () => {
    const webm = [0x1a, 0x45, 0xdf, 0xa3, 0, 0, 119, 101, 98, 109, 0, 0];
    const ogg = [79, 103, 103, 83, 0, 0, 0, 0, 0, 0, 0, 0];
    const mp4 = [0, 0, 0, 20, 102, 116, 121, 112, 77, 52, 65, 32];
    const wav = [82, 73, 70, 70, 0, 0, 0, 0, 87, 65, 86, 69];
    const bad = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

    assert.equal(utils.voiceFormat(webm), 'webm');
    assert.equal(utils.voiceFormat(ogg), 'ogg');
    assert.equal(utils.voiceFormat(mp4), 'mp4');
    assert.equal(utils.voiceFormat(wav), 'wav');
    assert.equal(utils.voiceFormat(bad), '');
});

test('10-minute TTL expires voice messages accurately', () => {
    assert.equal(utils.LIFETIME_MS, 10 * 60 * 1000);
    const ts = 1795718900000;
    const name = `${ts}-${'a'.repeat(32)}.webm`;
    assert.equal(utils.isExpired(name, ts + 9 * 60 * 1000), false);
    assert.equal(utils.isExpired(name, ts + 10 * 60 * 1000), true);
    assert.equal(utils.isExpired('bad_name.webm', ts), true);
});

test('canReadVoice enforces clan isolation for clan voice messages', () => {
    const fakeApp = { findFirstRecordByFilter() { throw new Error('none'); } };
    const mkUser = (id, clanId) => ({ id, getString: (k) => (k === 'clanId' ? clanId : '') });
    const generalAccess = { senderId: 'u1', tab: 'general', clanId: '' };
    const clanAccess = { senderId: 'u1', tab: 'clan', clanId: '777' };

    assert.equal(utils.canReadVoice(fakeApp, generalAccess, mkUser('u2', '')), true);
    assert.equal(utils.canReadVoice(fakeApp, clanAccess, mkUser('u2', '777')), true);
    assert.equal(utils.canReadVoice(fakeApp, clanAccess, mkUser('u3', '888')), false);
    assert.equal(utils.canReadVoice(fakeApp, clanAccess, mkUser('u1', '')), true);
});

test('private voice playback is restricted to the sender and recipient', () => {
    const access = { senderId: 'sender', tab: 'private', recipientId: 'recipient' };
    assert.equal(utils.canReadVoice({}, access, { id: 'sender' }), true);
    assert.equal(utils.canReadVoice({}, access, { id: 'recipient' }), true);
    assert.equal(utils.canReadVoice({}, access, { id: 'other' }), false);
    assert.equal(utils.canReadVoice({}, access, null), false);
});

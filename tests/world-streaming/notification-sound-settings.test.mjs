import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    createLazyNotificationAudioPlayer,
    NOTIFICATION_SOUND_CATALOG,
    NOTIFICATION_SOUND_DEFAULT,
    NOTIFICATION_SOUND_EVENT_KEYS,
    NOTIFICATION_SOUND_NONE,
    readNotificationSoundSelections,
} from '../../src/game/chat/notificationSoundSettings.js';

test('catalog covers every mp3 in public/game_sounds/notification', () => {
    const dir = path.resolve('public/game_sounds/notification');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp3')).sort();
    const catalogIds = NOTIFICATION_SOUND_CATALOG.map(entry => entry.id).sort();
    assert.deepEqual(catalogIds, files);
});

test('all 9 notification event channels are present', () => {
    assert.deepEqual(NOTIFICATION_SOUND_EVENT_KEYS, [
        'general',
        'banya',
        'loot',
        'clan',
        'private',
        'ownBuildingExplosion',
        'stolenFromMe',
        'myTheft',
        'ownBombExplosion',
    ]);
});

test('lazy player loads zero audio files at creation and loads only selected file on play', () => {
    const createdUrls = [];
    const playedUrls = [];
    class FakeAudio {
        constructor(url) {
            this.url = url;
            this.volume = 1;
            this.currentTime = 0;
            this.preload = '';
            createdUrls.push(url);
        }
        play() {
            playedUrls.push(this.url);
            return Promise.resolve();
        }
        pause() {}
    }
    let nowMs = 10000;
    const player = createLazyNotificationAudioPlayer({
        environment: { Audio: FakeAudio },
        now: () => nowMs,
    });

    assert.deepEqual(createdUrls, []);
    assert.deepEqual(player.getLoadedUrls(), []);

    const firstId = NOTIFICATION_SOUND_CATALOG[4].id;
    const played = player.playSound(firstId, 0.7, { preview: true });
    assert.equal(played, true);
    assert.deepEqual(createdUrls, [`/game_sounds/notification/${firstId}`]);
    assert.deepEqual(playedUrls, [`/game_sounds/notification/${firstId}`]);

    // Second play reuses cached Audio instance without re-creating.
    player.playSound(firstId, 0.5, { preview: true });
    assert.equal(createdUrls.length, 1);
    assert.equal(playedUrls.length, 2);

    // Muted / none does not load anything.
    const secondId = NOTIFICATION_SOUND_CATALOG[5].id;
    assert.equal(player.playSound(NOTIFICATION_SOUND_NONE, 0.8), false);
    assert.equal(player.playSound(secondId, 0), false);
    assert.equal(createdUrls.length, 1);
    player.dispose();
});

test('readNotificationSoundSelections respects legacy chat prefs and stored overrides', () => {
    const defaults = readNotificationSoundSelections('u1', { general: true, loot: false, private: true });
    assert.equal(defaults.general, NOTIFICATION_SOUND_DEFAULT);
    assert.equal(defaults.loot, NOTIFICATION_SOUND_NONE);
    assert.equal(defaults.private, NOTIFICATION_SOUND_DEFAULT);
    assert.equal(defaults.banya, NOTIFICATION_SOUND_NONE);
    assert.equal(defaults.ownBombExplosion, NOTIFICATION_SOUND_NONE);
});

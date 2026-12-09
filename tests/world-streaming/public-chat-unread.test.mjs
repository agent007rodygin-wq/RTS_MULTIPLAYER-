import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicChatUnreadState, reconcilePublicChatUnread } from '../../src/game/chat/publicChatUnread.js';

const message = (id, tab = 'general', senderId = 'other') => ({ id, tab, senderId });
const update = (state, messages, options = {}) => reconcilePublicChatUnread(state, {
    messages, userId: 'self', activeTab: 'general', open: false, ready: true, ...options,
});
const baseline = () => update(createPublicChatUnreadState(), [message('old')]);

test('waits for readiness and silently baselines the first complete history', () => {
    const empty = createPublicChatUnreadState('self');
    assert.equal(update(empty, [], { ready: false }), empty);
    const state = update(empty, [message('old')]);
    assert.equal(state.initialized, true);
    assert.equal(state.total, 0);
    assert.equal(update(state, [message('old')]), state);
});

test('collapsed tabs count incoming messages once and ignore own messages', () => {
    const rows = [message('old'), message('new'), message('own', 'general', 'self')];
    const state = update(baseline(), rows);
    assert.equal(state.counts.general, 1);
    assert.deepEqual(state.unreadIds.general, ['new']);
    assert.equal(state.total, 1);
    assert.equal(update(state, rows), state);
    assert.equal(update(state, []), state, 'limited snapshots must not clear older unread messages');
});

test('open active tab clears its unread count while other tabs keep accruing', () => {
    const rows = [message('new'), message('clan', 'clan')];
    const counted = update(baseline(), rows);
    const opened = update(counted, [...rows, message('visible'), message('police', 'police')], { open: true });
    assert.equal(opened.counts.general, 0);
    assert.equal(opened.counts.clan, 1);
    assert.equal(opened.counts.police, 1);
    assert.equal(opened.total, 2);
    const clanOpened = update(opened, rows, { open: true, activeTab: 'clan' });
    assert.equal(clanOpened.counts.clan, 0);
    assert.equal(clanOpened.total, 1);
});

test('system messages route to loot and all-channel messages count on each visible tab', () => {
    const state = update(baseline(), [
        { ...message('system', 'all', 'system'), type: 'system' },
        message('all', 'all'), message('banya', 'banya'),
    ]);
    assert.deepEqual(state.counts, { general: 1, banya: 2, loot: 2, clan: 1, police: 1 });
    assert.equal(state.total, 3);
    const viewed = update(state, [], { activeTab: 'general', open: true });
    assert.equal(viewed.total, 2);
    assert.equal(viewed.counts.clan, 0);
});

test('changing accounts resets unread state and silently baselines the new account', () => {
    const counted = update(baseline(), [message('new')]);
    const switched = update(counted, [message('other-history')], { userId: 'second' });
    assert.equal(switched.ownerKey, 'second');
    assert.equal(switched.total, 0);
    const loggedOut = update(switched, [], { userId: null, ready: false });
    assert.equal(loggedOut.ownerKey, '');
    assert.equal(loggedOut.initialized, false);
});

test('seen history stays bounded without pruning unread messages', () => {
    const rows = Array.from({ length: 2100 }, (_, i) => message(`incoming-${i}`));
    const state = update(baseline(), rows);
    assert.equal(state.seenIds.length, 2000);
    assert.equal(state.counts.general, 2100);
    assert.equal(update(state, rows), state, 'unread IDs also suppress duplicates after seen eviction');
});

test('shout received in an open tab is read everywhere without multiplying badge counts', () => {
 const state = update(baseline(), [message('live-shout','all')], {open:true,activeTab:'general'});
 assert.equal(state.total,0);
 assert.equal(Object.values(state.counts).every(count=>count===0),true);
 const collapsed=update(state,[message('live-shout','all')],{open:false});
 assert.equal(collapsed.total,0);
});

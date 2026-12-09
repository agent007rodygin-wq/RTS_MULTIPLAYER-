import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveChatRoleBadge } from '../../src/game/chat/chatRoleBadge.js';

test('chat role badge distinguishes sheriff, deputy and regular player', () => {
    assert.equal(resolveChatRoleBadge('sheriff', 'sheriff', ['deputy']), 'sheriff');
    assert.equal(resolveChatRoleBadge('deputy', 'sheriff', ['deputy']), 'deputy');
    assert.equal(resolveChatRoleBadge('player', 'sheriff', ['deputy']), 'level');
    assert.equal(resolveChatRoleBadge(undefined, 'sheriff', ['deputy']), 'level');
});

test('sheriff badge takes precedence if an id appears in both role lists', () => {
    assert.equal(resolveChatRoleBadge('shared', 'shared', ['shared']), 'sheriff');
});

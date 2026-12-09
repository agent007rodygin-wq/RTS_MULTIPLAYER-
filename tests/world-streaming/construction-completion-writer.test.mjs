import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldPersistConstructionCompletion } from '../../src/game/buildings/constructionCompletionWriter.js';

test('only the authenticated owner writes a completed construction timer', () => {
    assert.equal(shouldPersistConstructionCompletion('owner1', 'owner1', true), true);
    assert.equal(shouldPersistConstructionCompletion('owner1', 'observer', true), false);
    assert.equal(shouldPersistConstructionCompletion('owner1', 'owner1', false), false);
    assert.equal(shouldPersistConstructionCompletion('0', 'observer', true), false);
});

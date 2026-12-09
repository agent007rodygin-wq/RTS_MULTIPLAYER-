import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProductionAnimationPlayer } from '../../src/game/world/productionAnimation.js';

test('missing middle frames never make the sprite jump while a sequence loads', () => {
    const draw = createProductionAnimationPlayer(Boolean);
    const urls = ['a', 'b', 'c'];
    const cache = { a: 'first', c: 'third' };
    assert.equal(draw(urls, 0, cache, 20), 'first');
    assert.equal(draw(urls, 110, cache, 20), 'first');
    cache.b = 'second';
    assert.equal(draw(urls, 150, cache, 20), 'first');
    assert.equal(draw(urls, 200, cache, 20), 'second');
    assert.equal(draw(urls, 250, cache, 20), 'third');
    assert.equal(draw(urls, 300, cache, 20), 'first');
});

test('offscreen and slow frames resume at the next pose without jumping the cycle', () => {
    const draw = createProductionAnimationPlayer(Boolean);
    const urls = ['a', 'b', 'c'];
    const cache = { a: 'first', b: 'second', c: 'third' };
    assert.equal(draw(urls, 0, cache, 20), 'first');
    assert.equal(draw(urls, 9_200, cache, 20), 'second');
    assert.equal(draw(urls, 9_200, cache, 20), 'second');
    assert.equal(draw(urls, 9_250, cache, 20), 'third');
});

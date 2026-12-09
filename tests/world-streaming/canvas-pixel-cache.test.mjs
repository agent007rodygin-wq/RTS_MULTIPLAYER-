import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CanvasPixelLruCache } from '../../src/game/canvas/canvasPixelLruCache.js';

test('decoded canvas copies stay within a pixel budget', () => {
    const cache = new CanvasPixelLruCache(100);
    const first = {}, second = {}, third = {};
    const a = { width: 5, height: 10 }; // 50 pixels
    const b = { width: 5, height: 8 };  // 40 pixels
    const c = { width: 5, height: 6 };  // 30 pixels
    cache.set(first, 5, a);
    cache.set(second, 5, b);
    assert.equal(cache.get(first, 5), a); // protect the recently used copy
    cache.set(third, 5, c);
    assert.equal(cache.get(second, 5), undefined);
    assert.equal(cache.get(first, 5), a);
    assert.equal(cache.get(third, 5), c);
    assert.equal(cache.backingPixels, 80);
    assert.equal(cache.size, 2);

    cache.set(first, 5, { width: 2, height: 2 });
    assert.equal(cache.backingPixels, 34, 'replacing a canvas releases its previous backing pixels');
    cache.set({}, 100, { width: 20, height: 20 });
    assert.equal(cache.size, 2, 'an oversized canvas is drawn but is not retained');
});

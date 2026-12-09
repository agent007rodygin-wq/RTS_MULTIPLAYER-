import test from 'node:test';
import assert from 'node:assert/strict';
import { findLockedTrebuchetTarget, pickRenderedMonster } from '../src/game/trebuchetTargeting.js';

const monster = { id: 'yaga', x: 3, y: 4, hp: 20 };
const house = { id: 'house', x: 3, y: 4, hp: 80 };

test('the visible sprite can be selected above its ground tile', () => {
    const bounds = [{ id: monster.id, left: 10, top: 10, right: 90, bottom: 150 }];
    assert.equal(pickRenderedMonster(bounds, 53, 18, new Map([[monster.id, monster]])), monster);
});

test('impact follows the locked monster by ID after it moves', () => {
    const moved = { ...monster, x: 6, y: 4 };
    assert.equal(findLockedTrebuchetTarget([house, moved], monster.id, () => true), moved);
});

test('a lost, invalid or absent lock never transfers to the house', () => {
    assert.equal(findLockedTrebuchetTarget([house], monster.id, () => true), undefined);
    assert.equal(findLockedTrebuchetTarget([house, { ...monster, hp: 0 }], monster.id, () => true), undefined);
    assert.equal(findLockedTrebuchetTarget([house, { ...monster, isDestroying: true }], monster.id, () => true), undefined);
    assert.equal(findLockedTrebuchetTarget([house], house.id, () => false), undefined);
    assert.equal(findLockedTrebuchetTarget([house], undefined, () => true), undefined);
});

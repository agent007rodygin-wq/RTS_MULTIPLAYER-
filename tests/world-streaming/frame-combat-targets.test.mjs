import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFrameCombatTargets } from '../../src/game/monsters/frameCombatTargets.js';
import { findLockedTrebuchetTarget } from '../../src/game/trebuchetTargeting.js';

test('many city weapons share one world scan and preserve live target order', () => {
    const near = { id: 18001, monster: true, x: 5, hp: 20 };
    const equallyNear = { id: 18002, monster: true, x: 7, hp: 40 };
    const far = { id: 18003, monster: true, x: 60, hp: 30 };
    const buildings = [...Array.from({ length: 18000 }, (_, i) => ({ id: i })), near, equallyNear, far];
    let visited = 0;
    const index = buildFrameCombatTargets(buildings, record => { visited++; return record.monster; });
    for (let mortar = 0; mortar < 100; mortar++) {
        const ordered = index.monsters.filter(target => target.hp > 0 && Math.abs(target.x - 6) <= 8);
        assert.equal(ordered[0], near);
        assert.equal(ordered[1], equallyNear);
    }
    assert.equal(visited, buildings.length);
    const target = index.byId.get('18001');
    assert.equal(findLockedTrebuchetTarget([target], '18001', () => true), near);
    near.hp = 0;
    assert.equal(findLockedTrebuchetTarget([target], '18001', () => true), undefined);
    assert.equal(index.monsters.filter(target => target.hp > 0)[0], equallyNear);
});

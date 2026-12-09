import test from 'node:test';
import assert from 'node:assert/strict';
import { getMonsterChaseTarget } from '../../src/game/monsters/monsterTargetSelection.js';

test('Gorynych pursues another target when water and walls block any step toward the lilies', () => {
    const dragon = {id:'dragon', buildingId:70003, ownerId:'monster', x:10, y:10};
    const pond = {id:'pond', buildingId:400, ownerId:'player', x:12, y:10, hp:100};
    const building = {id:'building', buildingId:301, ownerId:'player', x:10, y:13, hp:100};
    const options = { validChaseMoves:[{x:10,y:11}, {x:9,y:10}] };
    assert.equal(getMonsterChaseTarget(dragon, [pond, building], [], options)?.id, building.id);
    assert.equal(getMonsterChaseTarget(dragon, [pond], [], options), null);
});

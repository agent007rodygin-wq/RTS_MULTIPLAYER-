import test from 'node:test';
import assert from 'node:assert/strict';
import * as movement from '../../src/game/monsters/monsterMovement.js';
import {getCardinalNeighborTiles} from '../../src/world.js';

test('all patrol types look beyond the first turn to escape a familiar loop', () => {
    const position = {x: 20, y: 20};
    const accessible = new Set(['20,20', '21,20', '21,21', '20,21', '22,20']);
    const canStep = ({x,y}) => accessible.has(`${x},${y}`);
    const recent = [{x:21,y:20}, {x:21,y:21}, {x:20,y:21}];
    const moves = getCardinalNeighborTiles(20,20,false).filter(canStep);
    const next = movement.planMonsterNavigation(position, moves, canStep, false, recent);
    assert.deepEqual([next.x,next.y], [21,20]);
});

test('a monster can start a detour away from its target and approach from a free side', () => {
    const position = {x: 20, y: 20};
    const accessible = new Set(['20,20', '19,20', '19,21', '19,22', '20,22', '21,22', '22,22']);
    const canStep = ({x,y}) => accessible.has(`${x},${y}`);
    const moves = getCardinalNeighborTiles(20,20,false).filter(canStep);
    const target = {x:22,y:21};
    const next = movement.planMonsterNavigation(position, moves, canStep, false, [], target);
    assert.deepEqual([next.x,next.y], [19,20]);
});

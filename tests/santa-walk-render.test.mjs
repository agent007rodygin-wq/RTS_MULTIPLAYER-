import assert from 'node:assert/strict';
import test from 'node:test';
import { getSantaSpriteOrigin } from '../src/game/monsters/santaWalkRendering.js';

test('Santa starts one tile behind and ends at the destination in all four directions', () => {
    for (const direction of [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }]) {
        const tileX = (direction.dx - direction.dy) * 120;
        const tileY = (direction.dx + direction.dy) * 60;
        const sourceX = (direction.dx - direction.dy) * 120;
        const sourceY = (direction.dx + direction.dy) * 60;
        const start = getSantaSpriteOrigin(480, 240, 120, 60, 1.2, direction, 0);
        const end = getSantaSpriteOrigin(480, 240, 120, 60, 1.2, direction, 1);
        const idle = getSantaSpriteOrigin(480, 240, 120, 60, 1.2, null, 1);

        assert.deepEqual(end, idle);
        assert.equal(idle.x + 215 * 1.2, 480);
        assert.equal(idle.y + 241 * 1.2, 240);
        assert.equal(start.x + (215 - sourceX) * 1.2, 480 - tileX);
        assert.equal(start.y + (241 - sourceY) * 1.2, 240 - tileY);
    }
});

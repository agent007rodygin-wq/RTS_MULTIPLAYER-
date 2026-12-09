import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

test('the map marks the damaged road for any viewer and removes the marker after repair', () => {
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    const start = app.indexOf('                const rawMaxHp', app.indexOf('const damagedGroundTiles'));
    const end = app.indexOf('                if (!isTransportTile', start);
    const code = `{ ${app.slice(start, end)} }`;
    for (const ownerId of ['viewer', 'another-player']) {
        const damagedGroundTiles = [];
        const context = {
            screenX: 120, screenY: 80, damagedGroundTiles,
            buildingInfo: { id: 50001, stats: { durability: 88 } },
            entity: { ownerId, hp: 82 }, isRoadLikeEntity: id => id === 50001,
        };
        vm.runInNewContext(code, context);
        assert.equal(damagedGroundTiles.length, 1);
        assert.equal(damagedGroundTiles[0].health, 82 / 88);
        assert.equal(damagedGroundTiles[0].x, 120);
        damagedGroundTiles.length = 0;
        context.entity.hp = 88;
        vm.runInNewContext(code, context);
        assert.equal(damagedGroundTiles.length, 0);
    }
});

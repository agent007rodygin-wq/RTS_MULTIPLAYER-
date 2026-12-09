import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildRailTiles} from '../../src/game/railway/railWorld.js';
import {planRailTrip} from '../../src/game/railway/railRoute.js';

test('ordinary rails use neighbour topology and ignore dead or unfinished tiles', () => {
    const rails = buildRailTiles([
        {x:0,y:0,buildingId:50008}, {x:1,y:0,buildingId:500081},
        {x:1,y:1,buildingId:500082}, {x:2,y:0,buildingId:50008,hp:0},
        {x:0,y:-1,buildingId:50008,isConstructing:true},
        {x:-1,y:0,buildingId:50005},
    ]);
    assert.deepEqual(rails, [{x:0,y:0,mask:2},{x:1,y:0,mask:12},{x:1,y:1,mask:1}]);
});

test('fixed switch ports prevent a connection through the untracked side', () => {
    const rails = buildRailTiles([
        {x:0,y:0,buildingId:50008}, {x:1,y:0,buildingId:5000811},
        {x:1,y:1,buildingId:50008},
    ]);
    assert.equal(rails[1].mask,11);
    assert.equal(planRailTrip(rails,{x:-1,y:0},[{x:1,y:2}]),null);
});

test('every static railway graphic uses its defined sides', () => {
    const masks = [11,14,13,7,11,14,13,7,15,9,6];
    const ids = [5000811,5000812,5000813,5000814,5000815,5000816,5000817,5000818,5000823,5000824,5000825];
    assert.deepEqual(buildRailTiles(ids.map((buildingId,x)=>({x,y:0,buildingId}))).map(tile=>tile.mask), masks);
});

test('railway bridges connect both banks along their track axis only', () => {
    for (const [buildingId, mask, dx, dy] of [
        [5000826, 5, 0, 1], [5000827, 10, 1, 0],
        [5000828, 5, 0, 1], [5000829, 10, 1, 0],
    ]) {
        const bridge = {x:10, y:10, buildingId};
        const banks = [-1, 1].map(sign => ({
            x:10 + sign * dx, y:10 + sign * dy, buildingId:50008,
        }));
        const side = {x:10 + dy, y:10 + dx, buildingId:50008};
        const tiles = buildRailTiles([bridge, ...banks, side]);
        assert.equal(tiles[0].mask, mask);
        assert.ok(tiles[1].mask && tiles[2].mask);
        assert.equal(tiles[3].mask, 0);
        const station = {x:10 - 2 * dx, y:10 - 2 * dy};
        const destination = {x:10 + 2 * dx, y:10 + 2 * dy};
        assert.ok(planRailTrip(tiles, station, [destination]));
        assert.equal(planRailTrip(buildRailTiles([{...bridge, isConstructing:true}, ...banks]), station, [destination]), null);
    }
});

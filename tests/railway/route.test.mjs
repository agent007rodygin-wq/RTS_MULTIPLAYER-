import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planRailTrip } from '../../src/game/railway/railRoute.js';

const station = {x: -1, y: 0};
const source = {x: 1, y: -1};
const factory = {x: 2, y: 2, width: 2};
const rails = [
    {x: 0, y: 0, mask: 2},
    {x: 1, y: 0, mask: 10},
    {x: 2, y: 0, mask: 12},
    {x: 2, y: 1, mask: 1},
];

test('visits targets in order and returns to the same station platform', () => {
    const trip = planRailTrip(rails, station, [source, factory]);
    assert.deepEqual(trip.stops, [1, 3, 6]);
    assert.deepEqual(trip.path.map(({x,y}) => [x,y]), [[0,0],[1,0],[2,0],[2,1],[2,0],[1,0],[0,0]]);
});

test('refuses a rail edge with a missing connection on the other tile', () => {
    const broken = rails.map(tile => tile.x === 2 && tile.y === 0 ? {...tile, mask: 4} : tile);
    assert.equal(planRailTrip(broken, station, [source, factory]), null);
});

test('uses a connected platform when another side of the station is isolated', () => {
    assert.equal(planRailTrip([{x:-1,y:-1,mask:0}, ...rails], station, [factory]).path[0].x, 0);
});

test('can serve consecutive buildings at the same stopping tile', () => {
    const trip = planRailTrip(rails, station, [source, {x:1,y:1}]);
    assert.deepEqual(trip.stops, [1, 1, 2]);
});

test('handles the edge of a multi-tile destination footprint', () => {
    const trip = planRailTrip(rails, station, [{x:2,y:-2,height:2}]);
    assert.deepEqual(trip.stops, [2, 4]);
});

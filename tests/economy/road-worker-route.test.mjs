import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    advanceRoadWorkerRoute,
    createRoadWorkerRoute,
    getAdjacentOwnedRoads,
    getNextRoadWorkerTile,
    ROAD_WORKER_HOP_MS,
} from '../../src/game/economy/roadWorkerRoute.js';

test('find adjacent owned road cells only from the supplied owned-road index', () => {
    const roads = new Set(['4,5', '5,5', '3,5']);
    assert.deepEqual(getAdjacentOwnedRoads({ x: 5, y: 5 }, roads), [{ x: 4, y: 5 }]);
});

test('route step never revisits recent cells or takes a blocked branch', () => {
    const roads = new Set(['1,0', '0,1', '-1,0', '0,-1', '2,0']);
    assert.deepEqual(getNextRoadWorkerTile({
        current: { x: 0, y: 0 },
        previous: [{ x: 1, y: 0 }, { x: 0, y: -1 }],
        roads,
        blocked: new Set(['0,1']),
    }), { x: -1, y: 0 });
});

function makeWorld({ roads, targets = [], ownerId = 'player', normalized = value => value }) {
    const roadKeys = new Set(roads.map(tile => `${tile.x},${tile.y}`));
    const targetByPosition = new Map(targets.map(target => [`${target.x},${target.y}`, target]));
    return {
        ownerId,
        normalize: normalized,
        neighbours(tile) {
            return [
                normalized({ x: tile.x, y: tile.y - 1 }),
                normalized({ x: tile.x + 1, y: tile.y }),
                normalized({ x: tile.x, y: tile.y + 1 }),
                normalized({ x: tile.x - 1, y: tile.y }),
            ];
        },
        direction(from, to) { return { x: to.x - from.x, y: to.y - from.y }; },
        getAt(tile) { return targetByPosition.get(`${tile.x},${tile.y}`); },
        isRoad(tile) { return roadKeys.has(`${tile.x},${tile.y}`); },
        canService(target) { return target.ready === true; },
        service(target) { if (!target.ready) return false; target.ready = false; target.collections++; return true; },
    };
}

function tick(route, world, time) {
    return advanceRoadWorkerRoute(route, time, world);
}

test('ready building on route is collected once, and arrow returns to road', () => {
    const target = { id: 'garden', x: 1, y: 0, ready: true, collections: 0 };
    const world = makeWorld({ roads: [{ x: 0, y: 0 }, { x: 0, y: 1 }], targets: [target] });
    let route = createRoadWorkerRoute({ id: 'source', x: 0, y: -1 }, { x: 0, y: 0 }, 'player', 0);
    route.direction = { x: 0, y: 1 };
    route = tick(route, world, ROAD_WORKER_HOP_MS);
    assert.equal(route.phase, 'building');
    route = tick(route, world, ROAD_WORKER_HOP_MS * 2);
    assert.equal(target.collections, 1);
    assert.equal(route.phase, 'return');
    route = tick(route, world, ROAD_WORKER_HOP_MS * 3);
    assert.equal(route.phase, 'road');
    assert.equal(route.emptySteps, 0);
    assert.deepEqual(route.history, [{ x: 0, y: 0 }]);
});

test('three empty road steps terminate route; successful service resets the count', () => {
    const target = { id: 'workshop', x: 0, y: 1, ready: true, collections: 0 };
    const roads = [0, 1, 2, 3, 4].map(x => ({ x, y: 0 }));
    const world = makeWorld({ roads, targets: [target] });
    let route = createRoadWorkerRoute({ id: 'source', x: -1, y: 0 }, roads[0], 'player', 0);
    route.direction = { x: 1, y: 0 };
    route = tick(route, world, ROAD_WORKER_HOP_MS);
    assert.equal(route.phase, 'building');
    route = tick(route, world, ROAD_WORKER_HOP_MS * 2);
    assert.equal(route.emptySteps, 0);
    route = tick(route, world, ROAD_WORKER_HOP_MS * 3);
    route = tick(route, world, ROAD_WORKER_HOP_MS * 4);
    route = tick(route, world, ROAD_WORKER_HOP_MS * 5);
    assert.equal(route.emptySteps, 2);
    route = tick(route, world, ROAD_WORKER_HOP_MS * 6);
    assert.equal(route, null);
});

test('world owner mismatch and road removal stop the route', () => {
    let route = createRoadWorkerRoute({ id: 'source', x: 0, y: 0 }, { x: 1, y: 0 }, 'player', 0);
    assert.equal(tick(route, makeWorld({ roads: [{ x: 1, y: 0 }], ownerId: 'other' }), 1000), null);
    route = createRoadWorkerRoute({ id: 'source', x: 0, y: 0 }, { x: 1, y: 0 }, 'player', 0);
    assert.equal(tick(route, makeWorld({ roads: [] }), 1000), null);
});

test('directional mode right only moves rightwards on screen and stops when right path ends', () => {
    // Roads at (0,0), (1,0) [right], and (-1,0) [left]
    const roads = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }];
    const targetRight = { id: 'rightTarget', x: 1, y: 1, ready: true, collections: 0 };
    const targetLeft = { id: 'leftTarget', x: -1, y: 1, ready: true, collections: 0 };
    const world = makeWorld({ roads, targets: [targetRight, targetLeft] });

    let route = createRoadWorkerRoute({ id: 'source', x: 0, y: 1 }, { x: 0, y: 0 }, 'player', 0, 'right');
    // First step moves from (0,0) to (1,0) [strictly rightwards (dx - dy = 1 > 0)]
    route = tick(route, world, ROAD_WORKER_HOP_MS);
    assert.equal(route.road.x, 1);
    assert.equal(route.road.y, 0);

    // Servicing right target adjacent to (1,0)
    route = tick(route, world, ROAD_WORKER_HOP_MS * 2);
    assert.equal(route.phase, 'building');
    assert.equal(route.targetId, 'rightTarget');
    route = tick(route, world, ROAD_WORKER_HOP_MS * 3);
    assert.equal(targetRight.collections, 1);

    // Returns to road
    route = tick(route, world, ROAD_WORKER_HOP_MS * 4);
    // Since there are no further road cells going right, route terminates without turning left!
    assert.equal(route, null);
    assert.equal(targetLeft.collections, 0);
});

test('directional mode left only moves leftwards on screen and stops when left path ends', () => {
    // Roads at (0,0), (1,0) [right], and (-1,0) [left]
    const roads = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }];
    const targetLeft = { id: 'leftTarget', x: -1, y: 1, ready: true, collections: 0 };
    const targetRight = { id: 'rightTarget', x: 1, y: 1, ready: true, collections: 0 };
    const world = makeWorld({ roads, targets: [targetLeft, targetRight] });

    let route = createRoadWorkerRoute({ id: 'source', x: 0, y: 1 }, { x: 0, y: 0 }, 'player', 0, 'left');
    // First step moves from (0,0) to (-1,0) [strictly leftwards (dx - dy = -1 < 0)]
    route = tick(route, world, ROAD_WORKER_HOP_MS);
    assert.equal(route.road.x, -1);
    assert.equal(route.road.y, 0);

    // Servicing left target adjacent to (-1,0)
    route = tick(route, world, ROAD_WORKER_HOP_MS * 2);
    assert.equal(route.phase, 'building');
    assert.equal(route.targetId, 'leftTarget');
    route = tick(route, world, ROAD_WORKER_HOP_MS * 3);
    assert.equal(targetLeft.collections, 1);

    // Returns to road
    route = tick(route, world, ROAD_WORKER_HOP_MS * 4);
    // Terminates without turning right!
    assert.equal(route, null);
    assert.equal(targetRight.collections, 0);
});

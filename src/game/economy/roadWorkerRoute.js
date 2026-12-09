const DIRECTIONS = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
];

/** @param {{x:number,y:number}} origin @param {Set<string>} roads @param {Set<string>} [excluded] */
export function getAdjacentOwnedRoads(origin, roads, excluded = new Set()) {
    return DIRECTIONS
        .map(direction => ({ x: origin.x + direction.x, y: origin.y + direction.y }))
        .filter(tile => roads.has(`${tile.x},${tile.y}`) && !excluded.has(`${tile.x},${tile.y}`));
}

/** @param {{current:{x:number,y:number},previous:{x:number,y:number}[],roads:Set<string>,blocked?:Set<string>,direction?:{x:number,y:number}}} params */
export function getNextRoadWorkerTile(params) {
    const { current, previous, roads, blocked = new Set(), direction } = params;
    const candidates = DIRECTIONS
        .map(direction => ({ x: current.x + direction.x, y: current.y + direction.y }))
        .filter(tile => {
            const key = `${tile.x},${tile.y}`;
            return roads.has(key) && !blocked.has(key) && !previous.some(p => p.x === tile.x && p.y === tile.y);
        });
    if (!direction) return candidates[0];
    return candidates.find(tile => tile.x - current.x === direction.x && tile.y - current.y === direction.y) || candidates[0];
}

export const ROAD_WORKER_HOP_MS = 150;

// The controller owns only the local visual route. The caller owns all game data
// and revalidates ownership, readiness and affordability at every landing.
export function createRoadWorkerRoute(source, firstRoad, ownerId, now, mode = 'free') {
    return {
        ownerId,
        from: { x: source.x, y: source.y },
        to: { x: firstRoad.x, y: firstRoad.y },
        road: { x: firstRoad.x, y: firstRoad.y },
        phase: 'road',
        startedAt: now,
        history: [],
        serviced: new Set([String(source.id)]),
        emptySteps: 0,
        targetId: null,
        mode,
        isFirstRoadStep: true,
        direction: { x: firstRoad.x - source.x, y: firstRoad.y - source.y },
    };
}

export function advanceRoadWorkerRoute(route, now, world) {
    if (!route || route.ownerId !== world.ownerId || !world.isRoad(route.road)) return null;
    if (now - route.startedAt < ROAD_WORKER_HOP_MS) return route;

    const hop = (to, phase) => {
        route.from = route.to;
        route.to = { x: to.x, y: to.y };
        route.phase = phase;
        route.startedAt = now; // no catch-up burst after a suspended tab
        return route;
    };

    if (route.phase === 'building') {
        const target = world.getAt(route.to);
        if (target && String(target.id) === route.targetId && world.canService(target) && world.service(target)) {
            route.emptySteps = 0;
        }
        route.serviced.add(route.targetId);
        return hop(route.road, 'return');
    }

    if (route.phase === 'road') {
        route.history.push({ ...route.road });
        if (route.history.length > 50) route.history.shift();
        route.emptySteps++;
    }

    // Try all immediate neighbours before leaving this road cell.
    for (const tile of world.neighbours(route.road)) {
        const target = world.getAt(tile);
        if (target && !route.serviced.has(String(target.id)) && world.canService(target)) {
            route.targetId = String(target.id);
            return hop(tile, 'building');
        }
    }
    if (route.emptySteps >= 3) return null;

    const allRoadCandidates = world.neighbours(route.road).filter(tile =>
        world.isRoad(tile) && !route.history.some(p => p.x === tile.x && p.y === tile.y),
    );
    if (!allRoadCandidates.length) return null;

    let candidates = allRoadCandidates;
    const mode = route.mode || 'free';

    if (mode === 'right') {
        // Must move to the right on screen: (dx - dy) > 0
        candidates = allRoadCandidates.filter(tile => {
            const d = world.direction(route.road, tile);
            return (d.x - d.y) > 0;
        });
    } else if (mode === 'left') {
        // Must move to the left on screen: (dx - dy) < 0
        candidates = allRoadCandidates.filter(tile => {
            const d = world.direction(route.road, tile);
            return (d.x - d.y) < 0;
        });
    } else if (mode === 'straight' && !route.isFirstRoadStep) {
        // Must continue in the established road direction
        candidates = allRoadCandidates.filter(tile => {
            const d = world.direction(route.road, tile);
            return d.x === route.direction.x && d.y === route.direction.y;
        });
    }

    if (!candidates.length) return null;

    // Prefer keeping straight in current direction if available among candidates
    const next = (!route.isFirstRoadStep && route.direction)
        ? candidates.find(tile => {
            const expected = world.normalize({ x: route.road.x + route.direction.x, y: route.road.y + route.direction.y });
            return tile.x === expected.x && tile.y === expected.y;
        }) || candidates[0]
        : candidates[0];

    if (!next) return null;
    route.isFirstRoadStep = false;
    // Use the unwrapped cardinal displacement, including across a world seam.
    route.direction = world.direction(route.road, next);
    route.road = { ...next };
    return hop(next, 'road');
}

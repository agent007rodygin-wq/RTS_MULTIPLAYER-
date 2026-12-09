export type TaxiClass = 'standard' | 'comfort' | 'minivan';
type Tile = {x: number; y: number};
type Stop = Tile & {id: string; name: string; purpose?: string};
export type TaxiWorld = {
    road: (tile: Tile) => boolean;
    connects?: (from: Tile, to: Tile) => boolean;
    bridge?: (tile: Tile) => boolean;
    paved: (tile: Tile) => boolean;
    loaded?: (tile: Tile) => boolean;
    stop: (tile: Tile) => Stop | undefined;
    wrapTile?: (tile: Tile) => Tile;
};
type Phase = 'waiting' | 'pickup' | 'ride';
type Ride = {name: string; reason: string; from: Stop; to: Stop; requested: number; pickedUp?: number};
export type TaxiVehicle = {
    id: string; owner: string; depot: string; depotTile?: Tile; kind: TaxiClass; number: number; phase: Phase;
    tile: Tile; next?: Tile; started: number; due: number; pausedAt?: number; path: Tile[]; ride?: Ride; heading: number; lastBridgeAt?: number;
    queuedAt?: Tile; previousTile?: Tile; blockedSince?: number; stalledSince?: number; ghostUntil?: number; reversing?: boolean; yielding?: boolean;
    stepFrom?: number; stepTo?: number; entryHeading?: number;
    entryTurn?: number; exitTurn?: number; pendingTurn?: number; pendingHeading?: number;
    courtesyUntil?: number; courtesyReturn?: boolean; courtesyExtend?: boolean; courtesyRetryAt?: number;
};
type Stats = {
    trips: number; failed: number; quickTrips: number; pickupMs: number; fare: number; rating: number;
    pavedBaseline?: number; streetRequestDone: boolean; lastReview?: string;
};

const MAX_SEARCH_TILES = 384;
const BRIDGE_REPOSITION_INTERVAL_MS = 30000;
const TRAFFIC_RETRY_MS = 250;
const YIELD_AFTER_MS = 750;
const STEP_MS = {standard: 640, comfort: 550, minivan: 730};
const SIZE = {standard: 11, comfort: 15, minivan: 19};
const STANDARD_FRAME = 192;
const FRONT_LANE_OFFSET = .181;
const REAR_LANE_OFFSET = .105;
const BUMPER_GAP = .012;
const CAR_LENGTH = {standard: .485, comfort: .495, minivan: .53};
const CAR_WIDTH = {standard: .18, comfort: .20, minivan: .23};
const rightSide = [{x: 0, y: 1}, {x: -1, y: 0}, {x: 0, y: -1}, {x: 1, y: 0}];
const taxiAtlases = new Map<string, HTMLImageElement>();

function taxiAtlas(file: string) {
    let image = taxiAtlases.get(file);
    if (!image) {
        image = new Image();
        image.src = `/Gui/TaxiGui/01_ART/${file}.webp`;
        taxiAtlases.set(file, image);
    }
    return image;
}
const CORNER_CUT = .34;
const straight = [{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1}];

function taxiHeading(from: Tile, to: Tile) {
    if (to.x !== from.x) return to.x > from.x ? 0 : 2;
    return to.y > from.y ? 1 : 3;
}
const RIDERS = ['Анна', 'Марк', 'София', 'Иван', 'Лида', 'Тимур'];
const REASONS = ['На работу', 'Домой после смены', 'За покупками', 'В гости', 'За урожаем'];
const vehicles = new Map<string, TaxiVehicle>();
const statsByDepot = new Map<string, Stats>();
const listeners = new Set<() => void>();
let revision = 0;
const hits: {id: string; x: number; y: number; halfWidth: number; top: number; bottom: number}[] = [];

export const taxiRevision = () => revision;
export const watchTaxiService = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
function publish() {
    revision++;
    listeners.forEach(listener => listener());
}
const key = ({x, y}: Tile) => `${x},${y}`;
const neighbors = ({x, y}: Tile) => [{x: x + 1, y}, {x: x - 1, y}, {x, y: y + 1}, {x, y: y - 1}];
const depotKey = (owner: string, depot: string) => `${owner}:${depot}`;
export const taxiId = (owner: string, depot: string, kind: TaxiClass, number: number) =>
    `${depotKey(owner, depot)}:${kind}:${number}`;

export function taxiStats(owner: string, depot: string): Stats {
    const id = depotKey(owner, depot);
    const cached = statsByDepot.get(id);
    if (cached) return cached;
    let saved: Partial<Stats> = {};
    try { saved = JSON.parse(localStorage.getItem(`basingse-taxi-stats:${id}`) || 'null') ?? {}; } catch { /* Session fallback. */ }
    const stats = {trips: 0, failed: 0, quickTrips: 0, pickupMs: 0, fare: 0, rating: 5, streetRequestDone: false, ...saved};
    statsByDepot.set(id, stats);
    return stats;
}

function saveStats(owner: string, depot: string, stats: Stats) {
    try { localStorage.setItem(`basingse-taxi-stats:${depotKey(owner, depot)}`, JSON.stringify(stats)); } catch { /* Session fallback. */ }
    publish();
}

function network(start: Tile, world: TaxiWorld, avoid?: string) {
    const wrap = world.wrapTile ?? ((t: Tile) => t);
    const wkey = (t: Tile) => key(wrap(t));
    const tiles = [start];
    const previous = new Map<string, Tile | null>([[wkey(start), null]]);
    const stops = new Map<string, {stop: Stop; curb: Tile; acrossBridge: boolean}>();
    const beyondBridge = new Set<string>();
    let farBank: Tile | undefined;
    const examined = new Set<string>();
    let paved = 0;
    for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        if (world.paved(tile)) paved++;
        const onBridge = world.bridge?.(tile) === true;
        const acrossBridge = beyondBridge.has(wkey(tile));
        for (const next of neighbors(tile)) {
            const id = wkey(next);
            if (id === avoid || examined.has(id) || previous.has(id)) continue;
            if (world.road(next)) {
                if (world.connects && !world.connects(tile, next)) continue;
                if (tiles.length >= MAX_SEARCH_TILES) continue;
                previous.set(id, tile);
                if (acrossBridge || (onBridge && !world.bridge?.(next))) {
                    beyondBridge.add(id);
                    farBank ??= next;
                }
                tiles.push(next);
            } else {
                if (onBridge || (world.connects && !world.connects(tile, next))) continue;
                examined.add(id);
                const stop = world.stop(next);
                if (stop && !stops.has(stop.id)) stops.set(stop.id, {stop, curb: wrap(tile), acrossBridge});
            }
        }
    }
    const pathTo = (end: Tile) => {
        const path: Tile[] = [];
        for (let tile: Tile | null | undefined = end; tile && previous.get(wkey(tile)); tile = previous.get(wkey(tile))) {
            path.push(wrap(tile));
        }
        return path.reverse();
    };
    return {stops: [...stops.values()], pathTo, paved, farBank: farBank ? wrap(farBank) : undefined};
}

export const findTaxi = (id: string) => vehicles.get(id);
export const taxisOnLine = (owner: string, depot: string) =>
    [...vehicles.values()].filter(taxi => taxi.owner === owner && taxi.depot === depot).length;

export function launchTaxi(owner: string, depot: string, origin: Tile, kind: TaxiClass, number: number, limit: number, world: TaxiWorld, now = Date.now()) {
    const id = taxiId(owner, depot, kind, number);
    if (vehicles.has(id)) return true;
    const exits = taxiDepotExits(origin, world);
    if (!exits.length || taxisOnLine(owner, depot) >= limit) return false;
    const traffic = occupiedTaxiTiles(owner, now);
    const freeExit = exits.find(exit => !traffic.has(key(exit)));
    const tile = freeExit ?? exits[0];
    const stats = taxiStats(owner, depot);
    if (stats.pavedBaseline === undefined) {
        stats.pavedBaseline = network(tile, world).paved;
        saveStats(owner, depot, stats);
    }
    vehicles.set(id, {id, owner, depot, depotTile: {x: origin.x, y: origin.y}, tile, kind, number, phase: 'waiting', started: now, due: now + 2200 + Math.random() * 2000, path: [], heading: exitHeading(tile, origin, world),
        queuedAt: freeExit ? undefined : origin});
    publish();
    return true;
}

function finish(taxi: TaxiVehicle, success: boolean, review: string, now: number) {
    const stats = taxiStats(taxi.owner, taxi.depot);
    if (success && taxi.ride?.pickedUp !== undefined) {
        const wait = taxi.ride.pickedUp - taxi.ride.requested;
        stats.trips++;
        if (wait <= 12000) stats.quickTrips++;
        stats.pickupMs += wait;
        stats.fare += {standard: 35, comfort: 55, minivan: 75}[taxi.kind];
        stats.rating = Math.min(5, Math.max(1, stats.rating + (wait > 12000 ? -.12 : .04)));
    } else {
        stats.failed++;
        stats.rating = Math.max(1, stats.rating - .2);
    }
    if (success && stats.quickTrips === 3 && taxi.ride?.pickedUp !== undefined &&
        taxi.ride.pickedUp - taxi.ride.requested <= 12000) {
        stats.rating = Math.min(5, stats.rating + .1);
        review = 'Жители отметили три быстрые подачи и повысили оценку службы.';
    }
    stats.lastReview = review;
    taxi.ride = undefined;
    taxi.phase = 'waiting';
    taxi.path = [];
    taxi.next = undefined;
    taxi.due = now + 4500 + Math.random() * 3000;
    saveStats(taxi.owner, taxi.depot, stats);
}

export function stopTaxi(id: string, now = Date.now()) {
    const taxi = vehicles.get(id);
    if (!taxi) return;
    vehicles.delete(id);
    if (taxi.ride) finish(taxi, false, 'Машину сняли с линии во время заказа.', now);
    else publish();
}

function taxiDepotExits(origin: Tile, world: TaxiWorld) {
    return neighbors(origin).filter(tile => !world.bridge?.(tile) && world.road(tile) &&
        (!world.connects || world.connects(origin, tile)));
}

type RemoteTraffic = { remoteOwner: string; tile: Tile; heading: number; intent?: Tile };

function occupiedTaxiTiles(owner: string, now: number) {
    const traffic = new Map<string, TaxiVehicle | RemoteTraffic>();
    for (const [remoteOwner, fleet] of remoteTaxis) {
        if (remoteOwner === owner || now - fleet.seenAt > REMOTE_TAXI_TTL_MS) continue;
        for (const pose of fleet.poses) {
            const {x, y, heading} = sampleRemoteTaxi(pose, Math.max(0, now - fleet.seenAt));
            const start = {x: Math.floor(x + 1e-6), y: Math.floor(y + 1e-6)};
            const end = {x: Math.ceil(x - 1e-6), y: Math.ceil(y - 1e-6)};
            traffic.set(key(start), {remoteOwner, tile: start, heading, intent: pose.intent});
            if (key(start) !== key(end)) traffic.set(key(end), {remoteOwner, tile: end, heading});
        }
    }
    for (const taxi of vehicles.values()) {
        if (taxi.owner !== owner || taxi.queuedAt) continue;
        traffic.set(key(taxi.tile), taxi);
        if (taxi.next) traffic.set(key(taxi.next), taxi);
    }
    return traffic;
}

function exitHeading(tile: Tile, depot: Tile, world: TaxiWorld) {
    const road = neighbors(tile).find(next => world.road(next) && (!world.connects || world.connects(tile, next)));
    return road ? taxiHeading(tile, road) : taxiHeading(depot, tile);
}

function laneOffset(heading: number) {
    const side = rightSide[heading];
    const offset = heading < 2 ? FRONT_LANE_OFFSET : REAR_LANE_OFFSET;
    return {x: side.x * offset, y: side.y * offset};
}

function readLane(lane: Tile | undefined, limit = FRONT_LANE_OFFSET) {
    return lane && Number.isFinite(lane.x) && Number.isFinite(lane.y) &&
        Math.abs(lane.x) + Math.abs(lane.y) <= limit + .001 ? {x: lane.x, y: lane.y} : undefined;
}

function lerpTile(from: Tile, to: Tile, progress: number) {
    return {x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress};
}

function turnSample(corner: Tile, incoming: number, outgoing: number, t: number) {
    const before = straight[incoming];
    const after = straight[outgoing];
    const a = laneOffset(incoming);
    const b = laneOffset(outgoing);
    const start = {x: corner.x + a.x - before.x * CORNER_CUT, y: corner.y + a.y - before.y * CORNER_CUT};
    const end = {x: corner.x + b.x + after.x * CORNER_CUT, y: corner.y + b.y + after.y * CORNER_CUT};
    const control = {x: corner.x + a.x + b.x, y: corner.y + a.y + b.y};
    const left = lerpTile(start, control, t);
    const right = lerpTile(control, end, t);
    const turn = (outgoing - incoming + 4) % 4 === 1 ? 1 : -1;
    const yaw = Math.atan2(right.y - left.y, right.x - left.x);
    const amount = Math.abs(Math.atan2(Math.sin(yaw - incoming * Math.PI / 2), Math.cos(yaw - incoming * Math.PI / 2))) / (Math.PI / 2);
    return {position: lerpTile(left, right, t), yaw, turn: {heading: incoming, sign: turn, amount}};
}

export function stepGeometry(from: Tile, to: Tile, heading: number, p: number, entry?: number, exit?: number) {
    if (entry !== undefined && p < CORNER_CUT) return turnSample(from, entry, heading, .5 + .5 * p / CORNER_CUT);
    if (exit !== undefined && p > 1 - CORNER_CUT) {
        return turnSample(to, heading, exit, .5 * (p - (1 - CORNER_CUT)) / CORNER_CUT);
    }
    const lane = laneOffset(heading);
    const center = lerpTile(from, to, p);
    return {position: {x: center.x + lane.x, y: center.y + lane.y}, yaw: heading * Math.PI / 2, turn: undefined};
}

function withGeometry(pose: TaxiMapPose, geometry: ReturnType<typeof stepGeometry>): TaxiMapPose {
    return {...pose, lane: {x: geometry.position.x - pose.x, y: geometry.position.y - pose.y},
        yaw: geometry.yaw, turn: geometry.turn};
}

function upcomingTurn(origin: Tile, heading: number, next?: Tile) {
    if (!next) return undefined;
    const exit = taxiHeading(origin,next);
    return exit % 2 !== heading % 2 ? exit : undefined;
}

function physicalTaxiPose(pose: TaxiMapPose) {
    const lane = pose.lane ?? laneOffset(pose.heading);
    return {...pose, x: pose.x + lane.x, y: pose.y + lane.y};
}

export type RoadVehiclePose = Pick<TaxiMapPose, 'x' | 'y' | 'heading' | 'yaw' | 'kind'>;
let retroRoadPoses: RoadVehiclePose[] = [];
export function setRetroRoadPoses(poses: RoadVehiclePose[]) {
    retroRoadPoses = poses;
}
export function roadTaxiPoses(owner: string, now: number): RoadVehiclePose[] {
    return Array.from(taxiMapPoses(owner, now), ({pose}) => physicalTaxiPose(pose));
}

function axisOverlapDepth(
    a: RoadVehiclePose,
    b: RoadVehiclePose,
    yawA: number,
    yawB: number,
    dx: number,
    dy: number,
    axis: number
) {
    const extentA = (Math.abs(Math.cos(yawA - axis)) * CAR_LENGTH[a.kind] +
        Math.abs(Math.sin(yawA - axis)) * CAR_WIDTH[a.kind]) / 2;
    const extentB = (Math.abs(Math.cos(yawB - axis)) * CAR_LENGTH[b.kind] +
        Math.abs(Math.sin(yawB - axis)) * CAR_WIDTH[b.kind]) / 2;
    return extentA + extentB + BUMPER_GAP - Math.abs(dx * Math.cos(axis) + dy * Math.sin(axis));
}

export function taxiOverlapDepth(a: RoadVehiclePose, b: RoadVehiclePose) {
    const yawA = a.yaw ?? a.heading * Math.PI / 2;
    const yawB = b.yaw ?? b.heading * Math.PI / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d1 = axisOverlapDepth(a, b, yawA, yawB, dx, dy, yawA);
    if (d1 <= 0) return d1;
    const d2 = axisOverlapDepth(a, b, yawA, yawB, dx, dy, yawA + Math.PI / 2);
    if (d2 <= 0) return d2;
    const d3 = axisOverlapDepth(a, b, yawA, yawB, dx, dy, yawB);
    if (d3 <= 0) return d3;
    const d4 = axisOverlapDepth(a, b, yawA, yawB, dx, dy, yawB + Math.PI / 2);
    return Math.min(d1, d2, d3, d4);
}

function overlapsTaxi(a: TaxiMapPose, b: TaxiMapPose) {
    return taxiOverlapDepth(a,b) > 0;
}

function junctionHasPriorityTraffic(taxi: TaxiVehicle, intersection: Tile, incoming: number,
    owner: string, now: number, world: TaxiWorld) {
    const arms = neighbors(intersection).filter(tile => world.road(tile) &&
        (!world.connects || world.connects(intersection, tile)));
    if (arms.length < 3) return false;
    for (const other of vehicles.values()) {
        if (other === taxi || other.owner !== owner || other.queuedAt || other.pausedAt !== undefined) continue;
        const next = other.next ?? other.path[0];
        if (!next || (!other.next && other.due > now + TRAFFIC_RETRY_MS)) continue;
        const direction = taxiHeading(other.tile, next);
        if (direction % 2 === incoming % 2 || direction !== other.heading) continue;
        const onJunction = key(other.tile) === key(intersection);
        if (onJunction || key(next) === key(intersection)) return true;
    }
    for (const [remoteOwner, fleet] of remoteTaxis) {
        if (remoteOwner === owner || now - fleet.seenAt > REMOTE_TAXI_TTL_MS) continue;
        for (const pose of fleet.poses) {
            if (!pose.route?.length) continue;
            const current = sampleRemoteTaxi(pose, Math.max(0, now - fleet.seenAt));
            if (current.moving && current.heading % 2 !== incoming % 2 &&
                Math.abs(current.x - intersection.x) + Math.abs(current.y - intersection.y) < 1.1) return true;
        }
    }
    return false;
}

function safeStepEnd(taxi: TaxiVehicle, next: Tile, from: number, entryHeading: number,
    heading: number, now: number, world: TaxiWorld, retreat = false, backing = false) {
    let limit = retreat ? 0 : 1;
    if (!retreat && !backing && taxi.ghostUntil && now < taxi.ghostUntil) return limit;
    const entry = backing ? undefined : taxi.next ? taxi.entryTurn : taxi.pendingTurn;
    const exit = backing ? undefined : taxi.next ? taxi.exitTurn : upcomingTurn(next, heading, taxi.path[1]);
    if (!retreat && !backing && !taxi.previousTile && entryHeading % 2 !== heading % 2 &&
        junctionHasPriorityTraffic(taxi, taxi.tile, entryHeading, taxi.owner, now, world)) return from;
    const after = taxi.next ? taxi.path[0] : taxi.path[1];
    if (!retreat && !backing && after && taxiHeading(next, after) % 2 !== heading % 2 &&
        junctionHasPriorityTraffic(taxi, next, heading, taxi.owner, now, world)) {
        limit = Math.max(from, .34);
    }

    const nearby = [...vehicles.values()].filter(other => other !== taxi && other.owner === taxi.owner &&
        !other.queuedAt && Math.abs(other.tile.x - taxi.tile.x) <= 2 && Math.abs(other.tile.y - taxi.tile.y) <= 2);
    const remotes: {pose: SharedTaxiPose; age: number}[] = [];
    for (const [owner, fleet] of remoteTaxis) {
        const age = now - fleet.seenAt;
        if (owner === taxi.owner || age > REMOTE_TAXI_TTL_MS) continue;
        for (const pose of fleet.poses) {
            const current = sampleRemoteTaxi(pose, Math.max(0, age));
            if (Math.abs(current.x - taxi.tile.x) <= 2 && Math.abs(current.y - taxi.tile.y) <= 2) remotes.push({pose, age});
        }
    }
    const retro = retroRoadPoses.filter(pose => Math.abs(pose.x - taxi.tile.x) <= 2 && Math.abs(pose.y - taxi.tile.y) <= 2);
    if (!nearby.length && !remotes.length && !retro.length) return limit;
    const candidateAt = (progress: number) => physicalTaxiPose(withGeometry({...lerpTile(taxi.tile, next, progress),
        kind: taxi.kind, heading, moving: true}, stepGeometry(taxi.tile, next, heading, progress, entry, exit)));
    const initial = retreat ? candidateAt(from) : undefined;
    const clearAt = (progress: number) => {
        const elapsed = Math.abs(progress - from) * STEP_MS[taxi.kind];
        const candidate = candidateAt(progress);
        const clear = (before: RoadVehiclePose, after: RoadVehiclePose) => {
            const depth = taxiOverlapDepth(candidate,after);
            if (depth <= 0) return true;
            // A late presence update can place a car in contact. Let it back away.
            return initial !== undefined && taxiOverlapDepth(initial,before) > depth + .0001;
        };
        return retro.every(pose => clear(pose, pose)) && nearby.every(other => {
            const after = physicalTaxiPose(taxiMapPose(other,now+elapsed));
            return clear(retreat ? physicalTaxiPose(taxiMapPose(other,now)) : after,after);
        }) && remotes.every(({pose,age}) => {
            const after=physicalTaxiPose(sampleRemoteTaxi(pose,Math.max(0,age+elapsed)));
            return clear(retreat ? physicalTaxiPose(sampleRemoteTaxi(pose,Math.max(0,age))) : after,after);
        });
    };
    // Check the whole swept segment so crossing traffic can't slip between endpoints.
    let safe = from;
    const samples = Math.max(1, Math.ceil(Math.abs(limit - from) * 24));
    for (let index = 1; index <= samples; index++) {
        let end = from + (limit - from) * index / samples;
        if (clearAt(end)) {
            safe = end;
            continue;
        }
        for (let attempt = 0; attempt < 7; attempt++) {
            const middle = (safe + end) / 2;
            if (clearAt(middle)) safe = middle;
            else end = middle;
        }
        return !retreat && exit !== undefined ? Math.max(from, Math.min(safe, 1 - CORNER_CUT)) : safe;
    }
    return safe;
}

function startTaxiStep(taxi: TaxiVehicle, next: Tile, now: number, end = 1, reversing = false) {
    taxi.entryHeading = taxi.heading;
    taxi.entryTurn = reversing ? undefined : taxi.pendingTurn;
    taxi.pendingTurn = undefined;
    taxi.pendingHeading = undefined;
    taxi.next = next;
    if (!reversing) taxi.heading = taxiHeading(taxi.tile, next);
    taxi.exitTurn = reversing ? undefined : upcomingTurn(next, taxi.heading, taxi.path[0]);
    taxi.reversing = reversing;
    taxi.blockedSince = undefined;
    setTaxiStepRange(taxi, now, 0, end);
}

function setTaxiStepRange(taxi: TaxiVehicle, now: number, from: number, to: number) {
    taxi.stepFrom = from;
    taxi.stepTo = to;
    taxi.started = now;
    taxi.due = now + (to !== from ? Math.abs(to - from) * STEP_MS[taxi.kind] : TRAFFIC_RETRY_MS);
}

function freeRetreat(taxi: TaxiVehicle, traffic: ReturnType<typeof occupiedTaxiTiles>, world: TaxiWorld) {
    const options = neighbors(taxi.tile).filter(tile => !traffic.has(key(tile)) && world.road(tile) &&
        (!world.connects || world.connects(taxi.tile, tile)));
    const siding = options.find(tile => taxiHeading(taxi.tile, tile) % 2 !== taxi.heading % 2);
    return siding ?? options.find(tile => taxi.previousTile && key(tile) === key(taxi.previousTile)) ?? options[0];
}

function alternateRoute(taxi: TaxiVehicle, blocked: Tile, world: TaxiWorld) {
    const destination = taxi.path.at(-1);
    if (!destination || key(destination) === key(blocked)) return [];
    return network(taxi.tile, world, key(blocked)).pathTo(destination);
}

function detour(taxi: TaxiVehicle, blocked: Tile, world: TaxiWorld) {
    if (taxi.pendingTurn !== undefined) return false;
    const alternate = alternateRoute(taxi, blocked, world);
    if (!alternate.length) return false;
    taxi.path = alternate;
    taxi.blockedSince = undefined;
    return true;
}

function backAlongRoad(taxi: TaxiVehicle, now: number, world: TaxiWorld) {
    const direction = straight[taxi.heading];
    const behind = {x: taxi.tile.x - direction.x, y: taxi.tile.y - direction.y};
    if (!world.road(behind) || (world.connects && !world.connects(taxi.tile, behind))) return false;
    const end = Math.min(.60, safeStepEnd(taxi, behind, 0, taxi.heading, taxi.heading, now, world, false, true));
    if (end < .05) return false;
    startTaxiStep(taxi, behind, now, end, true);
    taxi.courtesyReturn = true;
    taxi.courtesyUntil = taxi.due + 1100;
    return true;
}

// A stopped follower can give the car ahead enough room to back out of a turn.
function askFollowerToYield(taxi: TaxiVehicle, now: number, world: TaxiWorld) {
    if ((taxi.courtesyRetryAt ?? 0) > now) return;
    taxi.courtesyRetryAt = now + 3000;
    const lead = physicalTaxiPose(taxiMapPose(taxi, now));
    const direction = straight[taxi.heading];
    let follower: TaxiVehicle | undefined;
    let closest = .72;
    for (const other of vehicles.values()) {
        if (other === taxi || other.owner !== taxi.owner || other.heading !== taxi.heading ||
            other.queuedAt || other.pausedAt !== undefined || other.yielding ||
            other.courtesyUntil !== undefined || other.courtesyReturn ||
            other.entryTurn !== undefined || other.exitTurn !== undefined || other.pendingTurn !== undefined ||
            (other.next && (other.stepFrom !== other.stepTo && (other.due > now || (other.stepTo ?? 1) === 1)))) continue;
        const pose = physicalTaxiPose(taxiMapPose(other, now));
        const dx = lead.x - pose.x;
        const dy = lead.y - pose.y;
        const along = dx * direction.x + dy * direction.y;
        const across = dx * direction.y - dy * direction.x;
        if (along > 0 && along < closest && Math.abs(across) < .10) {
            closest = along;
            follower = other;
        }
    }
    if (!follower) return;
    if (!follower.next) {
        backAlongRoad(follower, now, world);
        return;
    }
    const from = follower.stepTo ?? 0;
    const end = safeStepEnd(follower, follower.next, from, follower.heading, follower.heading, now, world, true);
    if (from - end < .05 && end !== 0) return;
    follower.courtesyExtend = end === 0 && from < .25;
    follower.reversing = true;
    setTaxiStepRange(follower, now, from, end);
    follower.courtesyUntil = follower.due + 1100;
}

export function tickTaxis(now: number, owner: string, world: TaxiWorld, depotAlive: (id: string) => boolean) {
    let searched = false;
    let traffic: ReturnType<typeof occupiedTaxiTiles> | undefined;
    for (const taxi of vehicles.values()) {
        if (taxi.owner !== owner || now < taxi.due) continue;
        traffic ??= occupiedTaxiTiles(owner, now);
        if (taxi.queuedAt) {
            if (!depotAlive(taxi.depot)) {
                vehicles.delete(taxi.id);
                publish();
                continue;
            }
            const occupiedExits = occupiedTaxiTiles(owner, now);
            const exit = taxiDepotExits(taxi.queuedAt, world).find(tile => !occupiedExits.has(key(tile)));
            if (!exit) {
                taxi.due = now + TRAFFIC_RETRY_MS;
                continue;
            }
            taxi.heading = exitHeading(exit, taxi.queuedAt, world);
            taxi.tile = exit;
            taxi.queuedAt = undefined;
            taxi.due = now + TRAFFIC_RETRY_MS;
            traffic.set(key(exit), taxi);
            publish();
            continue;
        }
        const next = taxi.next ?? taxi.path[0];
        if (world.loaded && (!world.loaded(taxi.tile) || (next && !world.loaded(next)) ||
            (taxi.depotTile && !world.loaded(taxi.depotTile)) ||
            (taxi.ride && (!world.loaded(taxi.ride.from) || !world.loaded(taxi.ride.to))))) {
            taxi.pausedAt ??= now;
            continue;
        }
        if (taxi.pausedAt !== undefined) {
            const pausedFor = now - taxi.pausedAt;
            taxi.pausedAt = undefined;
            if (taxi.ride) {
                taxi.ride.requested += pausedFor;
                if (taxi.ride.pickedUp !== undefined) taxi.ride.pickedUp += pausedFor;
            }
        }
        if (!depotAlive(taxi.depot) || !world.road(taxi.tile) || (next &&
            (!world.road(next) || (world.connects && !world.connects(taxi.tile, next))))) {
            vehicles.delete(taxi.id);
            if (traffic.get(key(taxi.tile)) === taxi) traffic.delete(key(taxi.tile));
            if (taxi.next && traffic.get(key(taxi.next)) === taxi) traffic.delete(key(taxi.next));
            if (taxi.ride) finish(taxi, false, 'Заказ отменён: дорога или таксопарк стали недоступны.', now);
            else publish();
            continue;
        }
        if (taxi.next && taxi.courtesyUntil !== undefined) {
            if (taxi.courtesyExtend) {
                taxi.courtesyExtend = false;
                taxi.path.unshift(taxi.next);
                taxi.next = undefined;
                if (backAlongRoad(taxi, now, world)) continue;
                taxi.next = taxi.path.shift();
            }
            if (now < taxi.courtesyUntil) {
                const at = taxi.stepTo ?? 0;
                setTaxiStepRange(taxi, now, at, at);
                taxi.due = taxi.courtesyUntil;
                continue;
            }
            taxi.courtesyUntil = undefined;
            taxi.reversing = false;
        }
        if (taxi.next && taxi.courtesyReturn) {
            const at = taxi.stepTo ?? 0;
            if (at === 0) {
                taxi.next = undefined;
                taxi.courtesyReturn = false;
                taxi.stalledSince = undefined;
            } else {
                const end = safeStepEnd(taxi, taxi.next, at, taxi.heading, taxi.heading, now, world, true);
                if (at - end > .001) {
                    taxi.stalledSince = undefined;
                    setTaxiStepRange(taxi, now, at, end);
                } else {
                    taxi.stalledSince ??= now;
                    if (now - taxi.stalledSince >= 3000) {
                        taxi.courtesyReturn = false;
                        taxi.reversing = false;
                        taxi.stalledSince = undefined;
                        taxi.ghostUntil = now + STEP_MS[taxi.kind] * 1.6;
                        setTaxiStepRange(taxi, now, at, 0);
                    } else {
                        setTaxiStepRange(taxi, now, at, at);
                    }
                }
                continue;
            }
        }
        if (taxi.next && (taxi.stepTo ?? 1) < 1) {
            const from = taxi.stepTo ?? 0;
            if (taxi.yielding && taxi.reversing && from === 0) {
                const blocked = taxi.next;
                taxi.path.unshift(blocked);
                taxi.pendingTurn = taxi.entryTurn;
                taxi.pendingHeading = taxi.heading;
                taxi.next = undefined;
                taxi.reversing = false;
                taxi.yielding = false;
                detour(taxi,blocked,world);
                taxi.due = now + 2 * TRAFFIC_RETRY_MS;
                continue;
            }
            const end = safeStepEnd(taxi, taxi.next, from, taxi.entryHeading ?? taxi.heading, taxi.heading, now, world);
            if (end > from + .001) {
                taxi.blockedSince = undefined;
                setTaxiStepRange(taxi,now,from,end);
                continue;
            }
            taxi.blockedSince ??= now;
            taxi.stalledSince ??= now;
            const blockedFor = now - taxi.blockedSince;
            const stalledFor = now - taxi.stalledSince;
            if (stalledFor >= 5000) {
                const otherGhosting = [...vehicles.values()].some(other => other !== taxi && other.owner === owner &&
                    !other.queuedAt && Math.abs(other.tile.x - taxi.tile.x) <= 2 && Math.abs(other.tile.y - taxi.tile.y) <= 2 &&
                    ((other.ghostUntil && other.ghostUntil > now) ||
                        (other.stalledSince && now - other.stalledSince >= 4500 && other.id > taxi.id)));
                if (!otherGhosting) {
                    taxi.ghostUntil = now + STEP_MS[taxi.kind] * 1.6;
                    taxi.stalledSince = undefined;
                    taxi.blockedSince = undefined;
                    taxi.reversing = false;
                    taxi.yielding = false;
                    setTaxiStepRange(taxi, now, from, 1);
                    continue;
                }
            }
            if (blockedFor >= 2 * YIELD_AFTER_MS) {
                if (from === 0) {
                    const blocked = taxi.next;
                    taxi.path.unshift(blocked);
                    taxi.pendingTurn = taxi.entryTurn;
                    taxi.pendingHeading = taxi.heading;
                    taxi.next = undefined;
                    taxi.reversing = false;
                    detour(taxi, blocked, world);
                    taxi.due = now + 2 * TRAFFIC_RETRY_MS;
                    continue;
                }
                const trial = Math.min(1,from + .12);
                const probe = physicalTaxiPose(withGeometry(taxiMapPose(taxi,now),
                    stepGeometry(taxi.tile,taxi.next,taxi.heading,trial,taxi.entryTurn,taxi.exitTurn)));
                const localPeer = [...vehicles.values()].find(other => other !== taxi && other.owner === owner &&
                    !other.queuedAt && overlapsTaxi(probe,physicalTaxiPose(taxiMapPose(other,now))));
                const occupant = traffic.get(key(taxi.next));
                const peer = localPeer ?? (occupant && occupant !== taxi ? occupant : undefined);
                const following = peer && peer.heading === taxi.heading &&
                    taxi.entryTurn === undefined && taxi.exitTurn === undefined &&
                    (peer.tile.x === taxi.tile.x || peer.tile.y === taxi.tile.y);
                const canDetour = taxi.entryTurn === undefined && alternateRoute(taxi,taxi.next,world).length > 0;
                const losesPriority = !peer || ('remoteOwner' in peer ?
                    taxi.owner > peer.remoteOwner : taxi.id > peer.id || !peer.next);
                const prolongedJam = blockedFor >= 4 * YIELD_AFTER_MS;
                const shouldRetreat = from > 0 && (canDetour || prolongedJam || (!following && losesPriority));
                if (shouldRetreat) {
                    const retreatEnd = safeStepEnd(taxi, taxi.next, from, taxi.entryHeading ?? taxi.heading, taxi.heading, now, world, true);
                    if (retreatEnd === 0) {
                        taxi.yielding = true;
                        taxi.reversing = true;
                        setTaxiStepRange(taxi, now, from, 0);
                        continue;
                    }
                    if (from - retreatEnd >= .04) {
                        taxi.reversing = true;
                        setTaxiStepRange(taxi, now, from, retreatEnd);
                        askFollowerToYield(taxi, now, world);
                        continue;
                    }
                    askFollowerToYield(taxi, now, world);
                }
            }
            setTaxiStepRange(taxi,now,from,from);
            continue;
        }
        if (taxi.next) {
            if (!taxi.reversing && world.bridge?.(taxi.tile) && !world.bridge(taxi.next)) taxi.lastBridgeAt = now;
            if (traffic.get(key(taxi.tile)) === taxi) traffic.delete(key(taxi.tile));
            taxi.previousTile = taxi.tile;
            taxi.pendingTurn = taxi.exitTurn === undefined ? undefined : taxi.heading;
            taxi.pendingHeading = taxi.exitTurn;
            taxi.tile = world.wrapTile ? world.wrapTile(taxi.next) : taxi.next;
            taxi.next = undefined;
            taxi.reversing = false;
            taxi.entryHeading = undefined;
            taxi.stalledSince = undefined;
            if (taxi.ghostUntil && now >= taxi.ghostUntil) taxi.ghostUntil = undefined;
            if (taxi.yielding) {
                taxi.yielding = false;
                taxi.due = now + 2 * TRAFFIC_RETRY_MS;
                continue;
            }
        }
        const rawDesired = taxi.path[0];
        const desired = rawDesired && world.wrapTile
            ? {
                x: taxi.tile.x + (Math.abs(rawDesired.x - taxi.tile.x) <= 1 ? rawDesired.x - taxi.tile.x : rawDesired.x > taxi.tile.x ? -1 : 1),
                y: taxi.tile.y + (Math.abs(rawDesired.y - taxi.tile.y) <= 1 ? rawDesired.y - taxi.tile.y : rawDesired.y > taxi.tile.y ? -1 : 1),
            }
            : rawDesired;
        if (desired) {
            const id = key(desired);
            const heading = taxiHeading(taxi.tile, desired);
            const end = safeStepEnd(taxi, desired, 0, taxi.heading, heading, now, world);
            if (end > .001) {
                taxi.path.shift();
                startTaxiStep(taxi, desired, now, end);
                traffic.set(id, taxi);
                continue;
            }
            taxi.blockedSince ??= now;
            taxi.stalledSince ??= now;
            const blockedFor = now - taxi.blockedSince;
            if (now - taxi.stalledSince >= 5000) {
                const otherGhosting = [...vehicles.values()].some(other => other !== taxi && other.owner === owner &&
                    !other.queuedAt && Math.abs(other.tile.x - taxi.tile.x) <= 2 && Math.abs(other.tile.y - taxi.tile.y) <= 2 &&
                    ((other.ghostUntil && other.ghostUntil > now) ||
                        (other.stalledSince && now - other.stalledSince >= 4500 && other.id > taxi.id)));
                if (!otherGhosting) {
                    taxi.ghostUntil = now + STEP_MS[taxi.kind] * 1.6;
                    taxi.stalledSince = undefined;
                    taxi.blockedSince = undefined;
                    taxi.pendingTurn = undefined;
                    taxi.pendingHeading = undefined;
                    taxi.path.shift();
                    startTaxiStep(taxi, desired, now, 1);
                    traffic.set(id, taxi);
                    continue;
                }
            }
            if (blockedFor >= 2 * YIELD_AFTER_MS) {
                if (detour(taxi, desired, world)) continue;
                if (heading !== taxi.heading) askFollowerToYield(taxi, now, world);
            }
            const blocker = traffic.get(id);
            const blockerTarget = blocker && ('remoteOwner' in blocker ? blocker.intent : !blocker.next && blocker.path[0]);
            const headOn = taxi.pendingTurn === undefined && blocker && blockerTarget && key(blockerTarget) === key(taxi.tile) &&
                blockedFor >= YIELD_AFTER_MS;
            const gridlocked = blockedFor >= 3 * YIELD_AFTER_MS;
            if (headOn || gridlocked) {
                if (gridlocked && taxi.pendingTurn !== undefined) {
                    const alt = alternateRoute(taxi, desired, world);
                    if (alt.length) {
                        taxi.pendingTurn = undefined;
                        taxi.pendingHeading = undefined;
                        taxi.path = alt;
                        taxi.blockedSince = undefined;
                        continue;
                    }
                }
                const onBridge = world.bridge?.(taxi.tile) === true;
                const blockerOnBridge = blocker ? world.bridge?.(blocker.tile) === true : false;
                const losesPriority = !blocker ? true : 'remoteOwner' in blocker ? taxi.owner > blocker.remoteOwner : taxi.id > blocker.id;
                const preferred = onBridge === blockerOnBridge ? losesPriority : !onBridge;
                if (gridlocked || preferred || (blocker && !('remoteOwner' in blocker) && !freeRetreat(blocker, traffic, world))) {
                    const retreat = freeRetreat(taxi, traffic, world);
                    if (retreat) {
                        const facing = taxiHeading(taxi.tile, retreat);
                        const reversing = (facing + 2) % 4 === taxi.heading;
                        const safe = safeStepEnd(taxi, retreat, 0, taxi.heading, reversing ? taxi.heading : facing, now, world, false, reversing);
                        if (safe === 1) {
                            taxi.pendingTurn = undefined;
                            taxi.pendingHeading = undefined;
                            const rejoin = taxi.path.findIndex(tile => key(tile) === key(retreat));
                            if (rejoin >= 0) taxi.path.splice(0, rejoin + 1);
                            else taxi.path.unshift(taxi.tile);
                            startTaxiStep(taxi, retreat, now, 1, reversing);
                            taxi.yielding = true;
                            traffic.set(key(retreat), taxi);
                            continue;
                        }
                    }
                    if (gridlocked && backAlongRoad(taxi, now, world)) {
                        taxi.pendingTurn = undefined;
                        taxi.pendingHeading = undefined;
                        taxi.yielding = true;
                        continue;
                    }
                }
            }
            taxi.due = now + TRAFFIC_RETRY_MS;
            continue;
        }
        if (taxi.phase === 'ride' && taxi.ride) {
            const present = world.stop(taxi.ride.to);
            const success = present?.id === taxi.ride.to.id;
            const late = (taxi.ride.pickedUp ?? now) - taxi.ride.requested > 12000;
            finish(taxi, success, !success ? 'Пункт назначения исчез с карты.' :
                late ? 'Поездка завершена, но пассажир долго ждал подачу.' : 'Пассажир доволен поездкой.', now);
            continue;
        }
        if (searched) continue;
        searched = true;
        const graph = network(taxi.tile, world);
        if (taxi.ride) {
            const origin = world.stop(taxi.ride.from);
            const destination = graph.stops.find(entry => entry.stop.id === taxi.ride?.to.id);
            if (origin?.id !== taxi.ride.from.id || !destination) {
                finish(taxi, false, 'Пассажир или пункт назначения стали недоступны.', now);
                continue;
            }
            taxi.ride.pickedUp = now;
            taxi.phase = 'ride';
            taxi.path = graph.pathTo(destination.curb);
            publish();
            continue;
        }
        const stats = taxiStats(owner, taxi.depot);
        if (!stats.streetRequestDone && graph.paved > (stats.pavedBaseline ?? graph.paved)) {
            stats.streetRequestDone = true;
            stats.rating = Math.min(5, stats.rating + .2);
            stats.lastReview = 'Жители заметили новую мостовую и повысили оценку службы.';
            saveStats(owner, taxi.depot, stats);
        }
        const nearStops = graph.stops.filter(entry => !entry.acrossBridge);
        const farStops = graph.stops.filter(entry => entry.acrossBridge);
        const crossBankOrder = nearStops.length > 0 && farStops.length > 0;
        if (graph.farBank &&
            now - (taxi.lastBridgeAt ?? -Infinity) >= BRIDGE_REPOSITION_INTERVAL_MS) {
            taxi.path = graph.pathTo(graph.farBank);
            taxi.due = now;
            continue;
        }
        if (graph.stops.length < 2) {
            taxi.due = now + 5500;
            continue;
        }
        const index = Math.floor(Math.random() * graph.stops.length);
        const from = crossBankOrder ? nearStops[Math.floor(Math.random() * nearStops.length)] : graph.stops[index];
        const to = crossBankOrder ? farStops[Math.floor(Math.random() * farStops.length)] :
            graph.stops[(index + 1 + Math.floor(Math.random() * (graph.stops.length - 1))) % graph.stops.length];
        taxi.ride = {name: RIDERS[Math.floor(Math.random() * RIDERS.length)], reason: to.stop.purpose ?? REASONS[Math.floor(Math.random() * REASONS.length)],
            from: from.stop, to: to.stop, requested: now};
        taxi.phase = 'pickup';
        taxi.path = graph.pathTo(from.curb);
        publish();
    }
}

type TaxiMapPose = {kind: TaxiClass; x: number; y: number; heading: number; moving: boolean; lane?: Tile;
    yaw?: number; turn?: {heading: number; sign: number; amount: number}};
type TaxiTravel = {from: Tile; to: Tile; heading: number; start: number; end: number; entry?: number; exit?: number};
type TaxiMapSegment = Tile & { ms: number; reverse?: boolean; partial?: boolean; lane?: Tile; travel?: TaxiTravel };
type SharedTaxiPose = TaxiMapPose & { route?: TaxiMapSegment[]; intent?: Tile };
const MAX_SHARED_TAXIS = 64;
const MAX_SHARED_STEPS = 12;
const REMOTE_TAXI_TTL_MS = 18000;
const remoteTaxis = new Map<string, {seenAt: number; poses: SharedTaxiPose[]}>();

function taxiMapPose(taxi: TaxiVehicle, now: number): TaxiMapPose {
    const time = taxi.pausedAt ?? now;
    const ratio = taxi.next && taxi.due > taxi.started
        ? Math.max(0, Math.min(1, (time - taxi.started) / (taxi.due - taxi.started))) : 0;
    const from = taxi.stepFrom ?? 0;
    const to = taxi.stepTo ?? 1;
    const progress = taxi.next ? from + (to - from) * ratio : 0;
    const pose = {...lerpTile(taxi.tile, taxi.next ?? taxi.tile, progress),
        kind: taxi.kind, heading: taxi.heading, moving: taxi.next !== undefined && to !== from};
    if (taxi.next) return withGeometry(pose, stepGeometry(taxi.tile, taxi.next, taxi.heading, progress, taxi.entryTurn, taxi.exitTurn));
    if (taxi.pendingTurn !== undefined && taxi.pendingHeading !== undefined) {
        return withGeometry(pose, turnSample(taxi.tile, taxi.pendingTurn, taxi.pendingHeading, .5));
    }
    return {...pose,lane: laneOffset(taxi.heading)};
}

export function taxiPresenceSnapshot(owner: string, now: number) {
    const traffic = occupiedTaxiTiles(owner, now);
    return [...vehicles.values()].filter(taxi => taxi.owner === owner && !taxi.queuedAt).slice(0, MAX_SHARED_TAXIS)
        .map((taxi): SharedTaxiPose => {
            const pose = taxiMapPose(taxi, now);
            if (!taxi.next || taxi.pausedAt !== undefined) {
                const intent = taxi.blockedSince !== undefined ? taxi.path[0] : undefined;
                return intent ? {...pose, intent} : pose;
            }
            const stepMs = STEP_MS[taxi.kind];
            const from = taxi.stepFrom ?? 0;
            const to = taxi.stepTo ?? 1;
            if (from === to) return pose;
            const effectiveProgress = from + (to - from) * Math.max(0,Math.min(1,(now-taxi.started)/(taxi.due-taxi.started)));
            const route: TaxiMapSegment[] = [{
                ...lerpTile(taxi.tile, taxi.next, to), ms: Math.max(1, taxi.due - now),
                reverse: taxi.reversing, partial: to < 1,
                travel: taxi.entryTurn === undefined && taxi.exitTurn === undefined ? undefined :
                    {from:taxi.tile,to:taxi.next,heading:taxi.heading,start:effectiveProgress,end:to,
                        entry:taxi.entryTurn,exit:taxi.exitTurn},
            }];
            if (taxi.yielding || to < 1) return {...pose, route};
            let tileFrom = taxi.next;
            let entry = taxi.exitTurn === undefined ? undefined : taxi.heading;
            for (let index=0; index<Math.min(taxi.path.length,MAX_SHARED_STEPS - 1); index++) {
                const tile=taxi.path[index];
                if (traffic.has(key(tile)) && traffic.get(key(tile)) !== taxi) break;
                const heading=taxiHeading(tileFrom,tile);
                const exit=upcomingTurn(tile,heading,taxi.path[index+1]);
                const travel = entry === undefined && exit === undefined ? undefined :
                    {from:tileFrom,to:tile,heading,start:0,end:1,entry,exit};
                route.push({...tile,ms:stepMs,travel});
                tileFrom=tile;
                entry=exit===undefined?undefined:heading;
            }
            return {...pose, route};
        });
}

function readTravel(value: TaxiTravel | undefined, origin: Tile, target: Tile, width: number, height: number) {
    if (!value) return undefined;
    const {from,to,heading,start,end,entry,exit} = value;
    const validTile = (tile: Tile) => tile && Number.isInteger(tile.x) && Number.isInteger(tile.y) &&
        tile.x >= 0 && tile.x < width && tile.y >= 0 && tile.y < height;
    const validHeading = (h: number) => Number.isInteger(h) && h >= 0 && h < 4;
    if (!validTile(from) || !validTile(to) || Math.abs(from.x-to.x)+Math.abs(from.y-to.y)!==1 ||
        !validHeading(heading) || ![start,end].every(p=>Number.isFinite(p) && p>=0 && p<=1)) return undefined;
    const matches = (a: Tile,b: Tile) => Math.abs(a.x-b.x)+Math.abs(a.y-b.y)<.002;
    if (!matches(lerpTile(from,to,start),origin) || !matches(lerpTile(from,to,end),target)) return undefined;
    const turn = (h?: number) => h !== undefined && validHeading(h) && h % 2 !== heading % 2 ? h : undefined;
    return {from:{...from},to:{...to},heading,start,end,entry:turn(entry),exit:turn(exit)};
}

export function readRemoteTaxiPresence(owner: string, seenAt: number, payload: unknown, now: number,
    worldWidth: number, worldHeight: number) {
    if (!Number.isFinite(seenAt) || seenAt < now - REMOTE_TAXI_TTL_MS || seenAt > now + 10000 ||
        seenAt < (remoteTaxis.get(owner)?.seenAt ?? 0)) return;

    const poses: SharedTaxiPose[] = [];
    if (Array.isArray(payload)) {
        for (const pose of payload.slice(0, MAX_SHARED_TAXIS)) {
            if (!pose || (pose.kind !== 'standard' && pose.kind !== 'comfort' && pose.kind !== 'minivan') ||
                !Number.isFinite(pose.x) || pose.x < 0 || pose.x >= worldWidth ||
                !Number.isFinite(pose.y) || pose.y < 0 || pose.y >= worldHeight ||
                !Number.isInteger(pose.heading) || pose.heading < 0 || pose.heading > 3) continue;
            const validated: SharedTaxiPose = {kind: pose.kind, x: pose.x, y: pose.y, heading: pose.heading, moving: pose.moving === true};
            validated.lane = readLane(pose.lane,CORNER_CUT + FRONT_LANE_OFFSET);
            const turn = pose.turn;
            if (turn && Number.isInteger(turn.heading) && turn.heading>=0 && turn.heading<4 &&
                (turn.sign === 1 || turn.sign === -1) && Number.isFinite(turn.amount) && turn.amount>=0 && turn.amount<=1) {
                validated.turn = {heading:turn.heading,sign:turn.sign,amount:turn.amount};
                validated.yaw = (turn.heading + turn.sign * turn.amount) * Math.PI / 2;
            }
            if (Array.isArray(pose.route)) {
                const route: TaxiMapSegment[] = [];
                let origin: Tile = validated;
                for (const step of pose.route.slice(0, MAX_SHARED_STEPS)) {
                    const partial = route.length === 0 && step?.partial === true;
                    if (!step || !(partial ? Number.isFinite(step.x) : Number.isInteger(step.x)) || step.x < 0 || step.x >= worldWidth ||
                        !(partial ? Number.isFinite(step.y) : Number.isInteger(step.y)) || step.y < 0 || step.y >= worldHeight ||
                        !Number.isFinite(step.ms) || step.ms < 1 || step.ms > 1000) break;
                    const dx = Math.abs(step.x - origin.x);
                    const dy = Math.abs(step.y - origin.y);
                    if (dx + dy > 1 || (dx && dy) || (route.length && dx + dy !== 1)) break;
                    const travel = readTravel(step.travel,origin,step,worldWidth,worldHeight);
                    origin = {x: step.x, y: step.y};
                    route.push({...origin, ms: step.ms, reverse: route.length === 0 && step.reverse === true,
                        lane: partial ? readLane(step.lane) : undefined, travel});
                    if (partial) break;
                }
                if (route.length) validated.route = route;
            }
            const intent = pose.intent;
            if (!validated.route && intent && Number.isInteger(intent.x) && Number.isInteger(intent.y) &&
                intent.x >= 0 && intent.x < worldWidth && intent.y >= 0 && intent.y < worldHeight &&
                Math.abs(intent.x - pose.x) + Math.abs(intent.y - pose.y) === 1) {
                validated.intent = {x: intent.x, y: intent.y};
            }
            poses.push(validated);
        }
    }
    remoteTaxis.set(owner, {seenAt, poses});
}

export function clearRemoteTaxis() {
    remoteTaxis.clear();
}

function sampleRemoteTaxi(pose: SharedTaxiPose, elapsed: number): TaxiMapPose {
    if (!pose.route?.length) return pose;
    let {x, y, heading} = pose;
    let lane = pose.lane ?? laneOffset(heading);
    let last = pose;
    for (const target of pose.route) {
        if (target.travel) {
            const travel=target.travel;
            const ratio=Math.min(1,elapsed/target.ms);
            const progress=travel.start+(travel.end-travel.start)*ratio;
            const center=lerpTile(travel.from,travel.to,progress);
            last=withGeometry({...pose,...center,heading:travel.heading,moving:elapsed<target.ms},
                stepGeometry(travel.from,travel.to,travel.heading,progress,travel.entry,travel.exit));
            if (elapsed<target.ms) return last;
            elapsed-=target.ms;
            ({x,y,heading}=last);
            lane=last.lane ?? laneOffset(heading);
            continue;
        }
        if (!target.reverse && (x !== target.x || y !== target.y)) heading = taxiHeading({x, y}, target);
        const nextLane = target.lane ?? laneOffset(heading);
        if (elapsed < target.ms) {
            const ratio = elapsed / target.ms;
            return {...pose, ...lerpTile({x, y}, target, ratio), heading,
                lane: lerpTile(lane, nextLane, target.lane ? ratio : Math.min(1, ratio / .55))};
        }
        elapsed -= target.ms;
        x = target.x;
        y = target.y;
        lane = nextLane;
    }
    return {...last, x, y, heading, lane, moving: false};
}

function* taxiMapPoses(owner: string, now: number) {
    for (const taxi of vehicles.values()) {
        if (taxi.owner === owner && !taxi.queuedAt) yield {pose: taxiMapPose(taxi, now), id: taxi.id};
    }
    for (const [remoteOwner, fleet] of remoteTaxis) {
        if (now - fleet.seenAt > REMOTE_TAXI_TTL_MS) {
            remoteTaxis.delete(remoteOwner);
        } else if (remoteOwner !== owner) {
            for (const pose of fleet.poses) {
                yield {pose: sampleRemoteTaxi(pose, Math.max(0, now - fleet.seenAt)), id: undefined};
            }
        }
    }
}

export function drawTaxis(ctx: CanvasRenderingContext2D, owner: string, halfW: number, halfH: number, now: number, minX: number, maxX: number, minY: number, maxY: number, wrapRender?: (x: number, y: number) => Tile,
    enqueuePaint?: (depth: number, paint: () => void) => void) {
    hits.length = 0;
    for (const {pose: taxi, id} of taxiMapPoses(owner, now)) {
        const lane = taxi.lane ?? laneOffset(taxi.heading);
        const rawWorldX = taxi.x + lane.x;
        const rawWorldY = taxi.y + lane.y;
        const wrapped = wrapRender ? wrapRender(rawWorldX, rawWorldY) : {x: rawWorldX, y: rawWorldY};
        const worldX = wrapped.x;
        const worldY = wrapped.y;
        const x = (worldX - worldY) * halfW;
        const y = (worldX + worldY) * halfH;
        if (x < minX || x > maxX || y < minY || y > maxY) continue;
        const paintAtDepth = (paint: () => void) => {
            if (enqueuePaint) enqueuePaint(worldX + worldY, paint);
            else paint();
        };
        if (typeof Image !== 'undefined') {
            const minivan = taxi.kind === 'minivan';
            const art = taxi.kind === 'minivan' ? 'minivan' : taxi.kind === 'comfort' ? 'comfort-sedan' : 'standard-sedan';
            const straightAtlas = taxiAtlas(`${art}-map`);
            const turnAtlas = taxiAtlas(`${art}-turns`);
            if (straightAtlas.complete && straightAtlas.naturalWidth) {
                const scale = minivan ? 1.20 : taxi.kind === 'comfort' ? 1.02 : 1;
                const size = Math.max(10, halfW * (77 / 120) * scale);
                const turn = taxi.turn;
                if (turn && turn.amount >= 1/18 && turn.amount <= 17/18 && turnAtlas.complete && turnAtlas.naturalWidth) {
                    const frame = Math.max(0, Math.min(7, Math.round(turn.amount * 9) - 1));
                    const row = turn.heading * 2 + (turn.sign > 0 ? 1 : 0);
                    paintAtDepth(() => ctx.drawImage(turnAtlas, frame * STANDARD_FRAME, row * STANDARD_FRAME,
                        STANDARD_FRAME, STANDARD_FRAME, x - size / 2, y - size * 127 / STANDARD_FRAME, size, size));
                } else {
                    const heading = turn && turn.amount >= .5 ? (turn.heading + turn.sign + 4) % 4 : turn?.heading ?? taxi.heading;
                    paintAtDepth(() => ctx.drawImage(straightAtlas, heading % 2 * STANDARD_FRAME, Math.floor(heading / 2) * STANDARD_FRAME,
                        STANDARD_FRAME, STANDARD_FRAME, x - size / 2, y - size * 127 / STANDARD_FRAME, size, size));
                }
                if (id) hits.push({id, x, y, halfWidth: Math.max(7, size * .45), top: y - size * .41 - 4, bottom: y + size * .19 + 4});
            }
            continue;
        }
        const size = Math.max(4, SIZE[taxi.kind] * halfW / 64);
        paintAtDepth(() => {
            ctx.fillStyle = '#523208';
            ctx.fillRect(x - size / 2 - 1, y - size - 1, size + 2, size + 2);
            ctx.fillStyle = taxi.moving ? '#ffb52a' : '#ffce47';
            ctx.fillRect(x - size / 2, y - size, size, size);
        });
        if (id) hits.push({id, x, y, halfWidth: Math.max(7, size / 2), top: y - size - 4, bottom: y + 4});
    }
}

export function taxiAt(x: number, y: number, owner: string) {
    for (let i = hits.length - 1; i >= 0; i--) {
        const hit = hits[i];
        if (findTaxi(hit.id)?.owner === owner && Math.abs(hit.x - x) < hit.halfWidth &&
            y <= hit.bottom && y >= hit.top) return hit.id;
    }
    return undefined;
}

export function getTaxiPosition(id: string, now = performance.now()): { x: number; y: number } | undefined {
    const taxi = findTaxi(id);
    if (!taxi) return undefined;
    for (const { id: tid, pose } of taxiMapPoses(taxi.owner, now)) {
        if (tid === id) return { x: pose.x, y: pose.y };
    }
    return undefined;
}

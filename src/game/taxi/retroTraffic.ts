import { roadTaxiPoses, setRetroRoadPoses, stepGeometry, taxiOverlapDepth, type RoadVehiclePose, type TaxiWorld } from './taxiService';

type Tile = {x: number; y: number};
type Home = Tile & {ownerId: string; buildingId: number | string};
type RoadsterPaint = 0 | 1 | 2 | 3 | 4;

const ESTATE_IDS = new Set([64, 65, 98011, 98012]);
const SINGLE_CAR_ATLASES = {
    2: 'red-sports-traffic',
    3: 'beetle-traffic',
    4: 'estate-coupe-traffic',
};

export function isEstateCoupeHome(buildingId: number | string) {
    return ESTATE_IDS.has(Number(buildingId));
}

// Brick-house upgrades up to, but excluding, the Mansion.
const BEETLE_HOME_IDS = new Set([7, 1000, 1001, 28, 219, 220, 98002, 98003]);

export function isBeetleHome(buildingId: number | string) {
    return BEETLE_HOME_IDS.has(Number(buildingId));
}

const VILLA_IDS = new Set([146, 148, 149, 150, 151, 98006, 98007]);

export function isSportsCarVilla(buildingId: number | string) {
    return VILLA_IDS.has(Number(buildingId));
}

export function isRoadsterPalace(buildingId: number | string) {
    return Number(buildingId) === 205;
}

// Mansion and Small Castle levels 2–6. The next upgrade is a Villa.
const RETRO_HOME_IDS = new Set([1002, 101, 114, 115, 98004, 98005]);

export function isRetroTrafficHome(buildingId: number | string) {
    return RETRO_HOME_IDS.has(Number(buildingId));
}

const TOWN_HALL_IDS = new Set([301, 306, 312, 331, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 360, 361, 371, 381, 413, 414, 452, 726, 752]);

export function isZTypeTownHall(buildingId: number | string) {
    return TOWN_HALL_IDS.has(Number(buildingId));
}

const POLICE_STATION_IDS = new Set([308, 309]);

export function isPoliceStation(buildingId: number | string) {
    return POLICE_STATION_IDS.has(Number(buildingId));
}

export const ZTYPE_COLORS = ['#1c1f26', '#4a1420', '#182f4c', '#203b2c', '#d7d2c5'] as const;

export type ZTypeConvoyPhase = 'to_factory' | 'at_factory' | 'to_townhall' | 'at_townhall';
export type PoliceMode = 'patrol' | 'traffic_stop' | 'chase' | 'spin' | 'flee' | 'think';

export type PoliceVehicleInput = {
    id: string;
    owner: string;
    tile: Tile;
    heading?: number;
    chaseChance?: number;
    detectRadius?: number;
    chaseDurationMs?: number;
    cooldownMs?: number;
};

type ZTypeConvoy = {
    colorIndex: number;
    phase: ZTypeConvoyPhase;
    homeId: string;
    owner: string;
    evadingUntil: number;
    leadKey: string;
    followerKey: string;
};

type PoliceChaseState = {
    mode: PoliceMode;
    targetConvoyId?: string;
    targetCarKey?: string;
    stopTargetKey?: string;
    stopUntil: number;
    nextStopAt: number;
    chaseUntil: number;
    chaseStartedAt: number;
    nextRepathAt: number;
    cooldownUntil: number;
    modeUntil: number;
    spinStart: number;
    swerveOffset: number;
    swerveTarget: number;
    swerveSampledAt: number;
    nextSwerveAt: number;
    fleeFrom?: Tile;
    chaseChance: number;
    detectRadius: number;
    chaseDurationMs: number;
    cooldownMs: number;
};

type World = Pick<TaxiWorld, 'connects' | 'bridge' | 'wrapTile'> & {
    ownedRoad(tile: Tile, owner: string): boolean;
    residence(tile: Tile, owner: string): string | undefined;
    townHall?: (tile: Tile, owner: string) => string | undefined;
    factory?: (tile: Tile, owner: string) => string | undefined;
};
type Step = {to: Tile; heading: number; start: number; end: number; entry?: number; exit?: number; reverseFrom?: number; progress: number; sampledAt: number};
type Car = {
    roadster?: RoadsterPaint;
    vehicleKind?: 'retro' | 'ztype' | 'police';
    convoyId?: string;
    convoyRole?: 'lead' | 'follower';
    ztypeColor?: number;
    policeChase?: PoliceChaseState;
    pulledOverBy?: string;
    pulledOverUntil?: number;
    evadingUntil?: number;
    hiddenUntil?: number;
    tommyGunUntil?: number;
    owner: string; tile: Tile; heading: number; path: Tile[]; step?: Step; entry?: number;
    visited: Set<string>; recent: number[]; target?: number; blocked?: boolean; blockedSince?: number; blockedAvoid?: number; ghostUntil?: number; retreating?: boolean; retreatStalledSince?: number; noRetreatUntil?: number; destination?: string; ready: number; stoppedAt?: number;
    nextWindow: number; windowAt?: number; windowSide?: number; flashUntil: number; nextGreeting: number; lastPlan: number; hasMoved?: boolean;
};

const directions = [{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1}];
const tileKey = ({x, y}: Tile) => (y + 4096) * 8192 + (x + 4096);
const neighbors = ({x, y}: Tile) => directions.map(d => ({x: x + d.x, y: y + d.y}));
const headingTo = (a: Tile, b: Tile) => directions.findIndex(d => a.x + d.x === b.x && a.y + d.y === b.y);
const windowDelay = () => 10_000 + Math.random() * 20_000;
const visibleSide = (yaw: number) => {
    const facing = Math.cos(Math.PI / 4 + yaw);
    return Math.abs(facing) < .12 ? (Math.random() < .5 ? -1 : 1) : Math.sign(facing);
};

function homeAt(world: World, tile: Tile, owner: string, visited?: Set<string>) {
    for (const neighbor of neighbors(tile)) {
        const home = world.residence(neighbor, owner);
        if (home && !visited?.has(home)) return home;
    }
}

function factoryAt(world: World, tile: Tile, owner: string, visited?: Set<string>) {
    if (!world.factory) return undefined;
    for (const neighbor of neighbors(tile)) {
        const fac = world.factory(neighbor, owner);
        if (fac && !visited?.has(fac)) return fac;
    }
}

function townHallAt(world: World, tile: Tile, owner: string, targetId?: string) {
    if (!world.townHall) return undefined;
    for (const neighbor of neighbors(tile)) {
        const th = world.townHall(neighbor, owner);
        if (th && (!targetId || th === targetId)) return th;
    }
}

function* plan(
    world: World,
    car: Car,
    fleet: Iterable<Car>,
    taxiPoses?: Iterable<RoadVehiclePose>,
    ztypeConvoys?: Map<string, ZTypeConvoy>,
    carsById?: Map<string, Car>,
) {
    const convoy = car.convoyId && ztypeConvoys ? ztypeConvoys.get(car.convoyId) : undefined;
    let chaseTile: Tile | undefined;
    let followLeadTile: Tile | undefined;
    let fleeFrom: Tile | undefined;
    let evadeFrom: Tile | undefined;
    if (car.vehicleKind === 'ztype' && car.convoyRole === 'follower' && convoy && carsById) {
        const lead = carsById.get(convoy.leadKey);
        if (lead) {
            const dx = Math.abs(lead.tile.x - car.tile.x);
            const dy = Math.abs(lead.tile.y - car.tile.y);
            if (dx + dy <= 1 && !lead.step) return;
            followLeadTile = lead.step?.to ?? lead.tile;
        }
    } else if (car.vehicleKind === 'police' && car.policeChase && carsById) {
        const pc = car.policeChase;
        if (pc.mode === 'flee' && pc.fleeFrom) {
            fleeFrom = pc.fleeFrom;
        } else if (pc.mode === 'traffic_stop' && pc.stopTargetKey) {
            const stopTarget = carsById.get(pc.stopTargetKey);
            if (stopTarget) chaseTile = stopTarget.tile;
        } else if (pc.mode === 'chase') {
            let targetCar = pc.targetCarKey ? carsById.get(pc.targetCarKey) : undefined;
            if (!targetCar && pc.targetConvoyId && ztypeConvoys) {
                const chased = ztypeConvoys.get(pc.targetConvoyId);
                targetCar = chased ? (carsById.get(chased.leadKey) ?? carsById.get(chased.followerKey)) : undefined;
            }
            if (targetCar) {
                const base = targetCar.step?.to ?? targetCar.tile;
                let anotherCloser = false;
                const myDist = Math.hypot(base.x - car.tile.x, base.y - car.tile.y);
                for (const other of fleet) {
                    if (other === car || other.vehicleKind !== 'police' || other.policeChase?.mode !== 'chase') continue;
                    if (other.policeChase.targetCarKey === pc.targetCarKey) {
                        const oDist = Math.hypot(base.x - other.tile.x, base.y - other.tile.y);
                        if (oDist < myDist - 1.0) { anotherCloser = true; break; }
                    }
                }
                if (anotherCloser && targetCar.heading >= 0 && targetCar.heading < 4) {
                    const fwd = directions[targetCar.heading];
                    chaseTile = { x: base.x + fwd.x * 4, y: base.y + fwd.y * 4 };
                } else {
                    chaseTile = base;
                }
            }
        }
    } else if ((car.evadingUntil ?? 0) > performance.now()) {
        let bestPoliceDist = Infinity;
        for (const other of fleet) {
            if (other.vehicleKind !== 'police' || other.policeChase?.mode !== 'chase') continue;
            const d = Math.hypot(other.tile.x - car.tile.x, other.tile.y - car.tile.y);
            if (d < bestPoliceDist) {
                bestPoliceDist = d;
                evadeFrom = other.tile;
            }
        }
    }

    const wrap = world.wrapTile ?? ((t: Tile) => t);
    const nodes = [{tile: car.tile, previous: -1, depth: 0, first: undefined as number | undefined, uTurn: false}];
    const seen = new Set([tileKey(wrap(car.tile))]);
    const directedGoal = followLeadTile ?? chaseTile;
    if (directedGoal) {
        // Time-sliced directed A* when chasing or following a specific target
        const goalKey = tileKey(wrap(directedGoal));
        const open: number[] = [0];
        const fScore: number[] = [Math.abs(car.tile.x - directedGoal.x) + Math.abs(car.tile.y - directedGoal.y)];
        let expansions = 0;
        while (open.length > 0 && nodes.length < 320 && expansions < 280) {
            let bestOpenIdx = 0;
            for (let k = 1; k < open.length; k++) {
                if (fScore[open[k]] < fScore[open[bestOpenIdx]]) bestOpenIdx = k;
            }
            const i = open[bestOpenIdx];
            open[bestOpenIdx] = open[open.length - 1];
            open.pop();
            expansions++;
            if (expansions % 64 === 0) yield;

            const {tile, depth, first, uTurn} = nodes[i];
            if (tileKey(wrap(tile)) === goalKey) break;
            if (depth >= 44) continue;
            for (const next of neighbors(tile)) {
                const key = tileKey(wrap(next));
                if (seen.has(key) || !world.ownedRoad(next, car.owner) || world.connects?.(tile, next) === false) continue;
                seen.add(key);
                const firstUTurn = depth === 0 ? (car.hasMoved === true && Math.abs(headingTo(tile, next) - car.heading) === 2) : uTurn;
                const avoidCost = (depth === 0 && car.blockedAvoid !== undefined && key === car.blockedAvoid) ? 12 : 0;
                const nextIdx = nodes.length;
                nodes.push({tile: next, previous: i, depth: depth + 1, first: first ?? key, uTurn: firstUTurn});
                const h = Math.abs(next.x - directedGoal.x) + Math.abs(next.y - directedGoal.y);
                open.push(nextIdx);
                fScore[nextIdx] = depth + 1 + h + avoidCost + (firstUTurn ? 1.5 : 0);
            }
        }
    } else {
        // Time-sliced BFS for patrol / civilian / evade / flee
        for (let i = 0; i < nodes.length && nodes.length < 480; i++) {
            if (i > 0 && i % 96 === 0) yield;
            const {tile, depth, first, uTurn} = nodes[i];
            if (depth >= 36) continue;
            for (const next of neighbors(tile)) {
                const key = tileKey(wrap(next));
                if (seen.has(key) || !world.ownedRoad(next, car.owner) || world.connects?.(tile, next) === false) continue;
                seen.add(key);
                const firstUTurn = depth === 0 ? (car.hasMoved === true && Math.abs(headingTo(tile, next) - car.heading) === 2) : uTurn;
                nodes.push({tile: next, previous: i, depth: depth + 1, first: first ?? key, uTurn: firstUTurn});
            }
        }
    }
    if (nodes.length === 1) return;
    const reserved = new Set<number>();
    const occupiedNow = new Set<number>();
    const following = new Map<number, number>();
    for (const other of fleet) {
        if (other === car) continue;
        occupiedNow.add(tileKey(other.tile));
        if (other.step) occupiedNow.add(tileKey(other.step.to));
        if (other.owner !== car.owner) continue;
        if (other.target !== undefined) reserved.add(other.target);
        const curKey = tileKey(other.tile);
        following.set(curKey, (following.get(curKey) ?? 0) + 1);
        const next = [other.step?.to, ...other.path.slice(0, 3)];
        for (const tile of next) {
            if (!tile) continue;
            const key = tileKey(tile);
            following.set(key, (following.get(key) ?? 0) + 1);
        }
    }
    if (taxiPoses) {
        for (const pose of taxiPoses) {
            occupiedNow.add(tileKey({x: Math.round(pose.x), y: Math.round(pose.y)}));
        }
    }

    const farthest = nodes[nodes.length - 1].depth;
    const targetDepth = Math.max(1, farthest * (Math.random() < .75 ? .75 + .25 * Math.random() : .25 + .35 * Math.random()));
    let best = -Infinity;
    let choice = 1;
    let destination: string | undefined;
    for (let i = 1; i < nodes.length; i++) {
        if (i % 256 === 0) yield;
        const {tile, first, depth, uTurn} = nodes[i];
        const key = tileKey(tile);
        const queue = following.get(first!) ?? 0;
        const avoidPenalty = (car.blockedAvoid !== undefined && first === car.blockedAvoid) ? 18 : 0;
        const firstBusyPenalty = occupiedNow.has(first!) ? 9 : 0;
        const uTurnPenalty = uTurn ? 1.5 : 0;

        if (followLeadTile || chaseTile) {
            const goal = followLeadTile ?? chaseTile!;
            const dist = Math.abs(tile.x - goal.x) + Math.abs(tile.y - goal.y);
            const score = -dist * 4 - depth * 0.05 - avoidPenalty - (car.vehicleKind === 'police' ? 0 : firstBusyPenalty * 0.4) - uTurnPenalty * 0.3;
            if (score <= best) continue;
            best = score;
            choice = i;
            destination = undefined;
            continue;
        }

        if (evadeFrom) {
            const dist = Math.abs(tile.x - evadeFrom.x) + Math.abs(tile.y - evadeFrom.y);
            const score = dist * 3.5 + depth * 0.45 - uTurnPenalty * 2.5 - firstBusyPenalty * 0.35 + Math.random() * 0.6;
            if (score <= best) continue;
            best = score;
            choice = i;
            destination = undefined;
            continue;
        }

        if (fleeFrom) {
            const dist = Math.abs(tile.x - fleeFrom.x) + Math.abs(tile.y - fleeFrom.y);
            const score = dist * 3 - depth * 0.2 + Math.random() * 0.5;
            if (score <= best) continue;
            best = score;
            choice = i;
            destination = undefined;
            continue;
        }

        let targetBonus = 0;
        let candDest: string | undefined;
        if (car.vehicleKind === 'ztype' && convoy) {
            if (convoy.phase === 'to_factory') {
                const fac = factoryAt(world, tile, car.owner, car.visited) ?? factoryAt(world, tile, car.owner);
                if (fac) {
                    const unvisited = !car.visited.has(fac);
                    targetBonus = unvisited ? 30 : 18;
                    candDest = fac;
                }
            } else if (convoy.phase === 'to_townhall') {
                const th = townHallAt(world, tile, car.owner, convoy.homeId) ?? townHallAt(world, tile, car.owner);
                if (th) {
                    targetBonus = th === convoy.homeId ? 35 : 20;
                    candDest = th;
                }
            }
        } else if ((car.evadingUntil ?? 0) > performance.now()) {
            const hideHome = homeAt(world, tile, car.owner);
            if (hideHome) {
                targetBonus = 24 - depth * 0.5;
                candDest = hideHome;
            }
        } else {
            const home = homeAt(world, tile, car.owner, car.visited);
            if (home) targetBonus = .55;
            candDest = home ?? homeAt(world, tile, car.owner);
        }

        const score = targetBonus - Math.abs(depth - targetDepth) / targetDepth +
            Math.random() * .7 - (reserved.has(key) ? 3 : 0) -
            (car.recent.includes(key) ? 3 : 0) - (queue >= 3 ? 12 : queue * .25) -
            avoidPenalty - firstBusyPenalty - uTurnPenalty;
        if (score <= best) continue;
        best = score;
        choice = i;
        destination = candDest;
    }
    car.target = tileKey(nodes[choice].tile);
    car.recent = [...car.recent.slice(-5), car.target];
    car.destination = destination;
    car.blockedAvoid = undefined;
    if (car.visited.size >= 24) car.visited.clear();
    for (let i = choice; i > 0; i = nodes[i].previous) car.path.push(wrap(nodes[i].tile));
    car.path.reverse();
}

function roadPose(car: Car, progress: number) {
    const step = car.step;
    if (step?.reverseFrom !== undefined && progress < .36) {
        const old = stepGeometry(car.tile, car.tile, step.reverseFrom, 0).position;
        const next = stepGeometry(car.tile, car.tile, car.heading, 0).position;
        const forward = directions[step.reverseFrom];
        const t = progress / .36;
        const ease = t * t * (3 - 2 * t);
        const reach = .84 * t * (1 - t);
        const lateralSpeed = 6 * t * (1 - t);
        const forwardSpeed = .84 * (1 - 2 * t);
        return {
            position: {x: old.x + (next.x - old.x) * ease + forward.x * reach,
                y: old.y + (next.y - old.y) * ease + forward.y * reach},
            yaw: Math.atan2((next.y - old.y) * lateralSpeed + forward.y * forwardSpeed,
                (next.x - old.x) * lateralSpeed + forward.x * forwardSpeed),
        };
    }
    const distance = step?.reverseFrom === undefined ? progress : (progress - .36) / .64;
    return stepGeometry(car.tile, step?.to ?? car.tile, car.heading, distance, step?.entry, step?.exit);
}

function stopAtHome(car: Car, now: number) {
    car.stoppedAt = now;
    car.ready = now + (car.vehicleKind === 'police' ? 150 : 350);
    if (car.roadster !== undefined) return;
    car.windowAt = now + 100;
    car.windowSide = visibleSide(car.heading * Math.PI / 2);
    car.nextWindow = car.ready + windowDelay();
}

function windowRow(car: Car, now: number, braking: boolean) {
    if (!braking && now < car.flashUntil) return 8;
    if (car.windowAt !== undefined && car.windowSide) {
        const age = now - car.windowAt;
        const openness = Math.min(age / 580, (1850 - age) / 580, 1);
        if (openness > 0) {
            const stage = openness < .34 ? 1 : openness < .7 ? 2 : 3;
            return stage + (car.windowSide > 0 ? 3 : 0) + (braking ? 8 : 0);
        }
    }
    return braking ? 7 : now < car.flashUntil ? 8 : 0;
}

function drawExhaust(context: CanvasRenderingContext2D, position: Tile, yaw: number,
    size: number, halfW: number, halfH: number, age: number) {
    if (age < 100) return;
    const forwardX = Math.cos(yaw);
    const forwardY = Math.sin(yaw);
    context.save();
    context.fillStyle = '#d1d7df';
    const baseAlpha = context.globalAlpha;
    for (let i = 0; i < 3; i++) {
        const elapsed = age - i * 290;
        if (elapsed < 0) continue;
        const life = (elapsed % 920) / 920;
        const trail = .245 + life * .14;
        const x = position.x - forwardX * trail - forwardY * .07;
        const y = position.y - forwardY * trail + forwardX * .07;
        context.globalAlpha = baseAlpha * (1 - life) * .16;
        context.beginPath();
        context.arc((x - y) * halfW, (x + y) * halfH - size * (.025 + life * .076),
            size * (.013 + life * .023), 0, Math.PI * 2);
        context.fill();
    }
    context.restore();
}

function isGangsterCar(car: Car) {
    return car.vehicleKind === 'ztype' || (car.vehicleKind === undefined && car.roadster === undefined);
}

function createPoliceState(now: number, overrides?: Partial<PoliceChaseState>): PoliceChaseState {
    return {
        mode: 'patrol',
        stopUntil: 0,
        nextStopAt: now + 20_000 + Math.random() * 35_000,
        chaseUntil: 0,
        chaseStartedAt: 0,
        nextRepathAt: 0,
        cooldownUntil: 0,
        modeUntil: 0,
        spinStart: 0,
        swerveOffset: 0,
        swerveTarget: 0,
        swerveSampledAt: now,
        nextSwerveAt: 0,
        chaseChance: overrides?.chaseChance ?? 0.85,
        detectRadius: overrides?.detectRadius ?? 11,
        chaseDurationMs: overrides?.chaseDurationMs ?? 32_000,
        cooldownMs: overrides?.cooldownMs ?? 10_000,
    };
}

function applyPoliceCurve(_car: Car, position: Tile, yaw: number, now: number, pc?: PoliceChaseState): { position: Tile; yaw: number } {
    if (!pc || pc.mode !== 'spin') return { position, yaw };
    const t = Math.min(1, (now - pc.spinStart) / 1500);
    const ease = t * t * (3 - 2 * t);
    return { position, yaw: yaw + ease * Math.PI * 2 };
}

function drawTommyGunFlash(context: CanvasRenderingContext2D, sx: number, sy: number, side: number, size: number, now: number) {
    if (Math.floor(now / 55) % 2 !== 0) return;
    context.save();
    const ox = sx + side * size * 0.19;
    const oy = sy - size * 0.14;
    const grad = context.createRadialGradient(ox, oy, 1, ox, oy, size * 0.18);
    grad.addColorStop(0, 'rgba(255, 248, 190, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 165, 35, 0.75)');
    grad.addColorStop(1, 'rgba(255, 90, 0, 0)');
    context.fillStyle = grad;
    context.beginPath();
    context.arc(ox, oy, size * 0.18, 0, Math.PI * 2);
    context.fill();
    context.restore();
}

export class RetroTraffic {
    private cars = new Map<string, Car>();
    private atlas?: HTMLImageElement;
    private roadsterAtlas?: HTMLImageElement;
    private ztypeAtlas?: HTMLImageElement;
    private policeAtlas?: HTMLImageElement;
    private ztypeConvoys = new Map<string, ZTypeConvoy>();
    private singleCarAtlases = new Map<string, HTMLImageElement>();
    private nextScan = 0;

    /**
     * Register or sync external police patrol cars.
     */
    syncPoliceCars(inputs: PoliceVehicleInput[], now = performance.now()) {
        const keep = new Set<string>();
        for (const p of inputs) {
            const key = `police:${p.id}`;
            keep.add(key);
            const existing = this.cars.get(key);
            if (existing) {
                existing.owner = p.owner;
                if (existing.policeChase) {
                    existing.policeChase.chaseChance = p.chaseChance ?? existing.policeChase.chaseChance;
                    existing.policeChase.detectRadius = p.detectRadius ?? existing.policeChase.detectRadius;
                    existing.policeChase.chaseDurationMs = p.chaseDurationMs ?? existing.policeChase.chaseDurationMs;
                    existing.policeChase.cooldownMs = p.cooldownMs ?? existing.policeChase.cooldownMs;
                }
                continue;
            }
            this.cars.set(key, {
                vehicleKind: 'police',
                owner: p.owner,
                tile: p.tile,
                heading: p.heading ?? 0,
                path: [],
                visited: new Set(),
                recent: [],
                ready: now + 300,
                nextWindow: now + windowDelay(),
                flashUntil: 0,
                nextGreeting: 0,
                lastPlan: 0,
                policeChase: createPoliceState(now, {
                    chaseChance: p.chaseChance ?? 0.85,
                    detectRadius: p.detectRadius ?? 7,
                    chaseDurationMs: p.chaseDurationMs ?? 14_000,
                    cooldownMs: p.cooldownMs ?? 10_000,
                }),
            });
        }
        for (const [id, car] of this.cars) {
            if (id.startsWith('police:') && !keep.has(id)) this.cars.delete(id);
        }
    }

    /** Returns active Z-Type pursuit states (policeId -> chased convoyId & remaining ms). */
    getActivePolicePursuits(now = performance.now()) {
        const active: Array<{ policeId: string; convoyId: string; remainingMs: number }> = [];
        for (const [id, car] of this.cars) {
            if (car.vehicleKind === 'police' && car.policeChase?.targetConvoyId && car.policeChase.chaseUntil > now) {
                active.push({
                    policeId: id.replace(/^police:/, ''),
                    convoyId: car.policeChase.targetConvoyId,
                    remainingMs: car.policeChase.chaseUntil - now,
                });
            }
        }
        return active;
    }

    getCarPosition(carId: string, now = performance.now()): Tile | undefined {
        const car = this.cars.get(carId);
        if (!car || (car.hiddenUntil !== undefined && now < car.hiddenUntil)) return undefined;
        return roadPose(car, car.step?.progress ?? 0).position;
    }

    carAt(screenX: number, screenY: number, halfW: number, halfH: number, now = performance.now(),
        wrapRender?: (x: number, y: number) => Tile): string | undefined {
        let bestId: string | undefined;
        let bestDist = Infinity;
        const size = Math.max(10, halfW * 0.72);
        const hitRadius = Math.max(18, size * 0.48);
        for (const [id, car] of this.cars) {
            if (car.hiddenUntil !== undefined && now < car.hiddenUntil) continue;
            const pos = this.getCarPosition(id, now);
            if (!pos) continue;
            const renderPos = wrapRender ? wrapRender(pos.x, pos.y) : pos;
            const cx = (renderPos.x - renderPos.y) * halfW;
            const cy = (renderPos.x + renderPos.y) * halfH - size * 0.16;
            const d = Math.hypot(screenX - cx, screenY - cy);
            if (d <= hitRadius && d < bestDist) {
                bestDist = d;
                bestId = id;
            }
        }
        return bestId;
    }
    private nextPlan = 0;
    private nextMeet = 0;
    private routing?: {car: Car; work: Generator};
    private parkedScratch = new Map<Car, RoadVehiclePose>();
    private bucketsScratch = new Map<number, RoadVehiclePose[]>();
    private activeBucketLists: RoadVehiclePose[][] = [];
    private blockersScratch: RoadVehiclePose[] = [];
    private nearbyScratch = new Map<number, Car[]>();
    private activeNearbyLists: Car[][] = [];
    private posesScratch: RoadVehiclePose[] = [];
    private probePose: RoadVehiclePose = {x: 0, y: 0, yaw: 0, kind: 'standard', heading: 0};


    draw(context: CanvasRenderingContext2D, world: World, homeSeeds: () => Home[], viewer: string, now: number,
        halfW: number, halfH: number, minX: number, maxX: number, minY: number, maxY: number,
        wrapRender?: (x: number, y: number) => Tile,
        enqueuePaint?: (depth: number, paint: () => void) => void) {
        const paintAtDepth = (position: Tile, paint: () => void) => {
            if (enqueuePaint) {
                const renderPosition = wrapRender ? wrapRender(position.x, position.y) : position;
                enqueuePaint(renderPosition.x + renderPosition.y, paint);
            } else paint();
        };
        const parked = this.parkedScratch;
        const buckets = this.bucketsScratch;
        for (let i = 0; i < this.activeBucketLists.length; i++) this.activeBucketLists[i].length = 0;
        this.activeBucketLists.length = 0;
        buckets.clear();
        parked.clear();
        const bucketKey = (pose: Tile) => Math.floor(pose.x) + 2048 * Math.floor(pose.y);
        const index = (pose: RoadVehiclePose) => {
            const key = bucketKey(pose);
            let bucket = buckets.get(key);
            if (!bucket) {
                bucket = [];
                buckets.set(key, bucket);
                this.activeBucketLists.push(bucket);
            }
            bucket.push(pose);
        };
        const fillHitbox = (car: Car, progress: number, target: RoadVehiclePose): RoadVehiclePose => {
            const {position, yaw} = roadPose(car, progress);
            target.x = position.x;
            target.y = position.y;
            target.yaw = yaw;
            target.kind = 'standard';
            target.heading = car.heading;
            return target;
        };
        const hitbox = (car: Car, progress = car.step?.progress ?? 0): RoadVehiclePose =>
            fillHitbox(car, progress, {x: 0, y: 0, yaw: 0, kind: 'standard', heading: 0});
        const remove = (car: Car) => {
            const pose = parked.get(car);
            if (pose) {
                const bucket = buckets.get(bucketKey(pose));
                if (bucket) {
                    const idx = bucket.indexOf(pose);
                    if (idx !== -1) bucket.splice(idx, 1);
                }
            }
            parked.delete(car);
        };
        const update = (car: Car, pose?: RoadVehiclePose) => {
            const existing = parked.get(car);
            if (existing && !pose) {
                const oldKey = bucketKey(existing);
                fillHitbox(car, car.step?.progress ?? 0, existing);
                const newKey = bucketKey(existing);
                if (oldKey !== newKey) {
                    const oldBucket = buckets.get(oldKey);
                    if (oldBucket) {
                        const idx = oldBucket.indexOf(existing);
                        if (idx !== -1) oldBucket.splice(idx, 1);
                    }
                    index(existing);
                }
                return;
            }
            if (existing) remove(car);
            const nextPose = pose ?? hitbox(car);
            parked.set(car, nextPose);
            index(nextPose);
        };
        const blockers = (pose: RoadVehiclePose, self?: Car) => {
            const key = bucketKey(pose);
            const result = this.blockersScratch;
            result.length = 0;
            const selfPose = self ? parked.get(self) : undefined;
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
                const list = buckets.get(key + dx + 2048 * dy);
                if (!list) continue;
                for (let i = 0; i < list.length; i++) {
                    const other = list[i];
                    if (selfPose === other) continue;
                    result.push(other);
                }
            }
            return result;
        };
        const activeTaxiPoses = roadTaxiPoses(viewer, now);
        for (const pose of activeTaxiPoses) index(pose);
        for (const car of this.cars.values()) update(car);
        const depth = (a: RoadVehiclePose, b: RoadVehiclePose) =>
            Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1 ? 0 : taxiOverlapDepth(a, b);
        if (now >= this.nextScan) {
            this.nextScan = now + 900;
            const seeds = [...homeSeeds()].sort((a,b)=>a.x-b.x || a.y-b.y);
            const active = new Set<string>();
            const palaceCounts = new Map<string, number>();
            for (const home of seeds) {
                const key = `${home.ownerId}:${home.x}:${home.y}`;
                const access = neighbors(home).filter(tile => !world.bridge?.(tile) && world.ownedRoad(tile, home.ownerId));
                const adjacent = access.find(tile => neighbors(tile).some(next =>
                    world.ownedRoad(next, home.ownerId) && world.connects?.(tile, next) !== false)) ?? access[0];
                if (!adjacent) continue;

                if (isPoliceStation(home.buildingId)) {
                    const pKey = `${key}:police`;
                    active.add(pKey);
                    const existing = this.cars.get(pKey);
                    if (existing?.owner === home.ownerId && world.ownedRoad(existing.tile, home.ownerId)) {
                        existing.vehicleKind = 'police';
                        existing.policeChase ??= createPoliceState(now);
                        if (existing.step && (!world.ownedRoad(existing.step.to, home.ownerId) ||
                            world.connects?.(existing.tile, existing.step.to) === false)) {
                            existing.step = undefined;
                            existing.path.length = 0;
                            existing.entry = existing.destination = undefined;
                        }
                        continue;
                    }
                    if (existing) {
                        this.cars.delete(pKey);
                        remove(existing);
                    }
                    const car: Car = {
                        vehicleKind: 'police',
                        owner: home.ownerId,
                        tile: adjacent,
                        heading: headingTo(home, adjacent),
                        path: [],
                        visited: new Set(),
                        recent: [],
                        ready: now + 600,
                        nextWindow: now + windowDelay(),
                        flashUntil: 0,
                        nextGreeting: 0,
                        lastPlan: 0,
                        policeChase: createPoliceState(now),
                    };
                    const pose = hitbox(car);
                    if (blockers(pose).some(other => depth(pose, other) > 0)) continue;
                    this.cars.set(pKey, car);
                    update(car, pose);
                    continue;
                }

                if (isZTypeTownHall(home.buildingId)) {
                    const convoyId = `${key}:ztype`;
                    const leadKey = `${convoyId}:0`;
                    const followerKey = `${convoyId}:1`;
                    const homeId = world.townHall?.(adjacent, home.ownerId) ?? key;
                    let convoy = this.ztypeConvoys.get(convoyId);
                    if (!convoy) {
                        convoy = {
                            colorIndex: 0,
                            phase: 'to_factory',
                            homeId,
                            owner: home.ownerId,
                            evadingUntil: 0,
                            leadKey,
                            followerKey,
                        };
                        this.ztypeConvoys.set(convoyId, convoy);
                    } else {
                        convoy.homeId = homeId;
                    }
                    const slots: Array<{ carKey: string; role: 'lead' | 'follower'; spawnTile: Tile; delay: number }> = [
                        { carKey: leadKey, role: 'lead', spawnTile: adjacent, delay: 400 },
                        { carKey: followerKey, role: 'follower', spawnTile: access[1] ?? adjacent, delay: 1300 },
                    ];
                    for (const slot of slots) {
                        active.add(slot.carKey);
                        const existing = this.cars.get(slot.carKey);
                        if (existing?.owner === home.ownerId && world.ownedRoad(existing.tile, home.ownerId)) {
                            existing.vehicleKind = 'ztype';
                            existing.convoyId = convoyId;
                            existing.convoyRole = slot.role;
                            existing.ztypeColor = convoy.colorIndex;
                            if (existing.step && (!world.ownedRoad(existing.step.to, home.ownerId) ||
                                world.connects?.(existing.tile, existing.step.to) === false)) {
                                existing.step = undefined;
                                existing.path.length = 0;
                                existing.entry = existing.destination = undefined;
                            }
                            continue;
                        }
                        if (existing) {
                            this.cars.delete(slot.carKey);
                            remove(existing);
                        }
                        const car: Car = {
                            vehicleKind: 'ztype',
                            convoyId,
                            convoyRole: slot.role,
                            ztypeColor: convoy.colorIndex,
                            owner: home.ownerId,
                            tile: slot.spawnTile,
                            heading: headingTo(home, slot.spawnTile),
                            path: [],
                            visited: new Set(),
                            recent: [],
                            ready: now + slot.delay,
                            nextWindow: now + windowDelay(),
                            flashUntil: 0,
                            nextGreeting: 0,
                            lastPlan: 0,
                        };
                        const pose = hitbox(car);
                        if (blockers(pose).some(other => depth(pose, other) > 0)) continue;
                        this.cars.set(slot.carKey, car);
                        update(car, pose);
                    }
                    continue;
                }

                if (active.has(key)) continue;
                active.add(key);
                let roadster: RoadsterPaint | undefined;
                if (isRoadsterPalace(home.buildingId)) {
                    const count = palaceCounts.get(home.ownerId) ?? 0;
                    roadster = count % 2 === 0 ? 0 : 1;
                    palaceCounts.set(home.ownerId, count + 1);
                } else if (isSportsCarVilla(home.buildingId)) roadster = 2;
                else if (isBeetleHome(home.buildingId)) roadster = 3;
                else if (isEstateCoupeHome(home.buildingId)) roadster = 4;
                const existing = this.cars.get(key);
                if (existing?.owner === home.ownerId && world.ownedRoad(existing.tile, home.ownerId)) {
                    existing.roadster = roadster;
                    if (existing.step && (!world.ownedRoad(existing.step.to, home.ownerId) ||
                        world.connects?.(existing.tile, existing.step.to) === false)) {
                        existing.step = undefined;
                        existing.path.length = 0;
                        existing.entry = existing.destination = undefined;
                    }
                    continue;
                }
                if (existing) {
                    this.cars.delete(key);
                    remove(existing);
                }
                const car: Car = {roadster, owner: home.ownerId, tile: adjacent, heading: headingTo(home, adjacent),
                    path: [], visited: new Set(), recent: [], ready: now + Math.random() * 1400,
                    nextWindow: now + windowDelay(), flashUntil: 0, nextGreeting: 0, lastPlan: 0};
                const pose = hitbox(car);
                if (blockers(pose).some(other => depth(pose, other) > 0)) continue;
                this.cars.set(key, car);
                update(car, pose);
            }
            for (const [id, car] of this.cars) if (!active.has(id) && !id.startsWith('police:')) {
                remove(car);
                this.cars.delete(id);
            }
            for (const [cid, convoy] of this.ztypeConvoys) {
                if (!this.cars.has(convoy.leadKey) && !this.cars.has(convoy.followerKey)) {
                    this.ztypeConvoys.delete(cid);
                }
            }
        }
        if (!this.cars.size) {
            this.routing = undefined;
            this.posesScratch.length = 0;
            setRetroRoadPoses(this.posesScratch);
            return;
        }
        if (!this.atlas) {
            this.atlas = new Image();
            this.atlas.src = '/Gui/TaxiGui/01_ART/retro-traffic.webp?v=2';
        }
        const checkMeeting = now >= this.nextMeet;
        if (checkMeeting) this.nextMeet = now + 150;
        const nearby = this.nearbyScratch;
        for (let i = 0; i < this.activeNearbyLists.length; i++) this.activeNearbyLists[i].length = 0;
        this.activeNearbyLists.length = 0;
        nearby.clear();
        let planner: Car | undefined;
        if (this.routing && (!parked.has(this.routing.car) || this.routing.work.next().done)) this.routing = undefined;
        if (!this.routing && now >= this.nextPlan) {
            for (const car of this.cars.values()) {
                if (car.step || car.path.length || now < car.ready || (planner && car.lastPlan >= planner.lastPlan)) continue;
                planner = car;
            }
        }
        // Police AI: patrol (lights OFF), ~1/min traffic stops (~30s with lights ON), and smooth road-curve chases.
        for (const [pKey, police] of this.cars) {
            if (police.vehicleKind !== 'police' || !police.policeChase) continue;
            const pc = police.policeChase;

            if (pc.mode === 'spin' && now >= pc.modeUntil) {
                pc.mode = 'think';
                pc.modeUntil = now + 2200 + Math.random() * 1400;
                police.path.length = 0;
                police.stoppedAt = now;
                police.ready = pc.modeUntil;
                continue;
            }
            if ((pc.mode === 'think' || pc.mode === 'flee') && now >= pc.modeUntil) {
                pc.mode = 'patrol';
                pc.fleeFrom = undefined;
                police.stoppedAt = undefined;
                police.path.length = 0;
                continue;
            }
            if (pc.mode === 'chase') {
                const target = pc.targetCarKey ? this.cars.get(pc.targetCarKey) : undefined;
                const dist = target ? Math.hypot(target.tile.x - police.tile.x, target.tile.y - police.tile.y) : 999;
                const hidden = !target || (target.hiddenUntil !== undefined && target.hiddenUntil > now);
                if (hidden || dist > 30 || now >= pc.chaseUntil) {
                    pc.mode = 'patrol';
                    pc.targetCarKey = undefined;
                    pc.targetConvoyId = undefined;
                    pc.chaseUntil = 0;
                    police.path.length = 0;
                    police.ready = now + 300;
                } else {
                    if (now >= pc.nextRepathAt && police.path.length > 1) {
                        const tail = police.path[police.path.length - 1];
                        if (Math.hypot(tail.x - target.tile.x, tail.y - target.tile.y) >= 3) {
                            police.path.length = 0;
                        }
                        pc.nextRepathAt = now + 600;
                    }
                    // Backup unit: after 3.5s of active chase, pull in a nearby free patrol car to intercept
                    if (now - pc.chaseStartedAt >= 3500) {
                        for (const [bKey, backup] of this.cars) {
                            if (bKey === pKey || backup.owner !== police.owner || backup.vehicleKind !== 'police' || !backup.policeChase) continue;
                            const bpc = backup.policeChase;
                            if (bpc.mode !== 'patrol' && bpc.mode !== 'traffic_stop') continue;
                            const bDist = Math.hypot(target.tile.x - backup.tile.x, target.tile.y - backup.tile.y);
                            if (bDist > 22) continue;
                            if (bpc.stopTargetKey) {
                                const prev = this.cars.get(bpc.stopTargetKey);
                                if (prev) { prev.pulledOverBy = undefined; prev.pulledOverUntil = undefined; }
                                bpc.stopTargetKey = undefined;
                                bpc.stopUntil = 0;
                            }
                            bpc.mode = 'chase';
                            bpc.targetCarKey = pc.targetCarKey;
                            bpc.targetConvoyId = pc.targetConvoyId;
                            bpc.chaseStartedAt = now;
                            bpc.chaseUntil = pc.chaseUntil;
                            bpc.nextRepathAt = now + 800;
                            bpc.cooldownUntil = now + bpc.cooldownMs;
                            backup.stoppedAt = undefined;
                            backup.path.length = 0;
                            backup.target = backup.destination = undefined;
                            backup.ready = now;
                            break;
                        }
                    }
                    // Close encounter! After >= 12s of chase, black retro gangsters shoot Tommy-gun; rare spin only at very close range
                    if (dist <= 2.4 && now - pc.chaseStartedAt >= 12_000 && now >= pc.cooldownUntil) {
                        if (target.vehicleKind === undefined && target.roadster === undefined && (target.tommyGunUntil ?? 0) < now) {
                            target.windowAt = now;
                            target.windowSide = visibleSide(target.heading * Math.PI / 2);
                            target.tommyGunUntil = now + 1800;
                            pc.cooldownUntil = now + 6000;
                            if (Math.random() < 0.14 && !police.step) {
                                pc.mode = 'spin';
                                pc.spinStart = now;
                                pc.modeUntil = now + 1300;
                                pc.targetCarKey = undefined;
                                pc.targetConvoyId = undefined;
                                police.path.length = 0;
                                continue;
                            }
                        }
                    }
                }
            }
            if (pc.mode === 'traffic_stop') {
                const target = pc.stopTargetKey ? this.cars.get(pc.stopTargetKey) : undefined;
                if (!target || (target.hiddenUntil !== undefined && target.hiddenUntil > now)) {
                    pc.mode = 'patrol';
                    pc.stopTargetKey = undefined;
                    pc.stopUntil = 0;
                    pc.nextStopAt = now + 45_000 + Math.random() * 25_000;
                    police.path.length = 0;
                } else if (pc.stopUntil === 0) {
                    const dist = Math.hypot(target.tile.x - police.tile.x, target.tile.y - police.tile.y);
                    if (dist <= 1.65) {
                        const holdMs = 1500 + Math.random() * 800;
                        pc.stopUntil = now + holdMs;
                        target.pulledOverUntil = pc.stopUntil;
                        target.stoppedAt = now;
                        target.path.length = 0;
                        police.stoppedAt = now;
                        police.path.length = 0;
                        police.ready = pc.stopUntil;
                    }
                } else if (now >= pc.stopUntil) {
                    target.pulledOverBy = undefined;
                    target.pulledOverUntil = undefined;
                    target.stoppedAt = undefined;
                    target.ready = now + 120;
                    pc.mode = 'think';
                    pc.modeUntil = now + 150;
                    pc.stopTargetKey = undefined;
                    pc.stopUntil = 0;
                    pc.nextStopAt = now + 50_000 + Math.random() * 25_000;
                    police.stoppedAt = undefined;
                    police.ready = pc.modeUntil;
                }
            }

            // Detect gangsters (Z-Type of any color OR black retro Tommy-gun cars) while patrolling or stopping
            if ((pc.mode === 'patrol' || pc.mode === 'traffic_stop') && now >= pc.cooldownUntil) {
                for (const [gKey, gcar] of this.cars) {
                    if (gcar.owner !== police.owner || !isGangsterCar(gcar)) continue;
                    if (gcar.hiddenUntil !== undefined && gcar.hiddenUntil > now) continue;
                    const dist = Math.hypot(gcar.tile.x - police.tile.x, gcar.tile.y - police.tile.y);
                    if (dist > pc.detectRadius) continue;
                    pc.cooldownUntil = now + pc.cooldownMs;
                    if (Math.random() < pc.chaseChance) {
                        if (pc.stopTargetKey) {
                            const prev = this.cars.get(pc.stopTargetKey);
                            if (prev) { prev.pulledOverBy = undefined; prev.pulledOverUntil = undefined; }
                            pc.stopTargetKey = undefined;
                            pc.stopUntil = 0;
                        }
                        pc.mode = 'chase';
                        pc.targetCarKey = gKey;
                        pc.targetConvoyId = gcar.convoyId;
                        pc.chaseStartedAt = now;
                        pc.chaseUntil = now + pc.chaseDurationMs;
                        pc.nextRepathAt = now + 750;
                        pc.nextSwerveAt = now + 700;
                        pc.swerveTarget = Math.random() < 0.5 ? -0.34 : 0.34;
                        if (gcar.convoyId) {
                            const convoy = this.ztypeConvoys.get(gcar.convoyId);
                            if (convoy) convoy.evadingUntil = now + pc.chaseDurationMs;
                        }
                        gcar.evadingUntil = now + pc.chaseDurationMs;
                        gcar.path.length = 0;
                        gcar.ready = now;
                        police.stoppedAt = undefined;
                        police.path.length = 0;
                        police.target = police.destination = undefined;
                        police.ready = now;
                    }
                    break;
                }
            }

            // ~1/min random traffic stop of a nearby civilian car
            if (pc.mode === 'patrol' && now >= pc.nextStopAt) {
                pc.nextStopAt = now + 50_000 + Math.random() * 25_000;
                for (const [cKey, ccar] of this.cars) {
                    if (ccar === police || ccar.owner !== police.owner || ccar.vehicleKind === 'police') continue;
                    if (isGangsterCar(ccar) || (ccar.hiddenUntil !== undefined && ccar.hiddenUntil > now)) continue;
                    const dist = Math.hypot(ccar.tile.x - police.tile.x, ccar.tile.y - police.tile.y);
                    if (dist > 7) continue;
                    pc.mode = 'traffic_stop';
                    pc.stopTargetKey = cKey;
                    pc.stopUntil = 0;
                    ccar.pulledOverBy = pKey;
                    ccar.pulledOverUntil = now + 45_000;
                    ccar.path.length = 0;
                    police.path.length = 0;
                    police.ready = now;
                    break;
                }
            }
        }
        const isOppositeHeading = (h1: number, h2: number) => Math.abs(((h1 - h2) % 4 + 4) % 4) === 2;
        for (const car of this.cars.values()) {
            if (car.hiddenUntil !== undefined && now < car.hiddenUntil) continue;
            const policeChasing = car.vehicleKind === 'police' && car.policeChase &&
                (car.policeChase.mode === 'chase' || car.policeChase.mode === 'spin' || car.policeChase.mode === 'flee');
            const active = car.step;
            car.blocked = false;
            if (active) {
                const from = active.progress;
                let delta = Math.max(0, Math.min(65, now - active.sampledAt)) / (active.end - active.start);
                active.sampledAt = now;
                const isGhosting = !policeChasing && car.ghostUntil !== undefined && now < car.ghostUntil;
                if (isGhosting) {
                    const max = car.retreating ? Math.max(0, from - delta * .75) : Math.min(1, from + delta);
                    active.progress = max;
                } else {
                    const pose = hitbox(car, from);
                    const near = blockers(pose, car);
                    // Smooth following-distance deceleration behind same-lane traffic
                    if (!car.retreating && !policeChasing && near.length > 0) {
                        const fwd = directions[car.heading];
                        for (let j = 0; j < near.length; j++) {
                            const other = near[j];
                            if (other.heading === undefined || isOppositeHeading(car.heading, other.heading)) continue;
                            const ahead = (other.x - pose.x) * fwd.x + (other.y - pose.y) * fwd.y;
                            const lat = Math.abs((other.x - pose.x) * (-fwd.y) + (other.y - pose.y) * fwd.x);
                            if (ahead > 0.15 && ahead < 0.72 && lat < 0.25) {
                                delta *= ahead < 0.45 ? 0.25 : 0.55;
                                break;
                            }
                        }
                    }
                    const max = car.retreating ? Math.max(0, from - delta * .75) : Math.min(1, from + delta);
                    const samples = Math.max(1, Math.ceil(Math.abs(max - from) * 32));
                    const probe = this.probePose;
                    const isUTurning = active.reverseFrom !== undefined && from < 0.4;
                    for (let i = 1; i <= samples; i++) {
                        const progress = from + (max - from) * i / samples;
                        const candidate = fillHitbox(car, progress, probe);
                        let hit = false;
                        for (let j = 0; j < near.length; j++) {
                            const other = near[j];
                            if (other.heading !== undefined && isOppositeHeading(car.heading, other.heading)) {
                                // Ignore oncoming lane traffic unless directly overlapping
                                if (depth(candidate, other) <= 0.35) continue;
                            }
                            if (isUTurning && depth(candidate, other) <= 0.35) continue;
                            const overlap = depth(candidate, other);
                            if (overlap > 0 && overlap >= depth(pose, other) - .0001) {
                                hit = true;
                                break;
                            }
                        }
                        if (hit) {
                            car.blocked = true;
                            break;
                        }
                        active.progress = progress;
                    }
                }
                if (car.retreating) {
                    if (active.progress < from - 0.0001) {
                        car.retreatStalledSince = undefined;
                    } else if (car.blocked) {
                        car.retreatStalledSince ??= now;
                        if (now - car.retreatStalledSince > 650) {
                            car.retreating = false;
                            car.retreatStalledSince = undefined;
                            car.noRetreatUntil = now + 2200;
                        }
                    }
                }
                if (!car.retreating) {
                    if (car.blocked) {
                        car.blockedSince ??= now;
                        const blockedFor = now - car.blockedSince;
                        // Police in active chase never ghost; civilians only use ghosting as a last-resort anti-deadlock fallback
                        const ghostThreshold = policeChasing ? Infinity : 4500 + (car.lastPlan % 700);
                        let startedGhost = false;
                        if (blockedFor >= ghostThreshold) {
                            car.ghostUntil = now + 1200;
                            car.blockedSince = undefined;
                            car.retreatStalledSince = undefined;
                            car.noRetreatUntil = undefined;
                            startedGhost = true;
                        }
                        if (!startedGhost && blockedFor > (policeChasing ? 400 : 800) + (car.lastPlan % 250) && (car.noRetreatUntil ?? 0) <= now) {
                            if (active.progress > .08) {
                                car.retreating = true;
                                car.retreatStalledSince = undefined;
                            } else {
                                car.blockedAvoid = tileKey(active.to);
                                car.step = undefined;
                                car.path.length = 0;
                                car.destination = car.target = undefined;
                                car.heading = active.reverseFrom ?? car.heading;
                                car.retreating = false;
                                car.blockedSince = undefined;
                                car.retreatStalledSince = undefined;
                                car.ready = now + (policeChasing ? 50 : 120);
                            }
                        }
                    } else {
                        car.blockedSince = undefined;
                        car.retreatStalledSince = undefined;
                    }
                }
                if (car.step && car.retreating && active.progress === 0) {
                    car.blockedAvoid = tileKey(active.to);
                    car.step = undefined;
                    car.path.length = 0;
                    car.destination = car.target = undefined;
                    car.heading = active.reverseFrom ?? car.heading;
                    car.retreating = false;
                    car.blockedSince = undefined;
                    car.retreatStalledSince = undefined;
                    car.ready = now + (car.vehicleKind === 'police' ? 120 : 250);
                }
                update(car);
            }
            if (car.step && active && active.progress >= 1) {
                car.tile = world.wrapTile ? world.wrapTile(active.to) : active.to;
                car.entry = active.exit === undefined ? undefined : active.heading;
                car.step = undefined;
                car.blockedSince = undefined;
                car.blockedAvoid = undefined;
                car.retreatStalledSince = undefined;
                car.noRetreatUntil = undefined;
                if (car.ghostUntil !== undefined && now >= car.ghostUntil) car.ghostUntil = undefined;
                if (!car.path.length && car.destination) {
                    if (car.vehicleKind === 'ztype' && car.convoyRole === 'lead' && car.convoyId) {
                        const convoy = this.ztypeConvoys.get(car.convoyId);
                        if (convoy) {
                            if (convoy.phase === 'to_factory' &&
                                neighbors(car.tile).some(tile => world.factory?.(tile, car.owner) === car.destination)) {
                                car.visited.add(car.destination);
                                convoy.phase = 'to_townhall';
                                car.stoppedAt = now;
                                car.ready = now + 2200;
                            } else if (convoy.phase === 'to_townhall' &&
                                neighbors(car.tile).some(tile => world.townHall?.(tile, car.owner) === car.destination)) {
                                convoy.colorIndex = (convoy.colorIndex + 1) % ZTYPE_COLORS.length;
                                const lead = this.cars.get(convoy.leadKey);
                                const follower = this.cars.get(convoy.followerKey);
                                if (lead) lead.ztypeColor = convoy.colorIndex;
                                if (follower) follower.ztypeColor = convoy.colorIndex;
                                convoy.phase = 'to_factory';
                                car.stoppedAt = now;
                                car.ready = now + 2400;
                            }
                        }
                    } else if (neighbors(car.tile).some(tile => world.residence(tile, car.owner) === car.destination)) {
                        car.visited.add(car.destination);
                        if (isGangsterCar(car) && (car.evadingUntil ?? 0) > now) {
                            car.hiddenUntil = now + 10_000 + Math.random() * 6_000;
                            car.evadingUntil = undefined;
                            car.path.length = 0;
                        } else {
                            stopAtHome(car, now);
                        }
                    }
                    car.destination = undefined;
                }
                if (!car.path.length) car.target = undefined;
            }
            if (!car.step && now < car.ready && car.blockedSince !== undefined) {
                car.blocked = true;
            }
            const heldByPolice = car.pulledOverUntil !== undefined && now < car.pulledOverUntil;
            const policePaused = car.vehicleKind === 'police' && car.policeChase &&
                (car.policeChase.mode === 'think' || (car.policeChase.mode === 'traffic_stop' && car.policeChase.stopUntil > now));
            if (!car.step && !heldByPolice && !policePaused && now >= car.ready) {
                car.stoppedAt = undefined;
                if (car === planner) {
                    this.nextPlan = now + 25;
                    car.lastPlan = now;
                    const work = plan(world, car, this.cars.values(), activeTaxiPoses, this.ztypeConvoys, this.cars);
                    const complete = work.next().done;
                    if (!complete) this.routing = {car, work};
                    if (complete && !car.path.length) {
                        if (car.vehicleKind === 'police') {
                            car.ready = now + 80;
                        } else if (car.vehicleKind === 'ztype') {
                            car.ready = now + 150;
                        } else {
                            car.ready = now + 200;
                        }
                    }
                }
                const rawTo = car.path.shift();
                const to = rawTo && world.wrapTile
                    ? {
                        x: car.tile.x + (Math.abs(rawTo.x - car.tile.x) <= 1 ? rawTo.x - car.tile.x : rawTo.x > car.tile.x ? -1 : 1),
                        y: car.tile.y + (Math.abs(rawTo.y - car.tile.y) <= 1 ? rawTo.y - car.tile.y : rawTo.y > car.tile.y ? -1 : 1),
                    }
                    : rawTo;
                if (to) {
                    if (!world.ownedRoad(to, car.owner) || world.connects?.(car.tile, to) === false) {
                        car.path.length = 0;
                        car.entry = car.destination = car.target = undefined;
                    } else {
                        const heading = headingTo(car.tile, to);
                        if (heading < 0) {
                            car.path.length = 0;
                            car.entry = car.destination = car.target = undefined;
                        } else {
                        const following = car.path[0] ? headingTo(to, car.path[0]) : heading;
                        const exit = following >= 0 && following % 2 !== heading % 2 ? following : undefined;
                        let duration = world.bridge?.(to) ? 780 : homeAt(world, to, car.owner) ? 1280 : exit === undefined ? 930 : 1120;
                        if (car.vehicleKind === 'ztype' && car.convoyId) {
                            const convoy = this.ztypeConvoys.get(car.convoyId);
                            if (convoy && convoy.evadingUntil > now) duration = Math.round(duration * 0.56);
                        } else if ((car.evadingUntil ?? 0) > now) {
                            duration = Math.round(duration * 0.56);
                        } else if (car.vehicleKind === 'police' && car.policeChase) {
                            const pm = car.policeChase.mode;
                            if (pm === 'chase' || pm === 'flee' || pm === 'spin') duration = Math.round(duration * 0.52);
                            else if (pm === 'traffic_stop') duration = Math.round(duration * 0.78);
                        }
                        const reverseFrom = car.hasMoved && Math.abs(heading - car.heading) === 2 ? car.heading : undefined;
                        const beforePose = hitbox(car);
                        const previousHeading = car.heading;
                        car.step = {to, heading, start: now, end: now + duration + (reverseFrom === undefined ? 0 : 430),
                            entry: car.entry, exit, reverseFrom, progress: 0, sampledAt: now};
                        car.heading = heading;
                        const startPose = hitbox(car);
                        const aheadPose = fillHitbox(car, 0.22, this.probePose);
                        const isGhosting = !policeChasing && car.ghostUntil !== undefined && now < car.ghostUntil;
                        let blockedStart = false;
                        if (!isGhosting) {
                            const near = blockers(startPose, car);
                            for (let j = 0; j < near.length; j++) {
                                const other = near[j];
                                if (other.heading !== undefined && isOppositeHeading(car.heading, other.heading)) {
                                    if (depth(startPose, other) <= 0.35) continue;
                                }
                                if (reverseFrom !== undefined && depth(startPose, other) <= 0.35) continue;
                                const dStart = depth(startPose, other);
                                if (dStart <= 0) continue;
                                const dBefore = depth(beforePose, other);
                                const dAhead = depth(aheadPose, other);
                                // Allow turning/pulling away when stepping into an empty tile clears a tight rear follower.
                                if (dAhead <= 0.001 && dAhead < dStart) continue;
                                if (dStart >= dBefore - 0.0001) {
                                    blockedStart = true;
                                    break;
                                }
                            }
                        }
                        if (blockedStart) {
                            car.heading = previousHeading;
                            car.step = undefined;
                            car.blocked = true;
                            car.blockedSince ??= now;
                            const blockedFor = now - car.blockedSince;
                            const ghostThreshold = policeChasing ? Infinity : 2500 + (car.lastPlan % 700);
                            let startedGhost = false;
                            if (blockedFor >= ghostThreshold) {
                                car.ghostUntil = now + 1200;
                                car.blockedSince = undefined;
                                car.blockedAvoid = undefined;
                                car.path.unshift(to);
                                car.ready = now;
                                startedGhost = true;
                            }
                            if (!startedGhost && blockedFor >= (policeChasing ? 350 : 700) + (car.lastPlan % 250)) {
                                // Clear stuck path so the car immediately re-plans an open alternative exit.
                                car.blockedAvoid = tileKey(to);
                                car.path.length = 0;
                                car.destination = car.target = undefined;
                                car.ready = now + (policeChasing ? 40 : 80);
                            } else if (!startedGhost) {
                                car.path.unshift(to);
                                car.ready = now + (policeChasing ? 45 : 90);
                            }
                        } else {
                            car.hasMoved = true;
                            car.blockedSince = undefined;
                            car.blockedAvoid = undefined;
                        }
                        }
                    }
                }
            }
            const step = car.step;
            const progress = step?.progress ?? 0;
            update(car);
            const from = car.tile;
            const pose = roadPose(car, progress);
            const curved = car.vehicleKind === 'police'
                ? applyPoliceCurve(car, pose.position, pose.yaw, now, car.policeChase)
                : pose;
            const { position, yaw } = curved;
            if (car.vehicleKind === undefined && car.roadster === undefined && step && now >= car.nextWindow) {
                car.windowSide = visibleSide(yaw);
                car.windowAt = now;
                car.nextWindow = now + windowDelay();
            }
            const renderPos = wrapRender ? wrapRender(position.x, position.y) : position;
            const x = (renderPos.x - renderPos.y) * halfW;
            const y = (renderPos.x + renderPos.y) * halfH;
            if (x < minX || x > maxX || y < minY || y > maxY) continue;
            if (car.vehicleKind === 'police') {
                if (!this.policeAtlas) {
                    this.policeAtlas = new Image();
                    this.policeAtlas.src = '/Gui/TaxiGui/01_ART/police-traffic.webp';
                }
                if (!this.policeAtlas.naturalWidth) continue;
                const angle = (Math.round(yaw * 32 / Math.PI) + 64) % 64;
                const mode = car.policeChase?.mode;
                const lightsActive = mode === 'traffic_stop' || mode === 'chase';
                const lightBlock = lightsActive ? (Math.floor(now / 160) % 2 === 0 ? 1 : 2) : 0;
                const size = Math.max(10, halfW * .72);
                const atlas = this.policeAtlas;
                paintAtDepth(position, () => context.drawImage(atlas, (angle % 16) * 128, (lightBlock * 4 + Math.floor(angle / 16)) * 128,
                    128, 128, x - size / 2, y - size * .66, size, size));
                continue;
            }
            if (car.roadster === undefined && checkMeeting && step && now >= car.nextGreeting) {
                const facing = directions[car.heading];
                for (const place of [from, step.to, {x: step.to.x + facing.x, y: step.to.y + facing.y}]) {
                    for (const other of nearby.get(tileKey(place)) ?? []) {
                        if (now < car.nextGreeting || now < other.nextGreeting || Math.abs(car.heading - other.heading) !== 2) continue;
                        const dx = other.tile.x - from.x;
                        const dy = other.tile.y - from.y;
                        if (dx * facing.y !== dy * facing.x || dx * facing.x + dy * facing.y < 0) continue;
                        car.flashUntil = other.flashUntil = now + 480;
                        car.nextGreeting = other.nextGreeting = now + 4500;
                    }
                }
                for (const place of [from, step.to]) {
                    const key = tileKey(place);
                    const bucket = nearby.get(key);
                    if (bucket) bucket.push(car);
                    else {
                        const list = [car];
                        nearby.set(key, list);
                        this.activeNearbyLists.push(list);
                    }
                }
            }
            if (car.vehicleKind === 'ztype') {
                if (!this.ztypeAtlas) {
                    this.ztypeAtlas = new Image();
                    this.ztypeAtlas.src = '/Gui/TaxiGui/01_ART/ztype-traffic.webp';
                }
                if (!this.ztypeAtlas.naturalWidth) continue;
                const angle = (Math.round(yaw * 32 / Math.PI) + 64) % 64;
                const colorIdx = (car.ztypeColor ?? 0) % ZTYPE_COLORS.length;
                const size = Math.max(10, halfW * .72);
                const atlas = this.ztypeAtlas;
                paintAtDepth(position, () => context.drawImage(atlas, (angle % 16) * 128, (colorIdx * 4 + Math.floor(angle / 16)) * 128,
                    128, 128, x - size / 2, y - size * .66, size, size));
                continue;
            }
            if (car.roadster === 2 || car.roadster === 3 || car.roadster === 4) {
                const art = SINGLE_CAR_ATLASES[car.roadster];
                let atlas = this.singleCarAtlases.get(art);
                if (!atlas) {
                    atlas = new Image();
                    atlas.src = `/Gui/TaxiGui/01_ART/${art}.webp`;
                    this.singleCarAtlases.set(art, atlas);
                }
                if (!atlas.naturalWidth) continue;
                const angle = (Math.round(yaw * 32 / Math.PI) + 64) % 64;
                const size = Math.max(10, halfW * .69);
                const idleSince = car.stoppedAt ?? (car.blocked ? car.blockedSince : undefined);
                paintAtDepth(position, () => {
                    if (car.roadster === 2 && idleSince !== undefined) drawExhaust(context, position, yaw, size, halfW, halfH, now - idleSince);
                    context.drawImage(atlas, angle % 16 * 128, Math.floor(angle / 16) * 128,
                        128, 128, x - size / 2, y - size * .66, size, size);
                });
                continue;
            }
            if (car.roadster !== undefined) {
                if (!this.roadsterAtlas) {
                    this.roadsterAtlas = new Image();
                    this.roadsterAtlas.src = '/Gui/TaxiGui/01_ART/roadster-traffic.webp';
                }
                if (!this.roadsterAtlas.naturalWidth) continue;
                const angle = (Math.round(yaw * 16 / Math.PI) + 32) % 32;
                const size = Math.max(10, halfW * .69);
                const atlas = this.roadsterAtlas;
                const color = car.roadster;
                paintAtDepth(position, () => context.drawImage(atlas, angle % 16 * 128, (color * 2 + Math.floor(angle / 16)) * 128,
                    128, 128, x - size / 2, y - size * .66, size, size));
                continue;
            }
            if (!this.atlas.naturalWidth) continue;
            const frame = (Math.round(yaw * 8 / Math.PI) + 16) % 16;
            const row = windowRow(car, now, car.blocked === true || car.stoppedAt !== undefined || Boolean(step && car.destination && !car.path.length && progress > .82));
            const size = Math.max(10, halfW * .70);
            const atlas = this.atlas;
            const gunFlashSide = car.tommyGunUntil !== undefined && now < car.tommyGunUntil ? car.windowSide ?? 1 : null;
            paintAtDepth(position, () => {
                context.drawImage(atlas, frame * 128, row * 128, 128, 128, x - size / 2, y - size * .66, size, size);
                if (gunFlashSide !== null) drawTommyGunFlash(context, x, y, gunFlashSide, size, now);
            });
        }
        const posesOut = this.posesScratch;
        posesOut.length = 0;
        for (const pose of parked.values()) posesOut.push(pose);
        setRetroRoadPoses(posesOut);
    }
}

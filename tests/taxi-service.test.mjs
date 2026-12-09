import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/game/taxi/taxiService.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
const service = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const {drawTaxis, findTaxi, launchTaxi, stopTaxi, taxiAt, taxiId, taxiStats, taxisOnLine, tickTaxis} = service;

function exampleWorld() {
    const road = new Set(['0,0', '1,0', '2,0', '3,0']);
    const paved = new Set();
    const stops = new Map([
        ['1,1', {id: 'house', x: 1, y: 1, name: 'Дом', purpose: 'Домой после смены'}],
        ['3,1', {id: 'farm', x: 3, y: 1, name: 'Грядка', purpose: 'За урожаем'}],
    ]);
    const key = ({x, y}) => `${x},${y}`;
    return {road: tile => road.has(key(tile)), paved: tile => paved.has(key(tile)), stop: tile => stops.get(key(tile)),
        removeRoad: id => road.delete(id), pave: id => paved.add(id)};
}

test('a vehicle waits and completes a trip between distinct buildings on connected roads', () => {
    const owner = 'driver';
    const world = exampleWorld();
    const depot = 'depot';
    const id = taxiId(owner, depot, 'standard', 1);
    assert.deepEqual(taxiStats(owner, depot), {trips: 0, failed: 0, quickTrips: 0, pickupMs: 0, fare: 0, rating: 5, streetRequestDone: false});
    assert.equal(launchTaxi(owner, depot, {x: 5, y: 5}, 'standard', 1, 1, world, 0), false);
    assert.equal(launchTaxi(owner, depot, {x: 0, y: 1}, 'standard', 1, 1, world, 0), true);
    assert.equal(launchTaxi(owner, depot, {x: 0, y: 1}, 'standard', 2, 1, world, 0), false);
    assert.equal(findTaxi(id).phase, 'waiting');
    world.pave('0,0');
    tickTaxis(4500, owner, world, () => true);
    const taxi = findTaxi(id);
    assert.equal(taxi.phase, 'pickup');
    assert.notEqual(taxi.ride.from.id, taxi.ride.to.id);
    assert.equal(taxi.ride.reason, taxi.ride.to.purpose);
    for (let now = 5150; now <= 15000 && taxiStats(owner, depot).trips === 0; now += 650) {
        tickTaxis(now, owner, world, () => true);
        assert.ok(world.road(taxi.tile));
        if (taxi.next) assert.ok(world.road(taxi.next));
    }
    assert.equal(taxiStats(owner, depot).trips, 1);
    assert.equal(taxiStats(owner, depot).fare, 35);
    assert.ok(taxiStats(owner, depot).pickupMs > 0);
    assert.equal(taxiStats(owner, depot).streetRequestDone, true);
    assert.equal(taxisOnLine(owner, depot), 1);
    stopTaxi(id);
});

test('unloaded tiles pause a ride, while removal of a loaded road cancels it once', () => {
    const owner = 'road-owner';
    const depot = 'depot';
    const world = exampleWorld();
    const id = taxiId(owner, depot, 'minivan', 1);
    assert.equal(launchTaxi(owner, depot, {x: 0, y: 1}, 'minivan', 1, 2, world, 0), true);
    tickTaxis(4500, owner, world, () => true);
    const taxi = findTaxi(id);
    assert.ok(taxi.ride);
    world.loaded = () => false;
    world.removeRoad('0,0');
    tickTaxis(16000, owner, world, () => true);
    assert.equal(findTaxi(id), taxi);
    assert.equal(taxiStats(owner, depot).failed, 0);
    world.loaded = () => true;
    tickTaxis(17000, owner, world, () => true);
    tickTaxis(18000, owner, world, () => true);
    assert.equal(findTaxi(id), undefined);
    assert.equal(taxiStats(owner, depot).failed, 1);
    assert.equal(taxiStats(owner, depot).rating, 4.8);
    assert.equal(taxiStats(owner, depot).fare, 0);
});

test('the map draws three taxi sizes and returns the clicked car only for its owner', () => {
    const owner = 'map-owner';
    const world = exampleWorld();
    for (const [index, kind] of ['standard', 'comfort', 'minivan'].entries()) {
        assert.equal(launchTaxi(owner, 'map-depot', {x: index, y: 1}, kind, 1, 3, world, 0), true);
    }
    const squares = [];
    const context = {fillStyle: '', fillRect(x, y, width, height) { squares.push({x, y, width, height}); }};
    drawTaxis(context, owner, 64, 32, 0, -64, 256, -64, 128);
    assert.deepEqual(squares.filter((_, index) => index % 2).map(square => square.width), [11, 15, 19]);
    assert.equal(taxiAt(52, 32, owner), taxiId(owner, 'map-depot', 'comfort', 1));
    assert.equal(taxiAt(52, 32, 'visitor'), undefined);
});

test('the standard sedan draws intermediate steering frames and retains its click target', () => {
    const savedImage = globalThis.Image;
    globalThis.Image = class {complete = true; naturalWidth = 384;};
    const owner = 'sedan-sprite';
    const tile = {x: 0, y: 0};
    const route = [{x: 1, y: 0}, {x: 1, y: 1}, {x: 0, y: 1}, tile];
    const world = {road: t => [tile, ...route].some(p => p.x === t.x && p.y === t.y), paved: () => false, stop: () => undefined};
    const depot = 'sprite-depot';
    const id = taxiId(owner, depot, 'standard', 1);
    let drawn;
    const ctx = {
        drawImage(image, ...args) { drawn = {url:image.src,args}; },
        fillRect() { assert.fail('The loaded sedan should use its sprite'); },
    };
    try {
        assert(launchTaxi(owner, depot, {x: -1, y: 0}, 'standard', 1, 1, world, 0));
        const taxi = findTaxi(id);
        taxi.path = [...route];
        tickTaxis(taxi.due, owner, world, () => true);
        drawTaxis(ctx, owner, 64, 32, taxi.started, -128, 128, -128, 128);
        assert.equal(drawn.url,'/Gui/TaxiGui/01_ART/standard-sedan-map.webp');
        assert.equal(taxiAt(drawn.args[4]+drawn.args[6]/2,drawn.args[5]+drawn.args[7]/2,owner),id);
        const before = taxi.due - 1;
        drawTaxis(ctx, owner, 64, 32, before, -128, 128, -128, 128);
        assert.equal(drawn.url,'/Gui/TaxiGui/01_ART/standard-sedan-turns.webp');
        const [position]=service.taxiPresenceSnapshot(owner,before);
        assert.ok(position.turn.amount > .2 && position.turn.amount < .8);
        tickTaxis(taxi.due,owner,world,()=>true);
        const [continued]=service.taxiPresenceSnapshot(owner,taxi.started);
        assert.ok(Math.hypot(position.x+position.lane.x-continued.x-continued.lane.x,
            position.y+position.lane.y-continued.y-continued.lane.y)<.01);
    } finally {
        if (savedImage === undefined) delete globalThis.Image;
        else globalThis.Image = savedImage;
        stopTaxi(id);
    }
});

test('an authenticated player sees remote map poses without getting a local taxi hit target', () => {
    service.clearRemoteTaxis();
    const world = exampleWorld();
    const owner = 'shared-car-owner';
    const viewer = 'shared-car-viewer';
    const id = taxiId(owner, 'depot', 'comfort', 1);
    assert.equal(launchTaxi(owner, 'depot', {x: 0, y: 1}, 'comfort', 1, 1, world, 100000), true);
    const poses = service.taxiPresenceSnapshot(owner, 100000);
    assert.equal(poses.length, 1);
    assert.deepEqual(Object.keys(poses[0]).sort(), ['heading', 'kind', 'lane', 'moving', 'x', 'y']);
    service.readRemoteTaxiPresence(owner, 100000, [...poses, {...poses[0], x: -1}], 100000, 1000, 1000);
    service.readRemoteTaxiPresence(owner, 99999, [], 100000, 1000, 1000);
    const context = {count: 0, fillRect() { this.count++; }};
    drawTaxis(context, viewer, 64, 32, 100000, -64, 256, -64, 128);
    assert.equal(context.count, 2);
    assert.equal(taxiAt(0, -8, viewer), undefined);
    drawTaxis(context, viewer, 64, 32, 118001, -64, 256, -64, 128);
    assert.equal(context.count, 2);
    stopTaxi(id);
    service.clearRemoteTaxis();
});

test('a taxi reaches the other road through an oriented bridge', () => {
    const owner = 'bridge-driver';
    const depot = 'bridge-depot';
    const id = taxiId(owner, depot, 'comfort', 1);
    const world = exampleWorld();
    world.bridge = tile => tile.x === 2 && tile.y === 0;
    const originalStop = world.stop;
    world.stop = tile => tile.x === 0 && tile.y === -1
        ? {id: 'local-shop', ...tile, name: 'Магазин'} : originalStop(tile);
    world.connects = (from, to) => (from.x !== 2 && to.x !== 2) || from.y === to.y;
    assert.equal(launchTaxi(owner, depot, {x: 0, y: 1}, 'comfort', 1, 1, world, 0), true);
    let crossed = false;
    for (let time = 4500; time < 22000 && !taxiStats(owner, depot).trips; time += 600) {
        tickTaxis(time, owner, world, () => true);
        crossed ||= findTaxi(id)?.tile.x === 2;
    }
    assert.equal(crossed, true);
    assert.equal(taxiStats(owner, depot).trips, 1);
    stopTaxi(id);
});

test('remote taxis interpolate along road edges and retain corners between presence updates', () => {
    service.clearRemoteTaxis();
    service.readRemoteTaxiPresence('remote-driver', 200000, [{
        kind: 'comfort', x: .5, y: 0, heading: 0, moving: true,
        route: [{x: 1, y: 0, ms: 300}, {x: 1, y: 1, ms: 600}, {x: 4, y: 1, ms: 600}],
    }], 200000, 100, 100);
    const positions = [];
    const context = {fillRect(x, y, width) {
        if (width === 15) positions.push([x + width / 2, y + width]);
    }};
    for (const time of [200000, 200150, 200300, 200600, 201300]) {
        drawTaxis(context, 'viewer', 64, 32, time, -64, 256, -64, 128);
    }
    const rounded = positions.map(point => point.map(n => Number(n.toFixed(2))));
    assert.deepEqual(rounded, [[20.42, 21.79], [36.42, 29.79], [52.42, 37.79], [20.42, 43.26], [-11.58, 58.21]]);
    service.clearRemoteTaxis();
});

test('an empty taxi crosses only to a connected bank without earning a fare', () => {
    const owner = 'reposition-driver';
    const depot = 'reposition-depot';
    const id = taxiId(owner, depot, 'comfort', 1);
    const world = exampleWorld();
    world.bridge = ({x, y}) => x === 2 && y === 0;
    world.connects = (from, to) => (!world.bridge(from) && !world.bridge(to)) || from.y === to.y;
    world.stop = () => undefined;
    assert.equal(launchTaxi(owner, depot, {x: 0, y: 1}, 'comfort', 1, 1, world, 0), true);
    for (let time = 4500; time < 10000; time += 600) tickTaxis(time, owner, world, () => true);
    assert.deepEqual(findTaxi(id).tile, {x: 3, y: 0});
    assert.equal(taxiStats(owner, depot).trips, 0);
    assert.equal(taxiStats(owner, depot).fare, 0);
    stopTaxi(id);
});

test('two taxis sharing a depot exit reserve separate tiles and queue until the exit clears', () => {
    const owner = 'queued-traffic';
    const origin = {x: 0, y: 1};
    const world = exampleWorld();
    const first = taxiId(owner, 'depot', 'standard', 1);
    const second = taxiId(owner, 'depot', 'standard', 2);
    assert.equal(launchTaxi(owner, 'depot', origin, 'standard', 1, 3, world, 0), true);
    assert.equal(launchTaxi(owner, 'depot', origin, 'standard', 2, 3, world, 0), true);
    assert.deepEqual(findTaxi(second).queuedAt, origin);
    assert.equal(service.taxiPresenceSnapshot(owner, 0).length, 1);
    findTaxi(first).path = [{x: 1, y: 0}, {x: 2, y: 0}];
    tickTaxis(4500, owner, world, () => true);
    assert.deepEqual(findTaxi(first).next, {x: 1, y: 0});
    assert.ok(findTaxi(second).queuedAt);
    tickTaxis(5200, owner, world, () => true);
    assert.equal(findTaxi(second).queuedAt, undefined);
    assert.deepEqual(findTaxi(second).tile, {x: 0, y: 0});
    stopTaxi(first); stopTaxi(second);
});

test('opposite traffic passes side by side across the same bridge tile', () => {
    const owner = 'bridge-traffic';
    const world = exampleWorld();
    world.bridge = ({x, y}) => x === 1 && y === 0;
    world.connects = (from, to) => (!world.bridge(from) && !world.bridge(to)) || from.y === to.y;
    world.stop = () => undefined;
    const first = taxiId(owner, 'a', 'standard', 1);
    const second = taxiId(owner, 'b', 'standard', 1);
    assert.equal(launchTaxi(owner, 'a', {x: 0, y: 1}, 'standard', 1, 1, world, 0), true);
    assert.equal(launchTaxi(owner, 'b', {x: 2, y: 1}, 'standard', 1, 1, world, 0), true);
    const a = findTaxi(first);
    const b = findTaxi(second);
    a.path = [{x: 1,y: 0}, {x: 2,y: 0}];
    b.path = [{x: 1,y: 0}, {x: 0,y: 0}];
    b.heading = 2;
    let met = false;
    for (let now = 4500; now <= 5800; now += 20) {
        tickTaxis(now, owner, world, () => true);
        const [forward, opposite] = service.taxiPresenceSnapshot(owner, now);
        if (Math.abs(forward.x - opposite.x) < .2) {
            assert.ok(Math.abs(forward.lane.y - .181) < .001 && Math.abs(opposite.lane.y + .105) < .001);
            met = true;
        }
    }
    assert.equal(met, true);
    assert.equal(a.tile.x, 2);
    assert.equal(b.tile.x, 0);
    stopTaxi(first); stopTaxi(second);
});

test('a known foreign taxi blocks local entry until its occupancy moves or expires', () => {
    const owner = 'traffic-viewer';
    const world = exampleWorld();
    const id = taxiId(owner, 'depot', 'standard', 1);
    const blocker = {kind: 'standard', x: 1, y: 0, heading: 0, moving: false};
    service.clearRemoteTaxis();
    assert.equal(launchTaxi(owner, 'depot', {x: 0, y: 1}, 'standard', 1, 1, world, 0), true);
    service.readRemoteTaxiPresence('traffic-other', 4500, [blocker], 4500, 10, 10);
    findTaxi(id).path = [{x: 1, y: 0}];
    tickTaxis(4500, owner, world, () => true);
    assert.ok(findTaxi(id).stepTo > .502 && findTaxi(id).stepTo < .504);
    service.readRemoteTaxiPresence('traffic-other', 4900, [], 4900, 10, 10);
    tickTaxis(4900, owner, world, () => true);
    assert.equal(findTaxi(id).stepTo, 1);
    assert.deepEqual(findTaxi(id).next, {x: 1, y: 0});
    stopTaxi(id);
    service.clearRemoteTaxis();
});

test('a car on a T side road gives way until a straight car clears', () => {
    const owner = 'junction-priority';
    const junction = {x: 2, y: 2};
    const road = new Set(['1,2', '2,1', '2,2', '2,3', '2,4']);
    const world = {road: ({x,y}) => road.has(x+','+y), paved: () => false, stop: () => undefined};
    const sideId = taxiId(owner, 'side', 'standard', 1);
    const straightId = taxiId(owner, 'straight', 'standard', 1);
    assert.equal(launchTaxi(owner, 'side', {x: 0, y: 2}, 'standard', 1, 1, world, 0), true);
    assert.equal(launchTaxi(owner, 'straight', {x: 3, y: 1}, 'standard', 1, 1, world, 0), true);
    const side = findTaxi(sideId);
    const straight = findTaxi(straightId);
    side.tile = {x:1, y:2};
    side.heading = 0;
    side.path = [junction, {x:2,y:1}];
    straight.heading = 1;
    straight.path = [junction, {x:2,y:3}, {x:2,y:4}];
    tickTaxis(4500, owner, world, () => true);
    assert.ok(side.stepTo < .4);
    assert.equal(straight.stepTo, 1);
    for (let now=4520; now<=6700; now+=20) tickTaxis(now,owner,world,()=>true);
    assert.ok(straight.tile.y >= 3);
    assert.deepEqual(side.tile, junction);
    stopTaxi(sideId); stopTaxi(straightId);
});

test('three cars queue at bumper clearance instead of leaving a tile-sized gap', () => {
    const owner = 'dense-traffic';
    const road = new Set(['0,1', '1,1', '2,1', '3,1']);
    const world = {road: ({x,y}) => road.has(x+','+y), paved: () => false, stop: () => undefined};
    const ids = [0, 1, 2].map(x => taxiId(owner, String(x), 'standard', 1));
    for (const x of [0, 1, 2]) assert.equal(launchTaxi(owner, String(x), {x,y:0}, 'standard', 1, 1, world, 0),true);
    const [rear, middle, lead] = ids.map(findTaxi);
    rear.heading = middle.heading = lead.heading = 0;
    rear.path = [{x:1,y:1}, {x:2,y:1}, {x:3,y:1}];
    middle.path = [{x:2,y:1}, {x:3,y:1}];
    for(let now=4500; now<=6200; now+=20) tickTaxis(now,owner,world,()=>true);
    const poses = service.taxiPresenceSnapshot(owner,6200);
    for (const idx of [0,1]) {
        const gap = poses[idx+1].x - poses[idx].x - .485;
        assert.ok(gap >= .012 - .001 && gap < .015, 'bumper gap '+gap);
    }
    for(const id of ids) stopTaxi(id);
});

test('a taxi backs out of a blocked step and goes around on a connected side street', () => {
    const owner = 'z-detour';
    const depot = 'depot';
    const id = taxiId(owner,depot,'standard',1);
    const roads = new Set(['1,1','2,1','3,1','1,2','2,2','3,2']);
    const world = {road: ({x,y})=>roads.has(x+','+y),paved:()=>false,stop:()=>undefined};
    assert(launchTaxi(owner,depot,{x:1,y:0},'standard',1,1,world,0));
    const taxi = findTaxi(id);
    taxi.path = [{x:2,y:1},{x:3,y:1}];
    const blocker={kind:'standard',x:2,y:1,heading:0,moving:false};
    service.readRemoteTaxiPresence('a-blocker',4500,[blocker],4500,10,10);
    let backed = false;
    let detoured = false;
    for(let time=4500;time<=12500;time+=20){
        tickTaxis(time,owner,world,()=>true);
        backed ||= taxi.reversing === true;
        detoured ||= taxi.tile.y === 2;
    }
    assert.ok(backed && detoured);
    assert.deepEqual(taxi.tile,{x:3,y:1});
    stopTaxi(id);
    service.clearRemoteTaxis();
});

test('a visitor renders the same turn pose the owner sees between presence updates', () => {
    const previous = globalThis.Image;
    globalThis.Image = class {complete=true; naturalWidth=384;};
    const owner='turn-owner';
    const id=taxiId(owner,'depot','standard',1);
    const roads=new Set(['1,1','2,1','2,2']);
    const world={road: ({x,y})=>roads.has(x+','+y),paved:()=>false,stop:()=>undefined};
    try {
        assert(launchTaxi(owner,'depot',{x:1,y:0},'standard',1,1,world,0));
        const taxi=findTaxi(id);
        taxi.path=[{x:2,y:1},{x:2,y:2}];
        tickTaxis(4500,owner,world,()=>true);
        const sentAt=4930;
        const now=5080;
        const payload=service.taxiPresenceSnapshot(owner,sentAt);
        service.readRemoteTaxiPresence(owner,sentAt,payload,sentAt,10,10);
        const drawing=viewer=>{
            const drawn=[];
            const canvas={drawImage(image,...args){drawn.push(image.src,...args);}};
            drawTaxis(canvas,viewer,64,32,now,-256,256,-256,256);
            return drawn;
        };
        const local=drawing(owner);
        const remote=drawing('turn-visitor');
        assert.equal(local[0],'/Gui/TaxiGui/01_ART/standard-sedan-turns.webp');
        assert.deepEqual(remote.slice(0,5),local.slice(0,5));
        for(let i=5;i<local.length;i++) assert.ok(Math.abs(remote[i]-local[i])<.00001);
    } finally {
        if(previous===undefined) delete globalThis.Image;
        else globalThis.Image=previous;
        stopTaxi(id);
        service.clearRemoteTaxis();
    }
});

test('a follower backs up to let the car ahead escape a blocked turn', () => {
    const owner = 'z-traffic-courtesy';
    const roads = new Set(['0,1','1,1','2,1','3,1','1,2','2,2','3,2']);
    const world = {road: ({x,y})=>roads.has(x+','+y),paved:()=>false,stop:()=>undefined};
    const leadId = taxiId(owner,'a','standard',1);
    const followerId = taxiId(owner,'b','standard',1);
    assert(launchTaxi(owner,'a',{x:1,y:0},'standard',1,1,world,0));
    assert(launchTaxi(owner,'b',{x:0,y:0},'standard',1,1,world,0));
    const lead=findTaxi(leadId);
    const follower=findTaxi(followerId);
    lead.path=[{x:2,y:1},{x:3,y:1}];
    follower.path=[{x:1,y:1},{x:2,y:1}];
    service.readRemoteTaxiPresence('a-traffic-blocker',4500,[{kind:'standard',x:2,y:1,heading:0,moving:false}],4500,10,10);
    let yielded=false;
    let detoured=false;
    try {
        for(let now=4500;now<=14000;now+=20){
            tickTaxis(now,owner,world,()=>true);
            yielded ||= follower.courtesyUntil !== undefined && follower.reversing === true;
            detoured ||= lead.tile.y === 2;
        }
        assert.equal(yielded,true);
        assert.equal(detoured,true);
        assert.deepEqual(lead.tile,{x:3,y:1});
    } finally {
        stopTaxi(leadId);
        stopTaxi(followerId);
        service.clearRemoteTaxis();
    }
});

test('the minivan uses its own art for driving and turning, including for visitors', () => {
    const before = globalThis.Image;
    globalThis.Image = class { complete = true; naturalWidth = 384; };
    const owner = 'minivan-art-owner';
    const id = taxiId(owner, 'depot', 'minivan', 1);
    const roads = new Set(['1,1', '2,1', '2,2']);
    const world = {road: ({x, y}) => roads.has(x+','+y), paved: () => false, stop: () => undefined};
    try {
        assert(launchTaxi(owner, 'depot', {x:1,y:0}, 'minivan', 1, 1, world, 0));
        const taxi = findTaxi(id);
        taxi.path = [{x:2,y:1},{x:2,y:2}];
        tickTaxis(4500, owner, world, () => true);
        let art;
        const ctx = {drawImage(image) { art = image.src; }};
        drawTaxis(ctx, owner, 64, 32, 4500, -256, 256, -256, 256);
        assert.match(art, /minivan-map\.webp$/);
        service.readRemoteTaxiPresence(owner, 4500, service.taxiPresenceSnapshot(owner,4500), 4500, 10, 10);
        drawTaxis(ctx, 'minivan-visitor', 64, 32, 5170, -256, 256, -256, 256);
        assert.match(art, /minivan-turns\.webp$/);
    } finally {
        stopTaxi(id);
        service.clearRemoteTaxis();
        if (before === undefined) delete globalThis.Image;
        else globalThis.Image = before;
    }
});

test('the comfort sedan uses its own art for driving and turning, including for visitors', () => {
    const before = globalThis.Image;
    globalThis.Image = class { complete = true; naturalWidth = 384; };
    const owner = 'comfort-art-owner';
    const id = taxiId(owner, 'depot', 'comfort', 1);
    const roads = new Set(['1,1', '2,1', '2,2']);
    const world = {road: ({x, y}) => roads.has(x+','+y), paved: () => false, stop: () => undefined};
    try {
        assert(launchTaxi(owner, 'depot', {x:1,y:0}, 'comfort', 1, 1, world, 0));
        const taxi = findTaxi(id);
        taxi.path = [{x:2,y:1},{x:2,y:2}];
        tickTaxis(4500, owner, world, () => true);
        let art;
        const ctx = {drawImage(image) { art = image.src; }};
        drawTaxis(ctx, owner, 64, 32, 4500, -256, 256, -256, 256);
        assert.match(art, /comfort-sedan-map\.webp$/);
        service.readRemoteTaxiPresence(owner, 4500, service.taxiPresenceSnapshot(owner,4500), 4500, 10, 10);
        drawTaxis(ctx, 'comfort-visitor', 64, 32, 4990, -256, 256, -256, 256);
        assert.match(art, /comfort-sedan-turns\.webp$/);
    } finally {
        stopTaxi(id);
        service.clearRemoteTaxis();
        if (before === undefined) delete globalThis.Image;
        else globalThis.Image = before;
    }
});

test('two cars locked perpendicular at a corner clear the jam instead of staying stuck', () => {
    const owner = 'corner-jam-owner';
    const roads = new Set(['0,0', '1,0', '2,0', '1,1', '1,2']);
    const world = {road: ({x, y}) => roads.has(`${x},${y}`), paved: () => false, stop: () => undefined};
    const idA = taxiId(owner, 'depot-a', 'standard', 1);
    const idB = taxiId(owner, 'depot-b', 'standard', 1);
    try {
        assert(launchTaxi(owner, 'depot-a', {x:0,y:-1}, 'standard', 1, 1, world, 0));
        assert(launchTaxi(owner, 'depot-b', {x:2,y:1}, 'standard', 1, 1, world, 0));
        const carA = findTaxi(idA);
        const carB = findTaxi(idB);
        // Car A is at (1,0) turning down to (1,1); Car B is at (1,1) heading up/right toward (1,0)->(2,0)
        carA.tile = {x: 1, y: 0};
        carA.heading = 0;
        carA.pendingTurn = 0;
        carA.pendingHeading = 1;
        carA.path = [{x: 1, y: 1}, {x: 1, y: 2}];
        carA.due = 1000;

        carB.tile = {x: 1, y: 1};
        carB.heading = 3;
        carB.pendingTurn = 3;
        carB.pendingHeading = 0;
        carB.path = [{x: 1, y: 0}, {x: 2, y: 0}];
        carB.due = 1000;

        for (let now = 1000; now <= 10000; now += 200) {
            tickTaxis(now, owner, world, () => true);
        }
        assert.equal(carA.path.length, 0);
        assert.equal(carB.path.length, 0);
    } finally {
        stopTaxi(idA);
        stopTaxi(idB);
    }
});

test('taxis pause instead of disappearing when the depot zone unloads during map teleport', () => {
    const owner = 'teleport-owner';
    const depotTile = {x: 0, y: 1};
    const road = new Set(['0,0', '1,0', '2,0', '3,0']);
    let depotLoaded = true;
    const world = {
        road: t => road.has(`${t.x},${t.y}`),
        paved: () => false,
        stop: () => undefined,
        loaded: t => (t.x === depotTile.x && t.y === depotTile.y ? depotLoaded : true),
    };
    const id = taxiId(owner, 'depot', 'comfort', 1);
    try {
        assert(launchTaxi(owner, 'depot', depotTile, 'comfort', 1, 1, world, 0));
        const taxi = findTaxi(id);
        taxi.path = [{x: 1, y: 0}, {x: 2, y: 0}, {x: 3, y: 0}];
        tickTaxis(4500, owner, world, () => true);
        assert.equal(findTaxi(id)?.tile.x, 0);
        // Simulate teleporting far away: depot zone unloads and depotAlive returns false temporarily
        depotLoaded = false;
        tickTaxis(5100, owner, world, () => false);
        assert.ok(findTaxi(id), 'taxi must remain paused on line while depot zone is unloaded');
        assert.ok(findTaxi(id).pausedAt !== undefined);
        // Teleport back: depot zone loads again
        depotLoaded = true;
        tickTaxis(6100, owner, world, () => true);
        assert.ok(findTaxi(id));
        assert.equal(findTaxi(id).pausedAt, undefined);
    } finally {
        stopTaxi(id);
    }
});

test('four taxis piled into a tight intersection break the time-loop and clear the jam', () => {
    const owner = 'four-car-jam';
    const roads = new Set(['0,0', '1,0', '2,0', '3,0', '4,0']);
    const world = {road: ({x, y}) => roads.has(`${x},${y}`), paved: () => false, stop: () => undefined};
    const ids = [
        taxiId(owner, 'd1', 'standard', 1),
        taxiId(owner, 'd2', 'standard', 2),
        taxiId(owner, 'd3', 'comfort', 1),
        taxiId(owner, 'd4', 'minivan', 1),
    ];
    try {
        assert(launchTaxi(owner, 'd1', {x: 1, y: -1}, 'standard', 1, 4, world, 0));
        assert(launchTaxi(owner, 'd2', {x: 2, y: -1}, 'standard', 2, 4, world, 0));
        assert(launchTaxi(owner, 'd3', {x: 0, y: -1}, 'comfort', 1, 4, world, 0));
        assert(launchTaxi(owner, 'd4', {x: 3, y: -1}, 'minivan', 1, 4, world, 0));
        const [c1, c2, c3, c4] = ids.map(findTaxi);
        // Nose-to-nose in the middle with two followers behind them
        c1.tile = {x: 1, y: 0}; c1.heading = 0; c1.path = [{x: 2, y: 0}, {x: 3, y: 0}, {x: 4, y: 0}]; c1.due = 1000;
        c2.tile = {x: 2, y: 0}; c2.heading = 2; c2.path = [{x: 1, y: 0}, {x: 0, y: 0}]; c2.due = 1000;
        c3.tile = {x: 0, y: 0}; c3.heading = 0; c3.path = [{x: 1, y: 0}, {x: 2, y: 0}]; c3.due = 1000;
        c4.tile = {x: 3, y: 0}; c4.heading = 2; c4.path = [{x: 2, y: 0}, {x: 1, y: 0}]; c4.due = 1000;

        for (let now = 1000; now <= 20000; now += 200) {
            tickTaxis(now, owner, world, () => true);
        }
        assert.equal(c1.path.length, 0);
        assert.equal(c2.path.length, 0);
        assert.equal(c3.path.length, 0);
        assert.equal(c4.path.length, 0);
    } finally {
        ids.forEach(id => stopTaxi(id));
    }
});

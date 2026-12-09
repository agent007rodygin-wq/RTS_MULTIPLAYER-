import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const built = esbuild.buildSync({
    entryPoints: [fileURLToPath(new URL('../src/game/taxi/retroTraffic.ts', import.meta.url))],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    define: { 'import.meta.env.DEV': 'false' },
});
const { RetroTraffic } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

function makeFakeContext() {
    return {
        globalAlpha: 1,
        fillStyle: '',
        save() {},
        restore() {},
        beginPath() {},
        arc() {},
        fill() {},
        drawImage() {},
    };
}

function runFrame(traffic, world, homes, now, ctx = makeFakeContext()) {
    traffic.draw(ctx, world, () => homes, 'owner', now, 120, 60, -10000, 10000, -10000, 10000);
}

test('lead car at an open intersection pulls away instead of deadlocking behind-queued followers', () => {
    const prevImage = globalThis.Image;
    globalThis.Image = class { src = ''; naturalWidth = 128; };
    try {
        const roads = new Set([
            '1,5', '2,5', '3,5', '4,5', '5,5', '6,5', '7,5', '8,5', '9,5', '10,5',
            '6,1', '6,2', '6,3', '6,4', '6,6', '6,7', '6,8',
        ]);
        const homes = [
            { ownerId: 'owner', x: 1, y: 4, buildingId: 146 },
            { ownerId: 'owner', x: 2, y: 4, buildingId: 146 },
            { ownerId: 'owner', x: 3, y: 4, buildingId: 146 },
            { ownerId: 'owner', x: 4, y: 4, buildingId: 146 },
            { ownerId: 'owner', x: 5, y: 4, buildingId: 146 },
            { ownerId: 'owner', x: 10, y: 4, buildingId: 146 },
            { ownerId: 'owner', x: 6, y: 1, buildingId: 146 },
        ];
        const homeMap = new Map(homes.map(h => [`${h.x},${h.y}`, h]));
        const world = {
            ownedRoad: (t, owner) => owner === 'owner' && roads.has(`${t.x},${t.y}`),
            residence: (t, owner) => {
                const h = homeMap.get(`${t.x},${t.y}`);
                return h && h.ownerId === owner ? `${h.x},${h.y}` : undefined;
            },
            bridge: () => false,
            connects: () => true,
        };

        const traffic = new RetroTraffic();
        // Seed initial cars
        runFrame(traffic, world, homes, 1000);
        // Pack 5 cars queued at intersection approach facing right (heading 0),
        // and force the lead car at (5,5) to initially attempt turning backwards into (4,5)
        // where follower #2 is sitting, while (6,5) is completely empty.
        const cars = [...traffic['cars'].values()];
        assert.ok(cars.length >= 5);
        for (let i = 0; i < 5; i++) {
            const c = cars[i];
            c.tile = { x: 5 - i, y: 5 };
            c.heading = 0;
            c.hasMoved = true;
            c.step = undefined;
            c.ready = 1000;
            c.path = i === 0
                ? [{ x: 4, y: 5 }, { x: 3, y: 5 }]
                : Array.from({ length: i + 1 }, (_, k) => ({ x: 5 - i + k + 1, y: 5 }));
        }

        for (let now = 1050; now <= 9000; now += 50) {
            runFrame(traffic, world, homes, now);
        }

        // Lead car must have broken free of the blocked rear step and cleared (5,5) into the open intersection.
        const leadMoved = cars[0].tile.x !== 5 || cars[0].tile.y !== 5;
        assert.equal(leadMoved, true, `Lead car remained stuck at (${cars[0].tile.x},${cars[0].tile.y})`);
        // Followers behind must also have advanced instead of freezing forever.
        const advancedCount = cars.slice(0, 5).filter((c, i) => c.tile.x !== 5 - i || c.tile.y !== 5).length;
        assert.ok(advancedCount >= 3, `Expected at least 3 cars to advance, only ${advancedCount} moved`);
    } finally {
        globalThis.Image = prevImage;
    }
});

test('head-on retro traffic cars resolve stalemate on a single corridor instead of staying frozen', () => {
    const prevImage = globalThis.Image;
    globalThis.Image = class { src = ''; naturalWidth = 128; };
    try {
        const roads = new Set(['1,5', '2,5', '3,5', '4,5', '5,5', '6,5']);
        const homes = [
            { ownerId: 'owner', x: 1, y: 4, buildingId: 1002 },
            { ownerId: 'owner', x: 6, y: 4, buildingId: 1002 },
        ];
        const homeMap = new Map(homes.map(h => [`${h.x},${h.y}`, h]));
        const world = {
            ownedRoad: (t, owner) => owner === 'owner' && roads.has(`${t.x},${t.y}`),
            residence: (t, owner) => {
                const h = homeMap.get(`${t.x},${t.y}`);
                return h && h.ownerId === owner ? `${h.x},${h.y}` : undefined;
            },
            bridge: () => false,
            connects: () => true,
        };

        const traffic = new RetroTraffic();
        runFrame(traffic, world, homes, 1000);
        const [a, b] = [...traffic['cars'].values()];
        assert.ok(a && b);
        // Nose-to-nose stalemate at progress=0.02 (within the old <= 0.04 dead-zone)
        a.tile = { x: 3, y: 5 }; a.heading = 0; a.hasMoved = true;
        a.step = { to: { x: 4, y: 5 }, heading: 0, start: 980, end: 1910, progress: 0.02, sampledAt: 1000 };
        a.path = [{ x: 5, y: 5 }, { x: 6, y: 5 }];
        b.tile = { x: 4, y: 5 }; b.heading = 2; b.hasMoved = true;
        b.step = { to: { x: 3, y: 5 }, heading: 2, start: 980, end: 1910, progress: 0.02, sampledAt: 1000 };
        b.path = [{ x: 2, y: 5 }, { x: 1, y: 5 }];

        for (let now = 1050; now <= 11000; now += 50) {
            runFrame(traffic, world, homes, now);
        }

        assert.ok(a.tile.x !== 3 || b.tile.x !== 4, 'Head-on cars remained deadlocked at progress <= 0.04');
    } finally {
        globalThis.Image = prevImage;
    }
});

test('queue of retreating mid-step cars breaks the lock and clears instead of freezing together', () => {
    const prevImage = globalThis.Image;
    globalThis.Image = class { src = ''; naturalWidth = 128; };
    try {
        const roads = new Set(['1,5', '2,5', '3,5', '4,5', '5,5', '6,5', '7,5']);
        const homes = [
            { ownerId: 'owner', x: 1, y: 4, buildingId: 205 },
            { ownerId: 'owner', x: 2, y: 4, buildingId: 205 },
            { ownerId: 'owner', x: 3, y: 4, buildingId: 205 },
            { ownerId: 'owner', x: 7, y: 4, buildingId: 205 },
        ];
        const homeMap = new Map(homes.map(h => [`${h.x},${h.y}`, h]));
        const world = {
            ownedRoad: (t, owner) => owner === 'owner' && roads.has(`${t.x},${t.y}`),
            residence: (t, owner) => {
                const h = homeMap.get(`${t.x},${t.y}`);
                return h && h.ownerId === owner ? `${h.x},${h.y}` : undefined;
            },
            bridge: () => false,
            connects: () => true,
        };

        const traffic = new RetroTraffic();
        runFrame(traffic, world, homes, 1000);
        const cars = [...traffic['cars'].values()];
        assert.ok(cars.length >= 4);
        // Simulate 3 cars packed mid-step behind a head-on car at (5,5) that all entered retreating=true
        cars[0].tile = { x: 3, y: 5 }; cars[0].heading = 0; cars[0].hasMoved = true; cars[0].retreating = true;
        cars[0].step = { to: { x: 4, y: 5 }, heading: 0, start: 500, end: 1430, progress: 0.45, sampledAt: 1000 };
        cars[0].path = [{ x: 5, y: 5 }, { x: 6, y: 5 }];
        cars[1].tile = { x: 4, y: 5 }; cars[1].heading = 0; cars[1].hasMoved = true; cars[1].retreating = true;
        cars[1].step = { to: { x: 5, y: 5 }, heading: 0, start: 500, end: 1430, progress: 0.45, sampledAt: 1000 };
        cars[1].path = [{ x: 6, y: 5 }, { x: 7, y: 5 }];
        cars[2].tile = { x: 5, y: 5 }; cars[2].heading = 0; cars[2].hasMoved = true; cars[2].retreating = true;
        cars[2].step = { to: { x: 6, y: 5 }, heading: 0, start: 500, end: 1430, progress: 0.08, sampledAt: 1000 };
        cars[2].path = [{ x: 7, y: 5 }];
        cars[3].tile = { x: 6, y: 5 }; cars[3].heading = 2; cars[3].hasMoved = true; cars[3].retreating = true;
        cars[3].step = { to: { x: 5, y: 5 }, heading: 2, start: 500, end: 1430, progress: 0.35, sampledAt: 1000 };
        cars[3].path = [{ x: 4, y: 5 }, { x: 3, y: 5 }];

        for (let now = 1050; now <= 15000; now += 50) {
            runFrame(traffic, world, homes, now);
        }

        const stuckRetreating = cars.slice(0, 4).filter(c => c.retreating && c.blocked).length;
        assert.equal(stuckRetreating, 0, 'Retreating cars must clear instead of locking against followers');
        assert.ok(cars[2].tile.x !== 5 || cars[3].tile.x !== 6, 'Front wedged cars must break the lock');
    } finally {
        globalThis.Image = prevImage;
    }
});

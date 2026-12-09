import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { animationPreloadRadius } from '../../src/game/world/animationPreloadRadius.js';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const block = app.slice(app.indexOf('    // Preload only the assets needed'), app.indexOf('    // Deferred background load: multi-frame bush')).replace(/\}, \[[^\n]+\]\);/g, '});');

test('startup keeps base graphics but defers optional terrain atlases until map data is ready', () => {
    const graphics = Object.fromEntries((block.match(/\.\.\.[A-Z_]+/g) || []).map(name => [name.slice(3), [name.slice(3)]]));
    for (const loading of [true, false]) {
        const queued = [];
        const env = { ...graphics, useEffect: run => run(), isLoadingScreen: loading,
            enqueueImagePreload: urls => queued.push(...urls), playerLevel: 1,
            LEVEL_ICON_URLS: ['','level'], PLAYER_AVATAR_URLS: ['','avatar'],
        };
        for (const name of ['groundTileImageUrl','treeImageUrl','GREEN_GRASS_ASSET','coinImageUrl','oilImageUrl',
            'rubyImageUrl','populationImageUrl','builderIconUrl','loadingIconUrl','PROTECTION_IMAGE_URL']) env[name] = name;
        new Function(...Object.keys(env), block)(...Object.values(env));
        assert.equal(queued.includes('groundTileImageUrl'), true);
        assert.equal(queued.includes('ALL_RIVER_ASSET_URLS'), !loading);
        assert.equal(queued.includes('ALL_RAIL_ASSET_URLS'), !loading);
    }
});

test('animation preloads yield during panning and resume without blocking visible sprites', async () => {
    const start = app.indexOf('    const enqueueImagePreload = useCallback(');
    const end = app.indexOf('    // Police System State', start);
    const { default: ts } = await import('typescript');
    const { outputText } = ts.transpileModule(app.slice(start, end), {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    });
    const queued = [];
    const requested = [];
    const env = {
        useCallback: run => run,
        markAppRenderSection() {},
        normalizeAssetUrl: value => value,
        appendAssetVersion: value => value,
        safeDecodeImage: (_, onComplete) => onComplete(),
        createOptimizedCanvasFromImage: image => image,
        loadedImageElementsRef: { current: {} },
        requestedImageUrlsRef: { current: new Set() },
        preloadGenerationByGroupRef: { current: {} },
        preloadPendingByGroupRef: { current: {} },
        isDraggingRef: { current: true },
        isWasdMovingRef: { current: false },
        window: { setTimeout: run => queued.push(run) },
        Image: class {
            set src(value) {
                requested.push(value);
                this.onload();
            }
        },
    };
    const enqueue = new Function(...Object.keys(env), outputText + '\nreturn enqueueImagePreload;')(...Object.values(env));
    enqueue(['animated'], { deferWhilePanning: true });
    enqueue(['static']);
    assert.deepEqual(requested, ['static']);
    assert.equal(queued.length, 1);

    env.isDraggingRef.current = false;
    env.isWasdMovingRef.current = true;
    queued.shift()();
    await Promise.resolve();
    assert.deepEqual(requested, ['static']);
    assert.equal(queued.length, 1);

    env.isWasdMovingRef.current = false;
    queued.shift()();
    await Promise.resolve();
    assert.deepEqual(requested, ['static', 'animated']);

    enqueue(['old1', 'old2', 'old3'], { batchSize: 1, latestOnlyGroup: 'nearby-animation' });
    enqueue(['new1'], { latestOnlyGroup: 'nearby-animation' });
    await Promise.resolve();
    await Promise.resolve();
    assert.deepEqual(requested, ['static', 'animated', 'old1', 'new1']);
    assert.equal(env.requestedImageUrlsRef.current.has('old2'), false);
    assert.equal(env.requestedImageUrlsRef.current.has('old3'), false);

    env.isDraggingRef.current = true;
    enqueue(['stale1', 'stale2'], { latestOnlyGroup: 'nearby-animation', deferWhilePanning: true });
    enqueue(['fresh'], { latestOnlyGroup: 'nearby-animation', deferWhilePanning: true });
    assert.equal(queued.length, 2);
    env.isDraggingRef.current = false;
    queued.shift()();
    queued.shift()();
    await Promise.resolve();
    assert.equal(requested.includes('stale1'), false);
    assert.equal(requested.includes('stale2'), false);
    assert.equal(requested.includes('fresh'), true);
});

test('the same factory changing from idle to working queues its new animation', async () => {
    const { default: ts } = await import('typescript');
    const helperSource = readFileSync(new URL('../../src/game/world/animationPreloadSelection.ts', import.meta.url), 'utf8');
    const helperJs = ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.ES2022 } }).outputText;
    const { selectNearbyAnimationVariants } = await import(`data:text/javascript;base64,${Buffer.from(helperJs).toString('base64')}`);
    const start = app.indexOf("    const lastPreloadSignatureRef = useRef('');");
    const end = app.indexOf('    const isUserOnline', start);
    const { outputText } = ts.transpileModule(app.slice(start, end), {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    });
    const calls = [];
    const factory = { buildingId: 610, x: 1, y: 1, zoneId: '4_4', workState: 'idle' };
    const monster = { buildingId: 700, x: 2, y: 1, zoneId: '4_4', workState: 'idle' };
    const offscreenMonster = { buildingId: 701, x: 36, y: 1, zoneId: '4_4', workState: 'idle' };
    const remoteFactory = { buildingId: 611, x: 200, y: 200, zoneId: '4_4', workState: 'idle' };
    const center = { x: 1, y: 1 };
    const sharedRef = { current: '' };
    let tick;
    const env = {
        useRef: () => sharedRef,
        useEffect: run => run(),
        window: { innerWidth: 1600, innerHeight: 813, setInterval: callback => { tick = callback; return 1; }, clearInterval() {} },
        currentZones: ['4_4'],
        loadPhase: 1,
        isLoadingScreen: false,
        placedBuildings: [factory, monster, offscreenMonster, remoteFactory],
        placedBuildingsRef: { current: [factory, monster, offscreenMonster, remoteFactory] },
        graphicsSettingsRef: { current: { animationsEnabled: true, distantAnimationsEnabled: false } },
        zoomIndexRef: { current: 0 },
        ZOOM_LEVELS: [0.5, 0.75, 1],
        LOD: { allowAnimations: zoom => zoom >= 0.9 },
        getCurrentWorldCenter: () => center,
        RENDER_RADIUS: 50,
        TILE_WIDTH: 256,
        TILE_HEIGHT: 128,
        animationPreloadRadius,
        WORLD_WIDTH_TILES: 1000,
        WORLD_HEIGHT_TILES: 1000,
        isWorldWrapped: false,
        selectNearbyAnimationVariants,
        mapResources: [],
        droppedItems: [],
        enqueueImagePreload: urls => calls.push(...urls),
        getBuildingById: id => ({ imageUrl: 'static.webp', stats: { isMonster: id >= 700 } }),
        getPriorityAnimationUrlsForBuilding: b => [`${b.buildingId}-${b.workState}.webp`],
        COIN_ANIMATION_FRAMES: ['coin-0.webp', 'coin-1.webp'],
        BUILD_CLOUD_ANIMATION_FRAMES: [],
    };
    const preload = new Function(...Object.keys(env), outputText);
    preload(...Object.values(env));
    assert.ok(calls.includes('700-idle.webp'));
    assert.ok(!calls.includes('701-idle.webp'));
    assert.ok(calls.includes('coin-0.webp'));
    assert.ok(!calls.includes('coin-1.webp'));
    assert.ok(!calls.includes('610-idle.webp'));
    assert.ok(!calls.includes('611-idle.webp'));
    env.zoomIndexRef.current = 2;
    tick();
    assert.ok(calls.includes('610-idle.webp'));
    assert.ok(calls.includes('coin-1.webp'));
    factory.workState = 'working';
    factory.workEndTime = 50_000;
    tick();
    assert.ok(calls.includes('610-working.webp'));
    const count = calls.length;
    factory.workEndTime = 45_000;
    tick();
    assert.equal(calls.length, count);
    center.x = 200;
    center.y = 200;
    tick();
    assert.ok(calls.includes('611-idle.webp'));
});

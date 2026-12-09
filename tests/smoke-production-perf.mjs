import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getTrollAdjacentProductionTarget } from '../src/game/monsters/trollLogic.js';

test('Production Smoke Test - Troll adjacent target search performance & accuracy', () => {
    const mockBuildingData = [
        {
            id: 70008,
            name: 'Тролль',
            category: 'Монстры',
            stats: { isMonster: true, durability: 500 }
        },
        {
            id: 601,
            name: 'Завод детонаторов',
            category: 'Заводы',
            stats: { durability: 600, workTimeSeconds: 300 }
        },
        {
            id: 70,
            name: 'Грядка',
            category: 'Грядки',
            stats: { durability: 100, workTimeSeconds: 600 }
        }
    ];

    const now = Date.now();
    const troll = {
        id: 'troll_1',
        buildingId: 70008,
        x: 10,
        y: 10,
        ownerId: 'player_1',
        trollSettings: { boostOwnProduction: true }
    };

    // Adjacent factory at (11, 10)
    const factory = {
        id: 'factory_1',
        buildingId: 601,
        x: 11,
        y: 10,
        ownerId: 'player_1',
        workState: 'working',
        workEndTime: now + 50000
    };

    // Build a large world with 2,000 background buildings
    const buildings = [troll, factory];
    const buildingsByTile = new Map();
    buildingsByTile.set('10,10', [troll]);
    buildingsByTile.set('11,10', [factory]);

    for (let i = 0; i < 2000; i++) {
        const bg = {
            id: `bg_${i}`,
            buildingId: 70,
            x: 20 + (i % 50),
            y: 20 + Math.floor(i / 50),
            ownerId: 'player_1',
            workState: 'working',
            workEndTime: now + 50000
        };
        buildings.push(bg);
        buildingsByTile.set(`${bg.x},${bg.y}`, [bg]);
    }

    // Measure fast path with buildingsByTile
    const t0 = performance.now();
    for (let r = 0; r < 50; r++) {
        const found = getTrollAdjacentProductionTarget(troll, buildings, mockBuildingData, {
            now,
            buildingsByTile
        });
        assert.equal(found?.id, 'factory_1');
    }
    const fastDuration = performance.now() - t0;

    // Measure fallback neighborMap path
    const t1 = performance.now();
    for (let r = 0; r < 50; r++) {
        const found = getTrollAdjacentProductionTarget(troll, buildings, mockBuildingData, {
            now
        });
        assert.equal(found?.id, 'factory_1');
    }
    const fallbackDuration = performance.now() - t1;

    console.log(`[Perf Benchmark] 50 Troll lookups in 2000 buildings: fastPath=${fastDuration.toFixed(2)}ms, fallback=${fallbackDuration.toFixed(2)}ms`);
    assert.ok(fastDuration < 10, `Fast path took ${fastDuration}ms, expected < 10ms`);
});

test('Production Smoke Test - Non-adjacent and non-working target isolation', () => {
    const mockBuildingData = [
        { id: 70008, name: 'Тролль', stats: { isMonster: true } },
        { id: 601, name: 'Завод детонаторов', category: 'Заводы', stats: { durability: 500 } }
    ];

    const now = Date.now();
    const troll = {
        id: 'troll_1',
        buildingId: 70008,
        x: 10,
        y: 10,
        ownerId: 'player_1',
        trollSettings: { boostOwnProduction: true }
    };

    // Idle factory at adjacent position
    const idleFactory = {
        id: 'factory_idle',
        buildingId: 601,
        x: 11,
        y: 10,
        ownerId: 'player_1',
        workState: 'idle'
    };

    // Enemy factory at adjacent position
    const enemyFactory = {
        id: 'factory_enemy',
        buildingId: 601,
        x: 10,
        y: 11,
        ownerId: 'enemy_player',
        workState: 'working',
        workEndTime: now + 50000
    };

    const buildings = [troll, idleFactory, enemyFactory];
    const target = getTrollAdjacentProductionTarget(troll, buildings, mockBuildingData, { now });
    assert.equal(target, null, 'Troll must not boost idle or enemy production');
});

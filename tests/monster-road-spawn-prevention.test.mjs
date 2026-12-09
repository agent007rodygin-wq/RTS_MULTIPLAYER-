import test from 'node:test';
import assert from 'node:assert/strict';

import {
    KILLING_HUT_ID,
    KIND_SANTA_ID,
    GORYNYCH_ID,
    KOLOBOK_ID,
    BABA_YAGA_ID,
    BRONEKUR_ID,
    KOTOFEY_ID,
    TROLL_ID,
} from '../src/game/monsters/monsterIds.js';
import {
    isRoadOrPavementId,
    isGroundTileId,
    isRoadCapableCustomMonster,
} from '../src/game/monsters/kotofeyLogic.js';
import {
    getMonsterAdjacentAttackTarget,
    getMonsterChaseTarget,
    isMonsterAttackTargetCandidate,
    isMonsterHoldTargetCandidate,
} from '../src/game/monsters/monsterTargetSelection.js';
import { buildMonsterRuntimeSnapshot } from '../src/game/monsters/monsterRuntimeSnapshot.js';
import { chooseMonsterBackgroundMove } from '../src/game/monsters/monsterBackgroundMove.js';
import { isRoadBuilding } from '../src/game/buildings/roadAutotile.ts';
import { isPavementBuilding } from '../src/game/buildings/pavementAutotile.ts';
import { isRailBuilding } from '../src/game/buildings/railAutotile.ts';

test('road and pavement predicates recognize all dirt roads, pavements, and rails', () => {
    // Dirt roads
    assert.strictEqual(isRoadOrPavementId(50001), true, 'base road 50001 must be road');
    assert.strictEqual(isRoadOrPavementId(500012), true, 'autotile road 500012 must be road');
    assert.strictEqual(isRoadOrPavementId(5000125), true, 'autotile road 5000125 must be road');
    assert.strictEqual(isRoadBuilding(50001), true);

    // Pavements (both 50006, 500061 and 50007-5000725)
    assert.strictEqual(isRoadOrPavementId(50006), true, 'pavement 50006 must be recognized');
    assert.strictEqual(isRoadOrPavementId(500061), true, 'pavement 500061 must be recognized');
    assert.strictEqual(isRoadOrPavementId(50007), true, 'pavement 50007 must be recognized');
    assert.strictEqual(isRoadOrPavementId(5000725), true, 'pavement 5000725 must be recognized');
    assert.strictEqual(isPavementBuilding(50006), true);

    // Rails
    assert.strictEqual(isRoadOrPavementId(50008), true, 'rail 50008 must be recognized');
    assert.strictEqual(isRoadOrPavementId(5000825), true, 'rail 5000825 must be recognized');
    assert.strictEqual(isRailBuilding(50008), true);

    // Regular buildings are NOT roads
    assert.strictEqual(isRoadOrPavementId(301), false, 'Town hall is not a road');
    assert.strictEqual(isRoadOrPavementId(27), false, 'Coin storage is not a road');
    assert.strictEqual(isRoadOrPavementId(KILLING_HUT_ID), false, 'Monster is not a road');
});

test('wild monsters select roads, pavements, and rails as attack or hold targets', () => {
    const wildMonsters = [
        { id: 'm1', buildingId: KIND_SANTA_ID, ownerId: 'monster', monsterMode: 'patrol' },
        { id: 'm2', buildingId: GORYNYCH_ID, ownerId: 'monster', monsterMode: 'patrol' },
        { id: 'm3', buildingId: BABA_YAGA_ID, ownerId: 'monster', monsterMode: 'patrol' },
        { id: 'm4', buildingId: BRONEKUR_ID, ownerId: 'monster', monsterMode: 'patrol' },
        { id: 'm5', buildingId: KOLOBOK_ID, ownerId: 'monster', monsterMode: 'patrol' },
        { id: 'm6', buildingId: KILLING_HUT_ID, ownerId: 'monster', monsterMode: 'patrol' },
    ];

    const roadTargets = [
        { id: 'r1', buildingId: 50001, ownerId: 'player1', hp: 1 },
        { id: 'r2', buildingId: 500012, ownerId: 'player1', hp: 1 },
        { id: 'p1', buildingId: 50006, ownerId: 'player1', hp: 1 },
        { id: 'p2', buildingId: 50007, ownerId: 'player1', hp: 1 },
        { id: 'rail1', buildingId: 50008, ownerId: 'player1', hp: 1 },
    ];

    const playerHouse = { id: 'h1', buildingId: 1, ownerId: 'player1', hp: 100 };
    const dummyBuildingData = [
        { id: 1, stats: { durability: 100 } },
        { id: 50001, stats: { durability: 1 } },
        { id: 500012, stats: { durability: 1 } },
        { id: 50006, stats: { durability: 1 } },
        { id: 50007, stats: { durability: 1 } },
        { id: 50008, stats: { durability: 1 } },
    ];

    for (const monster of wildMonsters) {
        for (const road of roadTargets) {
            const canAttack = isMonsterAttackTargetCandidate(monster, road, dummyBuildingData);
            assert.strictEqual(canAttack, true, `Monster ${monster.buildingId} can attack road/pavement ${road.buildingId}`);

            const canHold = isMonsterHoldTargetCandidate(monster, road, dummyBuildingData);
            assert.strictEqual(canHold, true, `Monster ${monster.buildingId} can hold road/pavement ${road.buildingId}`);
        }

        // Regular player building CAN be attacked
        const canAttackHouse = isMonsterAttackTargetCandidate(monster, playerHouse, dummyBuildingData);
        assert.strictEqual(canAttackHouse, true, `Monster ${monster.buildingId} should attack normal player building`);
    }
});

test('wild monsters NEVER move onto roads or pavements in chooseMonsterBackgroundMove', () => {
    // Santa at (10, 10), adjacent tiles: (11, 10) has a road, (10, 11) is empty grass, (9, 10) is empty grass, (10, 9) is empty grass
    const santa = { id: 'santa_1', buildingId: KIND_SANTA_ID, ownerId: 'monster', x: 10, y: 10, zoneId: '0_0' };
    const buildings = [
        { id: 'road_1', buildingId: 50001, ownerId: 'monster', x: 11, y: 10, hp: 1 },
    ];
    const occupied = new Set(); // Even if occupied missed the road
    const blockedResources = new Set();
    const zoneCounts = new Map();

    // Force lastDir toward the road (dx: 1, dy: 0)
    const result = chooseMonsterBackgroundMove(
        santa,
        buildings,
        [],
        occupied,
        blockedResources,
        zoneCounts,
        false,
        undefined,
        { dx: 1, dy: 0 },
        []
    );

    // Chosen move must NOT be (11, 10)
    assert.ok(result.chosenMove !== null, 'Santa should find a valid move on empty tiles');
    assert.notStrictEqual(result.chosenMove.x, 11, 'Wild monster must not move onto road at x=11');
});

test('wild monster completely surrounded by roads will not step on any road', () => {
    // Baba Yaga at (10, 10), all 4 cardinal neighbors are roads
    const babaYaga = { id: 'baba_1', buildingId: BABA_YAGA_ID, ownerId: 'monster', x: 10, y: 10, zoneId: '0_0' };
    const buildings = [
        { id: 'r1', buildingId: 50001, x: 11, y: 10, hp: 1 },
        { id: 'r2', buildingId: 50006, x: 9, y: 10, hp: 1 },
        { id: 'r3', buildingId: 50007, x: 10, y: 11, hp: 1 },
        { id: 'r4', buildingId: 50008, x: 10, y: 9, hp: 1 },
    ];
    const occupied = new Set();
    const blockedResources = new Set();
    const zoneCounts = new Map();

    const result = chooseMonsterBackgroundMove(
        babaYaga,
        buildings,
        [],
        occupied,
        blockedResources,
        zoneCounts,
        false,
        undefined,
        { dx: 1, dy: 0 },
        []
    );

    // Should return null (cannot move onto any of the surrounding roads)
    assert.strictEqual(result.chosenMove, null, 'Wild monster surrounded by roads must stand still, not step on roads');
});

test('road-capable custom monster (Kotofey) CAN walk on roads when walkRoads is true', () => {
    const kotofey = { id: 'kotofey_1', buildingId: KOTOFEY_ID, ownerId: 'player1', x: 10, y: 10, zoneId: '0_0', monsterMode: 'patrol' };
    const buildings = [
        { id: 'r1', buildingId: 50001, x: 11, y: 10, hp: 1, ownerId: 'player1' },
    ];
    const occupied = new Set();
    const blockedResources = new Set();
    const zoneCounts = new Map();
    const kotofeyContext = {
        allUsers: {},
        clans: {},
        localUserUid: 'player1',
        localFriends: [],
    };

    const result = chooseMonsterBackgroundMove(
        kotofey,
        buildings,
        [],
        occupied,
        blockedResources,
        zoneCounts,
        false,
        undefined,
        { dx: 1, dy: 0 },
        [],
        kotofeyContext
    );

    assert.ok(result.chosenMove !== null, 'Kotofey can plan a move');
});

test('Gorynych switches from a road to lilies within three tiles and clears blocking roads', () => {
    const monster = { id: 'dragon', buildingId: GORYNYCH_ID, ownerId: 'monster', x: 10, y: 10 };
    const road = { id: 'road', buildingId: 50001, ownerId: 'player', x: 11, y: 10, hp: 88 };
    const lily = { id: 'lily', buildingId: 401, ownerId: 'player', x: 10, y: 11, hp: 72 };
    const data = [
        { id: GORYNYCH_ID, stats: { isMonster: true, hates: 'Жилые' } },
        { id: road.buildingId, category: 'Дороги и стены', stats: { durability: 88 } },
        { id: lily.buildingId, category: 'Бизнес', stats: { durability: 72 } },
    ];
    const options = { preferredTargetId: road.id };
    const attack = (...targets) => getMonsterAdjacentAttackTarget(monster, targets, data, options);
    const chase = (...targets) => getMonsterChaseTarget(monster, targets, data, options);
    assert.equal(attack(road, lily), lily);
    assert.equal(attack(road, { ...lily, hp: 0 }), road);
    const acrossRoad = { ...lily, x: 13, y: 10 };
    assert.equal(chase(road, acrossRoad), acrossRoad);
    assert.equal(attack(road, acrossRoad), road);
    assert.equal(attack(road, { ...lily, y: 13 }), null);
    assert.equal(chase(road, { ...acrossRoad, x: 14 }), road);
    const move = chooseMonsterBackgroundMove(monster, [{ ...road, hp: 0 }, acrossRoad], data,
        new Set(['13,10']), new Set(), new Map(), false, { x: 11, y: 10 });
    assert.deepEqual(move.chosenMove, { x: 11, y: 10, dx: 1, dy: 0 });

    const borderMonster = { ...monster, x: 999 };
    const borderRoad = { ...road, x: 0 };
    const borderLily = { ...acrossRoad, x: 2 };
    const buildingsByTile = new Map([['0,10', [borderRoad]], ['2,10', [borderLily]]]);
    const wrapped = { isWrappedWorld: true, buildingsByTile };
    assert.equal(getMonsterChaseTarget(borderMonster, [borderRoad, borderLily], data, wrapped), borderLily);
    assert.equal(getMonsterChaseTarget(borderMonster, [borderRoad, borderLily], data, {
        ...wrapped, pendingDestroyedIds: new Set([borderLily.id]),
    }), borderRoad);
});

test('Troll prioritizes an enemy farm within three cells and respects own roads', () => {
    const troll = { id: 'troll', buildingId: TROLL_ID, ownerId: 'self', monsterMode: 'patrol', x: 10, y: 10 };
    const road = { id: 'road', buildingId: 50001, ownerId: 'enemy', x: 11, y: 10, hp: 88 };
    const farm = { id: 'farm', buildingId: 70, ownerId: 'enemy', x: 13, y: 10, hp: 72 };
    const data = [
        { id: road.buildingId, category: 'Дороги и стены', stats: { durability: 88 } },
        { id: farm.buildingId, category: 'Грядки', stats: { durability: 72 } },
    ];
    assert.equal(getMonsterChaseTarget(troll, [road, farm], data), farm);
    assert.equal(getMonsterAdjacentAttackTarget(troll, [road, farm], data), road);
    assert.equal(getMonsterAdjacentAttackTarget(troll, [{ ...road, ownerId: troll.ownerId }], data), null);
});

test('live snapshot schedules a strike on an adjacent road when terrain blocks the preferred approach', () => {
    const monster = { id: 'dragon', buildingId: GORYNYCH_ID, ownerId: 'monster', x: 48, y: 937 };
    const road = { id: 'road', buildingId: 50001, ownerId: 'player', x: 47, y: 937, hp: 1 };
    const lily = { id: 'lily', buildingId: 404, ownerId: 'player', x: 48, y: 940, hp: 72 };
    const snapshotOptions = {
        now: 100000, buildings: [monster, road, lily],
        buildingData: [
            { id: GORYNYCH_ID, stats: { isMonster: true, hates: 'Жилые' } },
            { id: road.buildingId, stats: { durability: 88 } },
            { id: lily.buildingId, stats: { durability: 72 } },
        ],
        monsterLastAction: new Map(), monsterAttackTime: new Map(),
        isMonsterHost: () => true, isWorldWrapped: false,
        pendingDestroyedIds: new Set(), maxMovesPerBatch: 10,
    };
    assert.deepEqual(buildMonsterRuntimeSnapshot(snapshotOptions).monstersReadyToAttack, []);
    const isApproachTileBlocked = (x, y) => x === 48 && y === 939;
    const blocked = buildMonsterRuntimeSnapshot({ ...snapshotOptions, isApproachTileBlocked });
    assert.deepEqual(blocked.monstersReadyToAttack, [monster]);
    assert.equal(getMonsterAdjacentAttackTarget(monster, snapshotOptions.buildings, snapshotOptions.buildingData, {
        buildingsByTile: blocked.buildingsByTile, isApproachTileBlocked,
    }), road);
});

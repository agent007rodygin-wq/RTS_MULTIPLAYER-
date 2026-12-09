import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { getCardinalNeighborTiles, getWrappedDirectionToTarget, normalizeWorldCoord, WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES } from '../../src/world.js';
import { getMonsterAdjacentAttackTarget, HATED_TARGET_RADIUS } from '../../src/game/monsters/monsterTargetSelection.js';
const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf('const processOfflineTimers = (');
const end = source.indexOf('// Image assets', start);
const js = ts.transpileModule(source.slice(start, end), {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function load(overrides = {}) {
    const definitions = overrides.buildingData || [{id:1,stats:{isMonster:false}}];
    const definitionsById = new Map(definitions.map(info => [Number(info.id), info]));
    const context = vm.createContext({
        Date, Map, Set, console,
        getBuildingById: id => definitionsById.get(Number(id)),
        _offlineTimersSynced: new Set(), buildingData: [{id:1,stats:{isMonster:false}}],
        FINAL_GARDEN_STAGES: new Set(),
        resolveLocalConstructionCompletion: () => ({completed:false}),
        getEffectiveDestructionExpiresAt: () => undefined,
        recordBuildingTimerTrace() {}, deleteField: () => undefined,
        getCardinalNeighborTiles, getWrappedDirectionToTarget, normalizeWorldCoord, WORLD_WIDTH_TILES, WORLD_HEIGHT_TILES,
        HATED_TARGET_RADIUS, MONSTER_ATTACK_INTERVAL_MS: 1000, isForestCell: () => false,
        isHealerMonster: () => false, isTrollMonster: () => false,
        ...overrides,
    });
    const processSnapshot = vm.runInContext(js + '\nprocessOfflineTimers;', context);
    return (buildings, options) => processSnapshot(new Map(buildings.map(building => [String(building.id), building])), options);
}
test('idle snapshot reconciliation scales linearly with thousands of buildings', () => {
    let reads = 0;
    const buildings = Array.from({length: 6473}, (_, i) => ({
        get id() { reads++; return String(i); }, buildingId:1, x:i%1000,y:Math.floor(i/1000),hp:100,
    }));
    const result = load()(buildings);
    assert.equal(result.updated.length, 0);
    assert.equal(result.updates.length, 0);
    assert.ok(reads < buildings.length * 12, `expected linear ID reads, got ${reads}`);
});
test('overdue work still completes and unchanged records stay untouched', () => {
    const buildings = [{id:'work',buildingId:1,hp:100,workState:'working',workEndTime:1}, {id:'idle',buildingId:1,hp:100}];
    const result = load()(buildings);
    assert.equal(result.updated.length, 1);
    assert.equal(result.updated[0].id, 'work');
    assert.equal(result.updated[0].workState, 'finished');
    assert.equal(result.updates.length, 1);
    assert.equal(buildings[0].workState, 'working');
});

test('preselected timer candidates avoid rereading idle world records and clear stale sync marks', () => {
    const synced = new Set(['idle']);
    const work = {id:'work',buildingId:1,hp:100,workState:'working',workEndTime:1};
    const idle = {id:'idle',buildingId:1,hp:100,
        get isConstructing() { throw new Error('idle world record was rescanned'); }};
    const result = load({_offlineTimersSynced:synced})([work,idle], {
        timerCandidates: new Map([['work',work]]),
        monsterCandidates: [],
    });
    assert.equal(result.updated.length,1);
    assert.equal(result.updated[0].workState,'finished');
    assert.equal(synced.has('idle'),false);
});

test('offline combat looks only at adjacent records, preserving input order and world wrapping', () => {
    for (const wrapped of [false, true]) {
        const info = [{id:1,stats:{isMonster:false}}, {id:2,stats:{isMonster:true,damage:'4'}}];
        const monster = {id:'m',buildingId:2,x:0,y:0,ownerId:'monster',hp:100};
        const buildings = [
            {id:'edge',buildingId:1,x:999,y:0,ownerId:'player',hp:100},
            ...Array.from({length:6000},(_,i)=>({id:`far${i}`,buildingId:1,x:20+i%900,y:20,ownerId:'player',hp:100})),
            {id:'south',buildingId:1,x:0,y:1,ownerId:'player',hp:100},
            {id:'east',buildingId:1,x:1,y:0,ownerId:'player',hp:100}, monster,
        ];
        const expected = getMonsterAdjacentAttackTarget(monster, buildings, info, {isWrappedWorld:wrapped});
        let scanned = 0, selected;
        const run = load({buildingData:info, getMonsterAdjacentAttackTarget(m, candidates, data, options) {
            scanned += candidates.length;
            selected = getMonsterAdjacentAttackTarget(m,candidates,data,options)?.id;
            return null; // isolate candidate selection from damage/writes in this test
        }});
        run(buildings, {isWrappedWorld:wrapped});
        assert.equal(selected, expected?.id);
        // The tile index includes the attacker and up to three nearby fixture records.
        assert.ok(scanned <= 4, `scanned ${scanned} records for one adjacent search`);
    }
});

test('indexed catch-up applies successive hits to the latest target state', () => {
    const info = [{id:1,stats:{isMonster:false,durability:100}}, {id:2,stats:{isMonster:true,damage:'4'}}];
    const overrides = {buildingData:info, getMonsterAdjacentAttackTarget,
        MONSTER_ATTACK_INTERVAL_MS:1000, MONSTER_FATAL_HIT_DELAY_MS:5000,
        console:{log(){},error(){}}};
    const input = [{id:'target',buildingId:1,x:1,y:0,hp:100,ownerId:'player'},
        {id:'m1',buildingId:2,x:0,y:0,hp:100,ownerId:'monster',lastAttackTime:0},
        {id:'m2',buildingId:2,x:2,y:0,hp:100,ownerId:'monster',lastAttackTime:0}];
    const frozenDate = class extends Date {static now(){return 100000;}};
    overrides.Date=frozenDate;
    const actual = load(overrides)(input);
    assert.deepEqual(Array.from(actual.updates.filter(b=>b.id==='target'), b=>b.data.hp), [88,76]);
    assert.equal(actual.updated.find(b=>b.id==='target').hp,76);
});

test('snapshot catch-up avoids eager record copies and full definition scans for idle world',()=>{
 let reads=0,definitionReads=0;
 const definitions=Array.from({length:1200},(_,i)=>({get id(){definitionReads++;return i+1;},stats:{isMonster:false}}));
 const run=load({buildingData:definitions});definitionReads=0;
 const rows=Array.from({length:6473},(_,i)=>Object.freeze({id:String(i),buildingId:1200,x:i%1000,y:Math.floor(i/1000),hp:100,get coldPayload(){reads++;return 'unchanged';}}));
 const result=run(rows);assert.equal(result.updated.length,0);assert.equal(reads,0,'idle buildings must not be spread/copied');assert.equal(definitionReads,0,'use canonical indexed definitions, not per-record Array.find');
});
test('copy-on-write catch-up leaves frozen timer inputs intact while projecting completion',()=>{
 const working=Object.freeze({id:'working',buildingId:1,x:0,y:0,hp:100,workState:'working',workEndTime:1});
 const constructing=Object.freeze({id:'constructing',buildingId:1,x:1,y:0,hp:100,isConstructing:true,constructionEndTime:1});
 const run=load({resolveLocalConstructionCompletion:({building})=>building.isConstructing?{completed:true,completedBuilding:{...building,isConstructing:false,workState:'idle'}}:{completed:false}});
 const result=run([working,constructing]);assert.equal(working.workState,'working');assert.equal(constructing.isConstructing,true);assert.equal(result.updated.find(b=>b.id==='working').workState,'finished');assert.equal(result.updated.find(b=>b.id==='constructing').isConstructing,false);assert.equal(result.updates.length,2);
});

test('a world snapshot never replays Troll damage against either crop', () => {
    const definitions = [
        {id: 313, category: 'Грядки', stats: {durability: 5032}},
        {id: 274, category: 'Грядки', stats: {durability: 2848}},
        {id: 70008, stats: {isMonster: true, damage: '4'}},
    ];
    const frozenDate = class extends Date { static now() { return 100000; } };
    const run = load({
        Date: frozenDate, buildingData: definitions, getMonsterAdjacentAttackTarget,
        isTrollMonster: id => Number(id) === 70008, getTrollCombatDamage: () => 8,
        MONSTER_ATTACK_INTERVAL_MS: 35000, MONSTER_FATAL_HIT_DELAY_MS: 5000,
        console: {log() {}, error() {}},
    });
    const troll = {id: 'troll', buildingId: 70008, x: 0, y: 0, ownerId: 'attacker', hp: 100, monsterMode: 'patrol', lastAttackTime: 1000};
    for (const buildingId of [313, 274]) {
        const crop = {id: 'crop', buildingId, x: 1, y: 0, ownerId: 'defender', hp: 8};
        const result = run([troll, crop]);
        assert.equal(result.updates.length, 0);
        assert.equal(result.updated.length, 0);
    }
});

test('offline attacks on cooldown skip target search and tile indexing', () => {
    const DateAtSnapshot = class extends Date { static now() { return 100000; } };
    const definitions = [{ id: 1, stats: {} }, { id: 2, stats: { isMonster: true } }];
    let tileReads = 0;
    let targetSearches = 0;
    const buildings = [
        { id: 'attacker', gameId: 'retained-game-id', buildingId: 2, x: 1, y: 0, hp: 10 },
        { id: 'target', buildingId: 1, get x() { tileReads++; return 2; }, y: 0, hp: 10 },
    ];
    const run = load({
        Date: DateAtSnapshot,
        buildingData: definitions,
        getMonsterAdjacentAttackTarget() { targetSearches++; return null; },
    });
    const result = run(buildings, { monsterAttackTimes: new Map([['retained-game-id', 99500]]) });
    assert.equal(result.updated.length, 0);
    assert.equal(result.updates.length, 0);
    assert.equal(targetSearches, 0);
    assert.equal(tileReads, 0);
});

test('isolated offline attackers skip target selection while seam neighbors still count', () => {
    for (const wrapped of [false, true]) {
        let targetSearches = 0;
        const run = load({
            buildingData: [{ id: 1, stats: {} }, { id: 2, stats: { isMonster: true } }],
            getMonsterAdjacentAttackTarget() { targetSearches++; return null; },
        });
        const result = run([
            { id: 'isolated', buildingId: 2, x: 20, y: 20, hp: 100 },
            { id: 'two-tiles-away', buildingId: 1, x: 22, y: 20, hp: 100 },
            { id: 'at-seam', buildingId: 2, x: 0, y: 0, hp: 100 },
            { id: 'opposite-edge', buildingId: 1, x: WORLD_WIDTH_TILES - 1, y: 0, hp: 100 },
        ], { isWrappedWorld: wrapped });
        assert.equal(targetSearches, wrapped ? 1 : 0);
        assert.equal(result.updates.length, 0);
    }
});

test('foreign monsters skip offline target indexing before their target-level check', () => {
    let tileReads = 0;
    let searches = 0;
    const run = load({
        buildingData: [{ id: 1, stats: {} }, { id: 2, stats: { isMonster: true } }],
        getMonsterAdjacentAttackTarget() { searches++; return null; },
    });
    const foreign = { id: 'foreign', buildingId: 2, ownerId: 'other', x: 1, y: 0, hp: 10 };
    const target = { id: 'target', buildingId: 1, get x() { tileReads++; return 2; }, y: 0, hp: 10 };
    const options = {
        canSimulateOfflineAttack: monster => monster.ownerId === 'self' || monster.hostId === 'self',
        canApplyMonsterAttack: () => false,
    };
    run([foreign, target], options);
    assert.equal(searches, 0);
    assert.equal(tileReads, 0);
    run([{ ...foreign, hostId: 'self' }, target], options);
    assert.equal(searches, 1);
    assert.ok(tileReads > 0);
});

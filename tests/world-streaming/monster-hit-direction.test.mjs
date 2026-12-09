import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { getWrappedDirectionToTarget, normalizeWorldCoord } from '../../src/world.js';

test('a catch-up hit on an 88 HP road deals 50 damage and records that road’s direction', () => {
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    const start = app.indexOf('    const combatUpdates =', app.indexOf('// OFFLINE COMBAT CATCH-UP:'));
    const end = app.indexOf('    // Merge combat updates', start);
    const dragon = { id:'dragon', buildingId:70003, x:10, y:10, hp:40, lastAttackTime:1, attackDir:{dx:0,dy:1} };
    const road = { id:'road', buildingId:50001, x:11, y:10, hp:88 };
    const updates = [];
    const context = {
        now:60_001, buildingsById:new Map([[dragon.id, dragon], [road.id, road]]), options:{}, updates, updated:[],
        getBuildingById:id => id === dragon.buildingId
            ? {stats:{isMonster:true, damage:'50', hates:'Жилые'}}
            : {stats:{durability:88}, category:'Дороги и стены'},
        HATED_TARGET_RADIUS:3, MONSTER_ATTACK_INTERVAL_MS:35_000, WORLD_WIDTH_TILES:1000, WORLD_HEIGHT_TILES:1000,
        normalizeWorldCoord, getWrappedDirectionToTarget, isHealerMonster:()=>false, isTrollMonster:()=>false,
        getMonsterAdjacentAttackTarget:()=>road, buildingData:[], console:{log(){},error(){}},
    };
    vm.runInNewContext(ts.transpileModule(`(() => {${app.slice(start,end)}})();`, {
        compilerOptions:{target:ts.ScriptTarget.ES2022},
    }).outputText, context);
    assert.equal(updates[0].data.hp, 38);
    assert.equal(updates[0].data.isDestroying, false);
    assert.equal(updates[1].data.attackDir.dx, 1);
    assert.equal(updates[1].data.attackDir.dy, 0);
    updates.length = 0;
    context.options = {canApplyMonsterAttack:()=>false};
    vm.runInNewContext(ts.transpileModule(`(() => {${app.slice(start,end)}})();`, {
        compilerOptions:{target:ts.ScriptTarget.ES2022},
    }).outputText, context);
    assert.equal(updates.length, 0);
});

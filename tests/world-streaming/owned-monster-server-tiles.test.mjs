import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {isRoadOrPavementId} from '../../src/game/monsters/kotofeyLogic.js';
const context={module:{exports:{}}};vm.runInNewContext(fs.readFileSync('pb_hooks/owned_monster_tile_utils.js','utf8'),context);const rules=context.module.exports;
test('server permits only requested owned road and transient friendly overlap, never static/foreign occupants',()=>{
 for(const id of [70007,70008,70009,70010]){assert.equal(rules.canShareOccupiedTile(id,'self',50001,'self',false),true);assert.equal(rules.canShareOccupiedTile(id,'self',50001,'other',true),false);assert.equal(rules.canShareOccupiedTile(id,'self',70008,'self',true),true);assert.equal(rules.canShareOccupiedTile(id,'self',70008,'self',false),false);assert.equal(rules.canShareOccupiedTile(id,'self',1,'self',true),false);}
 for(const id of rules.ROAD_IDS)assert.equal(isRoadOrPavementId(id),true);
 assert.equal(rules.canShareOccupiedTile(1,'self',50001,'self',false),false);assert.equal(rules.canShareOccupiedTile(70007,'monster',50001,'monster',true),false);
});

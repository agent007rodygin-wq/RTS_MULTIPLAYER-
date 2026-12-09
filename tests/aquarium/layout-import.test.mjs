import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../src/game/aquarium/layoutImport.js', import.meta.url), 'utf8');
const context = { window: {} };
vm.runInNewContext(source, context);
const parse = context.window.AquariumLayoutImport.parse;
const types = {
    plants: ['vallisneria_01'],
    crystals: ['amethyst_druza'],
    corals: ['coral_pink'],
};

test('accepts the original editor export and converts its rock array', () => {
    const value = parse(JSON.stringify({
        rocksLayout: [{anchorX:.1,baseFrac:.9,scale:1.2}, {anchorX:.9,baseFrac:.8,flip:true}],
        plantsDecor: [{uid:'plant-1',type:'vallisneria_01',anchorX:.34,baseFrac:.08,scale:1.4}],
        crystalsDecor: [{uid:'crystal-1',type:'amethyst_druza',kind:'rock',rock:'left',anchorU:.5,anchorV:.4}],
        coralsDecor: [{uid:'coral-1',type:'coral_pink',anchorX:.25,baseFrac:.1}],
        uiLayout: {pill_coins:{xPct:.2,yPct:.03,scale:1.1}},
    }), types);
    assert.deepEqual(JSON.parse(JSON.stringify(value.rocksLayout)), {
        left:{anchorX:.1,baseFrac:.9,scale:1.2},
        right:{anchorX:.9,baseFrac:.8,flip:true},
    });
    assert.equal(value.plantsDecor[0].anchorX,.34);
    assert.equal(value.uiLayout.pill_coins.xPct,.2);
});

test('rejects unsupported objects and does not import economy fields', () => {
    assert.throws(() => parse(JSON.stringify({plantsDecor:[{uid:'x',type:'missing'}]}),types));
    assert.throws(() => parse(JSON.stringify({plantsDecor:[{uid:'x',type:'vallisneria_01',scale:1000}]}),types));
    const value = parse(JSON.stringify({coins:999999, pets:[{id:'forged'}], plantsDecor:[]}),types);
    assert.equal('coins' in value,false);
    assert.equal('pets' in value,false);
});

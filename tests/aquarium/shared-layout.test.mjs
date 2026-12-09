import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const file = path => readFileSync(new URL('../../src/game/aquarium/' + path, import.meta.url), 'utf8');

function start(storage) {
    const listeners = {};
    const window = {};
    const localStorage = {
        getItem: key => storage.has(key) ? storage.get(key) : null,
        setItem: (key, value) => storage.set(key, value),
    };
    const parent = {};
    const context = {window,localStorage,parent,location:{origin:'https://game.example'},
        addEventListener:(type,listener)=>{listeners[type]=listener;},
        PLANT_ASSETS:{vallisneria_01:1,vallisneria_02:1,plant_small_leaf:1},
        CRYSTAL_ASSETS:{amethyst_druza:1,aquamarine_ridge:1,fluorite_gold:1},
        CORAL_ASSETS:{coral_pink:1,coral_tube:1}};
    vm.runInNewContext(file('layoutImport.js'),context);
    vm.runInNewContext(file('defaultLayout.js'),context);
    vm.runInNewContext(file('gameBridge.js'),context);
    listeners.message({source:parent,origin:'https://game.example',data:{channel:'aquarium',init:{},layoutId:'building-1'}});
    return window.aquariumBridge;
}

test('shared original export reaches an existing player and preserves the former layout', () => {
    const key='aquarium-layout:building-1';
    const old={plantsDecor:[{uid:'old'}],prefs:{sound:false}};
    const storage=new Map([[key,JSON.stringify(old)]]);
    const bridge=start(storage);
    const state={};
    bridge.loadLayout(state);
    assert.equal(state.plantsDecor.length,7);
    assert.equal(state.crystalsDecor.length,4);
    assert.equal(state.coralsDecor.length,3);
    assert.equal(state.rocksLayout.right.z,4);
    assert.equal(state.prefs.sound,false);
    assert.deepEqual(JSON.parse(storage.get(key+':before-shared-layout-1')),old);
    bridge.saveLayout(state);
    const saved=JSON.parse(storage.get(key));
    assert.equal(saved.sharedLayoutVersion,1);
    assert.equal('coins' in saved,false);
    assert.equal('pets' in saved,false);
    const next={};
    start(storage).loadLayout(next);
    assert.equal(next.plantsDecor.length,7);
});

test('player edits after the shared rollout remain local on later visits', () => {
    const storage=new Map();
    const bridge=start(storage);
    const state={};
    bridge.loadLayout(state);
    state.plantsDecor[0].anchorX=.42;
    bridge.saveLayout(state);
    const next={};
    start(storage).loadLayout(next);
    assert.equal(next.plantsDecor[0].anchorX,.42);
});

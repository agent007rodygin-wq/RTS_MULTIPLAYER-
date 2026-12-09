import assert from 'node:assert/strict';
import test from 'node:test';
import rules from '../../pb_hooks/aquarium_rules.cjs';

const hour=3600000;
const start=100*hour;
const pet={id:'fish',lifeStage:'juvenile',visualKey:'baby_fish',arrivedAt:start,sat:90,mood:90,growth:0,coinAcc:0};
const aquarium=(fish=pet)=>({coins:200,crystals:0,level:1,xp:0,
    lastSettledAt:start,lastFreeFoodAt:0,foodStock:{worms:0},pets:[{...fish}]});

test('juvenile grows without income and a common adult earns five coins per hour',()=>{
    const state=aquarium();
    rules.settle(state,start+hour);
    assert.equal(state.pets[0].growth,50);
    assert.equal(state.coins,200);
    rules.settle(state,start+2*hour);
    assert.equal(state.pets[0].lifeStage,'adult');
    assert.equal(state.coins,200);
    assert.equal(state.xp,50);
    rules.settle(state,start+3*hour);
    assert.equal(state.coins,205);
    rules.settle(state,start+3*hour);
    assert.equal(state.coins,205);
    assert.equal(state.xp,50);
});

test('offline income advances once through the eight-hour cap',()=>{
    const state=aquarium({...pet,lifeStage:'adult',growth:100});
    rules.settle(state,start+48*hour);
    assert.equal(state.coins,240);
    assert.equal(state.lastSettledAt,start+48*hour);
    rules.settle(state,start+48*hour);
    assert.equal(state.coins,240);
    assert.equal(state.pets[0].sat,0);
});

test('daily ration, feeding and release use server inventory and juvenile rules',()=>{
    const state=aquarium();
    assert.equal(rules.act(state,{action:'free-food'},start),undefined);
    assert.equal(rules.act(state,{action:'free-food'},start+hour),'AQUARIUM_FOOD_COOLDOWN');
    assert.equal(state.foodStock.worms,4);
    rules.act(state,{action:'feed',foodId:'worms',petId:'fish'},start);
    assert.equal(state.foodStock.worms,3);
    assert.equal(state.pets[0].sat,100);
    rules.act(state,{action:'release',petId:'fish'},start);
    assert.equal(state.crystals,0);
    assert.deepEqual(state.pets,[]);
});

test('original decor shop and pet name commands update only the aquarium state',()=>{
    const state=aquarium();
    assert.equal(rules.act(state,{action:'buy-decor',foodId:'drift'},start),undefined);
    assert.deepEqual(state.decor,['drift']);
    assert.equal(state.coins,0);
    assert.equal(state.xp,15);
    assert.equal(rules.act(state,{action:'buy-decor',foodId:'drift'},start),'AQUARIUM_DECOR_OWNED');
    assert.equal(rules.act(state,{action:'rename',petId:'fish',foodId:'  Золотинка  '},start),undefined);
    assert.equal(state.pets[0].name,'Золотинка');
    assert.equal(rules.act(state,{action:'rename',petId:'fish',foodId:'<b>'},start),'AQUARIUM_NAME');
});

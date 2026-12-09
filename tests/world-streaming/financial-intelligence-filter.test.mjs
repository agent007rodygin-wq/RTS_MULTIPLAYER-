import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/economy/productionCollectLogic.ts', import.meta.url), 'utf8');
const start = source.indexOf('export function isFinancialIntelligenceProduction(');
const end = source.indexOf('/**\n * Checks if building is currently idle', start);
const helpers = ts.transpileModule(`${source.slice(start, end)}\nmodule.exports = {isFinancialIntelligenceProduction,getFinancialProductionPriority};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const helperModule = { exports: {} };
vm.runInNewContext(helpers, {
    isProductiveBuilding: info => Boolean(info && info.category !== 'Защита' && info.stats &&
        (info.stats.workTimeSeconds || info.stats.workYieldGold || info.stats.givesCoins || info.stats.produces?.length || info.stats.consumes?.length)),
    exports: helperModule.exports, module: helperModule,
});
const { isFinancialIntelligenceProduction, getFinancialProductionPriority } = helperModule.exports;

const definition = (id, name, stats, category = 'Бизнес') => ({ id, name, category, stats });

test('financial intelligence includes worker-operated garden stages without a coin payout', () => {
    assert.equal(isFinancialIntelligenceProduction(definition(70, 'Грибная грядка', {
        takesPopulation: 2, workTimeSeconds: 80, workYieldGold: 5, givesCoins: 181,
    }, 'Грядки')), true);
    for (const id of [314, 315, 316, 317, 318, 320, 321, 322, 323]) {
        assert.equal(isFinancialIntelligenceProduction(definition(id, 'Подсолнух', {
            takesPopulation: 11, workTimeSeconds: 4000,
        }, 'Грядки')), true, `stage ${id} must appear in the dispatcher`);
    }
    assert.equal(isFinancialIntelligenceProduction(definition(931, 'Тыквенная грядка', {
        takesPopulation: 12, workTimeSeconds: 4000,
    }, 'Грядки')), true);
    assert.equal(isFinancialIntelligenceProduction(definition(999, 'Декорация грядки', {
        takesPopulation: 0, workTimeSeconds: 4000,
    }, 'Грядки')), false);
    assert.equal(isFinancialIntelligenceProduction(definition(999, 'Ожидание урожая', {
        takesPopulation: 11, workTimeSeconds: 0,
    }, 'Грядки')), false);
    assert.equal(isFinancialIntelligenceProduction(definition(999, 'Без монет', {
        takesPopulation: 11, workTimeSeconds: 4000,
    })), false);
    assert.equal(isFinancialIntelligenceProduction(definition(31532, 'Рынок', {
        givesCoins: 839,
    })), false);
    assert.equal(isFinancialIntelligenceProduction(definition(6000, 'Воровское логово', {
        givesCoins: 839,
    })), false);
    assert.equal(isFinancialIntelligenceProduction(definition(60020, 'Светлый газончик', {
        givesCoins: 2268,
    }, 'Декор')), false);
});

test('production lacking materials sorts after ready, working and actionable buildings', () => {
    assert.ok(getFinancialProductionPriority({ready:true,idle:false,hasWorkers:false,hasMaterials:false}) <
        getFinancialProductionPriority({ready:false,idle:true,hasWorkers:true,hasMaterials:true}));
    assert.equal(getFinancialProductionPriority({ready:false,idle:false,hasWorkers:true,hasMaterials:true}), 2);
    assert.equal(getFinancialProductionPriority({ready:false,idle:true,hasWorkers:false,hasMaterials:true}), 3);
    assert.equal(getFinancialProductionPriority({ready:false,idle:true,hasWorkers:true,hasMaterials:false}), 4);
});

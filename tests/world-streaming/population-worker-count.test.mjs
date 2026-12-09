import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/economy/productionCollectLogic.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
});
const { getWorkingPopulationUse } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('population follows committed production state, not local timer expiry', () => {
    assert.equal(getWorkingPopulationUse({ workState: 'working' }, 20), 20);
    assert.equal(getWorkingPopulationUse({ workState: 'finished' }, 20), 0);
    assert.equal(getWorkingPopulationUse({ workState: 'idle' }, 20), 0);
});

test('garden reset uses its single reset worker until the state changes', () => {
    assert.equal(getWorkingPopulationUse({ workState: 'working', gardenHarvestPhase: 'resetting' }, 20), 1);
});

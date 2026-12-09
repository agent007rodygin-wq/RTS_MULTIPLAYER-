import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/game/buildings/accelerationCost.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { remainingAccelerationCost } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('upgrade speed-up price falls with the remaining construction time', () => {
    const startedAt = 1_000_000;
    const durationSeconds = 1000;
    const endsAt = startedAt + durationSeconds * 1000;
    assert.equal(remainingAccelerationCost(50, durationSeconds, endsAt, startedAt), 50);
    assert.equal(remainingAccelerationCost(50, durationSeconds, endsAt, startedAt + 500_000), 25);
    assert.equal(remainingAccelerationCost(50, durationSeconds, endsAt, endsAt - 1000), 1);
    assert.equal(remainingAccelerationCost(50, durationSeconds, endsAt, endsAt), 0);
});

test('price never exceeds the configured maximum or becomes free before completion', () => {
    const endsAt = 2_000_000;
    assert.equal(remainingAccelerationCost(50, 1000, endsAt, 0), 50);
    assert.equal(remainingAccelerationCost(1, 1000, endsAt, endsAt - 1), 1);
    assert.equal(remainingAccelerationCost(0, 1000, endsAt, endsAt - 1), 0);
    assert.equal(remainingAccelerationCost(50, 0, endsAt, endsAt - 1), 50);
    assert.equal(remainingAccelerationCost(50, 1000, 0, endsAt - 1), 50);
});

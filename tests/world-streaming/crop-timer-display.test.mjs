import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('const isCropTimer =');
const end = app.indexOf('if (!showAllWorkTimers) timerTextDrawnCount++;', start);
const run = new Function('mapTimersMode', 'buildingInfo', 'isGardenBed', 'getGardenBedBaseStage', 'timerTextDrawnCount', `
    const entity = { buildingId: 70 };
    const isHoveredOrSelectedWork = false, showProductionTimerText = false, showProductionSpinner = true;
    ${app.slice(start, end)}
       return true;
    }
    return false;
`);

test('reduced zoom still shows the timer past the old cap for confirmed mushroom beds', () => {
    const enhanced = () => false;
    assert.equal(run('capped', { category: 'Заводы' }, enhanced, () => 70, 49), true);
    assert.equal(run('full', { category: 'Заводы' }, enhanced, () => null, 49), true);
    assert.equal(run('minimal', { category: 'Грядки' }, enhanced, () => 70, 49), false);
});

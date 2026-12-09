import assert from 'node:assert/strict';
import test from 'node:test';
import { getGardenWorkerAction } from '../../src/game/farming/gardenWorkerAction.js';

const eligible = { buildingId: 313, hp: 5032, workState: 'idle' };
const access = { isMine: false, hasThievesDen: true, helpSkill: true, masterSkill: true, supportedGarden: true, finalStage: false };

test('foreign idle sunflower garden offers help', () => {
    assert.equal(getGardenWorkerAction(eligible, access), 'help');
});

test('working, finished, or resetting gardens do not offer the idle-only action', () => {
    for (const building of [
        { ...eligible, workState: 'working' },
        { ...eligible, workState: 'finished' },
        { ...eligible, gardenHarvestPhase: 'resetting' },
    ]) assert.equal(getGardenWorkerAction(building, access), null);
});

test('final stage offers prepare only with the matching skill', () => {
    assert.equal(getGardenWorkerAction({ ...eligible, buildingId: 318 }, { ...access, finalStage: true }), 'prepare');
    assert.equal(getGardenWorkerAction({ ...eligible, buildingId: 318 }, { ...access, finalStage: true, masterSkill: false }), null);
});

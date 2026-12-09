import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureTileLayout, canReuseTileLayout } from '../../src/game/buildings/unchangedTileLayout.js';

test('unchanged layered river, road and bridge need no second tile collision pass', () => {
    const previous = [
        { id: 'river', buildingId: 1201, x: 10, y: 20 },
        { id: 'road', buildingId: 99, x: 10, y: 20 },
        { id: 'bridge', buildingId: 98, x: 10, y: 20 },
    ];
    const known = captureTileLayout(previous);
    const changedState = previous.map(row => ({ ...row, workState: 'finished' }));
    assert.equal(canReuseTileLayout(known, changedState), true);
    assert.equal(canReuseTileLayout(known, [...changedState, { id: 'new', buildingId: 9, x: 1, y: 1 }]), false);
    assert.equal(canReuseTileLayout(known, changedState.map(row => row.id === 'bridge' ? { ...row, x: 11 } : row)), false);
    assert.equal(canReuseTileLayout(known, changedState.map(row => row.id === 'road' ? { ...row, buildingId: 100 } : row)), false);
});

test('captured coordinates detect in-place mutations before reuse', () => {
    const rows = [{ id: 'one', buildingId: 1, x: 0, y: 0 }];
    const known = captureTileLayout(rows);
    rows[0].x = 1;
    assert.equal(canReuseTileLayout(known, rows), false);
});

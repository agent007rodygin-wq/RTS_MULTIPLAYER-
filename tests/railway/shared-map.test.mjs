import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {projectVisibleTrip} = require('../../pb_hooks/railway_map_utils.cjs');
const trip = {
    id:'player-trip',phase:'travelling',stopIndex:1,nextAt:16000,
    route:{legStartedAt:1000,stops:[4,24,28],path:Array.from({length:29},(_,x)=>({x,y:0,ownerId:'private'})),
        targets:[{id:'private-building'}],stationId:'private-station'},
    manifest:[{10008:300},null,{10022:3}],
};
const bounds = {minU:9,maxU:17,minV:9,maxV:17};

test('publishes a foreign train in view with its wagon styles and only the required track', () => {
    const shown = projectVisibleTrip(trip,bounds,6000);
    assert.equal(shown.id,'player-trip');
    assert.deepEqual(shown.loads,['oil',null,'ore']);
    assert.ok(shown.path.length < trip.route.path.length);
    assert.ok(shown.path.every(cell => Object.keys(cell).join() === 'x,y'));
    assert.equal(shown.end - shown.start,20);
    assert.doesNotMatch(JSON.stringify(shown),/private|300|10008/);
});

test('omits trains outside the viewport and completed runs', () => {
    assert.equal(projectVisibleTrip(trip,{minU:200,maxU:210,minV:200,maxV:210},6000),null);
    assert.equal(projectVisibleTrip({...trip,phase:'delivered'},bounds,6000),null);
});

test('includes a train waiting at its processing stop', () => {
    const shown = projectVisibleTrip({...trip,phase:'processing'}, {minU:23,maxU:25,minV:23,maxV:25}, 20000);
    assert.equal(shown.phase,'processing');
    assert.ok(shown.path.some(cell => cell.x===24));
});

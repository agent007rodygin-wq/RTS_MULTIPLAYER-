import test from 'node:test';import assert from 'node:assert/strict';
import { readFileSync } from "node:fs";
import {getStartupViewportZones} from '../../src/game/realtime/startupViewportZones.js';
import {areStartupSnapshotsReady} from '../../src/game/realtime/startupReadiness.js';
function view(x,y,patch={}){const width=1280,height=800,zoom=1;return {cameraX:width/2-(x-y)*128*zoom,cameraY:height/2-(x+y)*64*zoom,width,height,zoom,...patch};}
test('far-corner camera needs only sector4_4, not a complete nine-sector ring',()=>assert.deepEqual(getStartupViewportZones(view(983,972)),['4_4']));
test('camera at sector intersection includes every visible neighbour',()=>assert.deepEqual(getStartupViewportZones(view(200,200)),['0_0','0_1','1_0','1_1']));
test('sprite overhang loads sectors whose anchors extend outside viewport',()=>assert.ok(getStartupViewportZones(view(202,225)).includes('0_1')));
test('wrapped seam includes opposite world edge and nonwrapped camera excludes it',()=>{const input=view(0,225);assert.deepEqual(getStartupViewportZones({...input,wrapped:true}),['0_1','4_1']);assert.deepEqual(getStartupViewportZones(input),['0_1']);});
test('viewport resize and zoom affect required sectors',()=>{assert.deepEqual(getStartupViewportZones(view(215,225)),['1_1']);assert.ok(getStartupViewportZones(view(215,225,{width:8000})).length>1);const z=.5,input=view(205,225);input.cameraX=640-(205-225)*128*z;input.cameraY=400-(205+225)*64*z;input.zoom=z;assert.ok(getStartupViewportZones(input).includes('0_1'));});
test('slow offscreen ring does not block a received viewport, but missing visible resources do',()=>{const s={userId:'u',myBuildingsOwner:'u',profileOwner:'u',ring:0,zones:['4_4'],statuses:new Map([['4_4',{buildingsLoaded:true,resourcesLoaded:true}],['3_3',{buildingsLoaded:false,resourcesLoaded:false}]])};assert.equal(areStartupSnapshotsReady(s),true);s.statuses.get('4_4').resourcesLoaded=false;assert.equal(areStartupSnapshotsReady(s),false);});
test('profile receipt is required before accepting a provisional camera world',()=>assert.equal(areStartupSnapshotsReady({userId:'u',myBuildingsOwner:'u',profileOwner:null,ring:2,zones:['4_4'],statuses:new Map([['4_4',{buildingsLoaded:true,resourcesLoaded:true}]])}),false));

test('the real building query waits for the confirmed viewport and excludes the offscreen ring during entry', () => {
    const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
    const start = app.indexOf('    const currentBuildingZoneKey = useMemo(');
    const end = app.indexOf('    useEffect(() => { currentBuildingZonesRef.current', start);
    assert.ok(start >= 0 && end > start);
    const zones = new Function('useMemo', 'isLoadingScreen', 'centerZone', 'zoneLoadRing', 'visibleViewportZones', 'buildZoneList',
        app.slice(start, end) + '\nreturn { key: currentBuildingZoneKey, zones: currentBuildingZones };');
    const run = (loading, visible, ring = ['3_4','3_3']) => zones(fn => fn(), loading, '3_4', 2, visible, () => ring);
    assert.deepEqual(run(true, []).zones, []);
    assert.deepEqual(run(true, ['4_4']).zones, ['4_4']);
    assert.deepEqual(run(false, ['4_4']).zones, ['3_3','3_4','4_4']);
    assert.deepEqual(run(false, ['0_4'], ['0_4','1_4']).zones, ['0_4','1_4'], 'distant login sector is dropped when the view moves');
    assert.equal(run(false, ['0_4'], ['1_4','0_4']).key, run(false, ['1_4'], ['0_4','1_4']).key,
        'viewport change inside the same subscribed set leaves the request key unchanged');
    assert.match(app, /if \(!isLoadingScreenRef\.current \|\| startupSnapshotOwnersRef\.current\.profile[\s\S]*?setVisibleViewportZones/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const entry = fileURLToPath(new URL('../../src/game/settings/accountGamePreferences.ts', import.meta.url));
const script = esbuild.buildSync({ entryPoints:[entry], bundle:true, platform:'node', format:'cjs', write:false }).outputFiles[0].text;

function run(storage = new Map()) {
    const exports = {};
    const module = { exports };
    vm.runInNewContext(script, { module, exports,
        localStorage:{ getItem:key => storage.get(key) ?? null, setItem:(key,value)=>storage.set(key,value) } });
    return module.exports;
}

const fallback = {
    updatedAt:0, graphicsSettings:{preset:'medium',animationsEnabled:true}, language:'ru',
    musicEnabled:true,musicVolume:.1,gameSoundsVolume:.5,currentTrackIndex:0,chatFontSize:'normal',
    trafficVisible:true,snowVisible:true,solidHudControls:false,separateMonsters:true,
    theftNoticesEnabled:true,ownBombNoticesEnabled:true,muteBuildingDamage:false,
    showZoneDebugButton:false,perfOverlayEnabled:false,
    chatSoundPreferences:{general:true,loot:true,private:true},
    notificationSoundSelections:{general:'default',banya:'default',loot:'default',clan:'default',
        private:'default',ownBuildingExplosion:'default',stolenFromMe:'default',myTheft:'default',ownBombExplosion:'default'},
};

test('account caches are isolated and the newer saved settings win', () => {
    const storage=new Map();
    const prefs=run(storage);
    const one={...fallback,updatedAt:100,musicVolume:.7};
    prefs.writeCachedAccountGamePreferences('one',one);
    assert.equal(prefs.readCachedAccountGamePreferences('one',fallback).musicVolume,.7);
    assert.equal(prefs.readCachedAccountGamePreferences('two',fallback),null);
    assert.equal(prefs.chooseAccountGamePreferences({...fallback,updatedAt:120},one).musicVolume,.1);
    assert.equal(prefs.chooseAccountGamePreferences({...fallback,updatedAt:80},one).musicVolume,.7);
});

test('invalid server preferences cannot set an unsafe volume or ringtone', () => {
    const prefs=run();
    const normalized=prefs.normalizeAccountGamePreferences({
        updatedAt:20,musicVolume:12,gameSoundsVolume:-2,chatFontSize:'giant',
        notificationSoundSelections:{general:'javascript:alert(1)'},
    },fallback);
    assert.equal(normalized.musicVolume,1);
    assert.equal(normalized.gameSoundsVolume,0);
    assert.equal(normalized.chatFontSize,'normal');
    assert.equal(normalized.notificationSoundSelections.general,'default');
});

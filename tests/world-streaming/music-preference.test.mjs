import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('    const [musicEnabled,');
const end = app.indexOf('    const [musicVolume,', start);
const code = ts.transpileModule(app.slice(start, end) + '\n({ musicEnabled, setMusicEnabled });', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function load(localStorage) {
    return vm.runInNewContext(code, {
        localStorage,
        useState: initialize => [initialize(), () => {}],
        useCallback: callback => callback,
    });
}

test('music stays off on the first render after reload until re-enabled', () => {
    const values = new Map();
    const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
    const first = load(storage);
    assert.equal(first.musicEnabled, true);
    first.setMusicEnabled(false);
    const reload = load(storage);
    assert.equal(reload.musicEnabled, false);
    reload.setMusicEnabled(true);
    assert.equal(load(storage).musicEnabled, true);
});

test('unavailable browser storage does not break the music switch', () => {
    const inaccessible = () => { throw new Error('storage blocked'); };
    const settings = load({ getItem: inaccessible, setItem: inaccessible });
    assert.equal(settings.musicEnabled, true);
    assert.doesNotThrow(() => settings.setMusicEnabled(false));
});

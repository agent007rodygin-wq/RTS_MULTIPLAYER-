import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf('    const reportPlayerMovement =');
const movement = source.slice(start, source.indexOf('    const reportPlayerMovementRef', start));
const heartbeatStart = source.indexOf('        const updatePresence = async () =>');
const heartbeat = source.slice(heartbeatStart, source.indexOf('        updatePresenceRef.current = updatePresence;', heartbeatStart));
const code = ts.transpileModule(movement + heartbeat + '\n({ reportPlayerMovement, updatePresence });', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

test('slow heartbeat and movement share one active presence write', async () => {
    let writes = 0;
    let release;
    let x = 1;
    const write = () => { writes++; return new Promise(resolve => { release = resolve; }); };
    const ref = current => ({current});
    const api = vm.runInNewContext(code, {
        useCallback: callback => callback, isAuthReady: true, user: {uid:'u',displayName:'U'},
        initialLoadDone:ref(true), isLoadingScreenRef:ref(false), presenceWriteInFlightRef:ref(false),
        lastMovementSyncTimeRef:ref(0), lastMovementSyncPosRef:ref(null), movementSyncTimeoutRef:ref(null),
        getCurrentWorldCenter:()=>({x,y:1}), doc(){}, db:{}, setDoc:write, updateDoc:write,
        activeChatTabRef:ref('general'), ZOOM_LEVELS:[1], zoomIndexRef:ref(0), window:{innerWidth:10,innerHeight:10},
        screenToWorldSimple:()=>({x,y:1}), cameraOffsetRef:ref({}), playerActiveCurseRef:ref(null),
        playerNameRef:ref('U'), allUsersRef:ref({}), normalizeClanIdValue:()=>null, playerClanIdRef:ref(null),
        taxiPresenceSnapshot:()=>[], playerLevelRef:ref(1), playerGloryRef:ref(0), playerReputationRef:ref(0),
        compactAvatarSnapshot:()=>null, playerAvatarRef:ref(null), playerLeaderboardStatsRef:ref({}),
        selectedTitleRef:ref(null), presenceDocRef:{}, syncLeaderboardProfile:async()=>{},
    });
    const pending = api.updatePresence();
    const skipped = api.updatePresence();
    assert.equal(writes, 1);
    await skipped;
    api.reportPlayerMovement(true);
    assert.equal(writes, 1);
    release();
    await pending;
    api.reportPlayerMovement(true);
    assert.equal(writes, 2);
    x++;
    await api.updatePresence();
    api.reportPlayerMovement(true);
    assert.equal(writes, 2);
    release();
    await new Promise(resolve => setImmediate(resolve));
    api.reportPlayerMovement(true);
    assert.equal(writes, 3);
    release();
});

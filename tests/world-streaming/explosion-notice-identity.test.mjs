import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const source = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const start = source.indexOf('    const notifyOwnBombExplosion =');
const end = source.indexOf('    const [playerInfoOpen', start);
const js = ts.transpileModule(source.slice(start, end) + '\nglobalThis.notify = notifyOwnBombExplosion;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
test('timer and snapshot share one notice per charge and retain the original monster', () => {
    const notices = [];
    const c = {
        useCallback: value => value, userRef: { current: { uid: 'owner' } },
        mutedOwnBombOwnerRef: { current: null }, notifiedOwnBombBlastsRef: { current: new Map() },
        getEffectiveDestructionExpiresAt: building => building.destructionEndTime,
        BUILDING_DATA_BY_ID: new Map([[7, { name: 'Santa' }], [8, { name: 'Kolobok' }]]),
        noticeText: text => text, constructionBuildingName: (_, building) => building.name,
        profileLanguageRef: { current: 'en' }, DESTRUCTION_WEAPONS: [],
        enqueueGameNotice: item => notices.push(item),
    };
    vm.runInNewContext(js, c);
    const santa = {id: 'record', gameId: 'santa', buildingId: 7, x: 4, y: 8, destructionStartedAt: 50, destructionCharge: {startedAt: 50, resourceId: 1}};
    c.notify(santa, true);
    c.notify({...santa,id:'logical',destructionStartedAt:undefined},true);
    c.notify({...santa,id:'other',gameId:'kolobok',buildingId:8},true);
    assert.deepEqual(notices.map(row => row.buildingName), ['Santa','Kolobok']);
});

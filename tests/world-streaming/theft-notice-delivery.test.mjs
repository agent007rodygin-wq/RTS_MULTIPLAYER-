import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const pbSource = fs.readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const appSource = fs.readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');

test('setDoc clamps chat_messages gameId longer than 30 chars to 15-char pbId', () => {
    const start = pbSource.indexOf('export async function setDoc(');
    const end = pbSource.indexOf('  try {', start);
    assert.ok(start > 0 && end > start);

    const hashStart = pbSource.indexOf('function hashToBase36(');
    const sanStart = pbSource.indexOf('export function sanitizePbId(');
    const sanEnd = pbSource.indexOf('export function doc(', sanStart);
    assert.ok(hashStart >= 0 && sanStart > hashStart && sanEnd > sanStart);

    const snippet = [
        pbSource.slice(hashStart, pbSource.indexOf('export ', hashStart)),
        pbSource.slice(sanStart, sanEnd).replace('export function sanitizePbId', 'function sanitizePbId'),
        pbSource.slice(start, end).replace('export async function setDoc', 'async function setDoc') +
            '\nreturn payload;\n}',
        'globalThis.__run = setDoc;',
    ].join('\n');

    const context = {
        wrapData: (_col, d) => d,
        summarizeWritePayloadForAudit: () => ({}),
        logPbAudit: () => {},
        Date,
    };
    vm.runInNewContext(ts.transpileModule(snippet, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);

    return Promise.all([
        context.__run(
            { collectionName: 'chat_messages', id: 'theft-1795909646628-179576942ancqs2' },
            { systemType: 'property_theft', text: 'stolen' }
        ).then((payload) => {
            assert.equal(payload.gameId.length, 15);
            assert.ok(payload.gameId.startsWith('theftz'));
        }),
        context.__run(
            { collectionName: 'buildings', id: '1795909646628_abc12345_179576942ancqs2' },
            { x: 1, y: 2 }
        ).then((payload) => {
            assert.equal(payload.gameId, '1795909646628_abc12345_179576942ancqs2');
        }),
    ]);
});

test('performProductionTheft sends theft chat notice and records victim history without proximity suppression', () => {
    assert.match(appSource, /const noticeId = `theft-\$\{now\}-\$\{buildingDocId\}`;/);
    assert.match(appSource, /setDoc\(doc\(db, 'chat_messages', noticeId\)/);
    assert.match(appSource, /setDoc\(doc\(db, 'history', victimHistoryId\)/);
    assert.match(appSource, /data\.timestamp >= startedAt - 15_000/);
});

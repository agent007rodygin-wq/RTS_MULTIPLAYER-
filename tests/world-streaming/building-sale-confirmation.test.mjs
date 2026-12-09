import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const start = source.indexOf('export async function deleteDoc(');
const end = source.indexOf('/** deleteAll', start);
const code = ts.transpileModule(source.slice(start, end).replace('export ', '') + '\ndeleteDoc;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup(deleteRequest, getList = async () => ({ items: [] })) {
    const deleted = [];
    const remove = vm.runInNewContext(code, {
        pb: { collection: () => ({ delete: deleteRequest, getList }) },
        buildIdLookupFilter: () => 'fixture', isDeletedRecord: () => false, sanitizePbId: id => id,
        makeRecordKey: (col, id) => col + ':' + id, inFlightDeleteRequests: new Map(),
        deadBuildingIds: new Set(), deadResourceIds: new Set(), deadDroppedItemIds: new Set(),
        markDeletedRecord: (_, id) => deleted.push(id), invalidateDocMetadataCache() {},
        handleFirestoreError() {}, OperationType: { DELETE: 'delete' }, console: { warn() {} },
    });
    return { deleted, sell: () => remove({ collectionName: 'buildings', id: 'road' }, { requireWrite: true }),
        ordinary: () => remove({ collectionName: 'buildings', id: 'road' }) };
}

test('sale propagates a server rejection, even when ordinary cleanup shares the request', async () => {
    const error = Object.assign(new Error('offline'), { status: 503 });
    const h = setup(async () => { throw error; });
    await Promise.all([h.ordinary(), assert.rejects(h.sell(), error)]);
    assert.deepEqual(h.deleted, []);
});

test('an unsuccessful 404 fallback does not confirm a sale', async () => {
    const error = Object.assign(new Error('offline'), { status: 503 });
    const h = setup(async () => { throw { status: 404 }; }, async () => { throw error; });
    await assert.rejects(h.sell(), error);
    assert.deepEqual(h.deleted, []);
});

test('a confirmed missing record or successful delete stays idempotent', async () => {
    for (const operation of [async () => {}, async () => { throw { status: 404 }; }]) {
        const h = setup(operation);
        await h.sell();
        assert.deepEqual(h.deleted, ['road']);
    }
});

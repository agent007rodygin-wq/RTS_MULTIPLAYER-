import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

import {
    hasStaleStageHealthSnapshot,
    sanitizeStaleStageHealthInRawJson,
} from '../../src/game/buildings/reconcileStaleStageHealth.js';

const pbSource = fs.readFileSync(new URL('../../src/pocketbase.ts', import.meta.url), 'utf8');
const appSource = fs.readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');

test('reconcileStaleStageHealth detects full-HP previous-stage data after top-level buildingId upgrade', () => {
    const staleRecord = { buildingId: '592' };
    const staleData = {
        buildingId: '591',
        hp: 12472,
        maxHp: 12472,
        workState: 'working',
        workEndTime: 1795912011020,
    };

    assert.equal(hasStaleStageHealthSnapshot(staleRecord, staleData), true);
    const cleaned = sanitizeStaleStageHealthInRawJson(staleRecord, staleData);
    assert.equal(cleaned.buildingId, '592');
    assert.equal('hp' in cleaned, false);
    assert.equal('maxHp' in cleaned, false);
    assert.equal(cleaned.workState, 'working');
});

test('reconcileStaleStageHealth preserves genuine damage and active destruction windows', () => {
    const record = { buildingId: '592' };
    assert.equal(
        hasStaleStageHealthSnapshot(record, { buildingId: '591', hp: 11000, maxHp: 12472 }),
        false
    );
    assert.equal(
        hasStaleStageHealthSnapshot(record, { buildingId: '591', hp: 12472, maxHp: 12472, isDestroying: true }),
        false
    );
    assert.equal(
        hasStaleStageHealthSnapshot(record, { buildingId: '591', hp: 12472, maxHp: 12472, pendingDamage: 500 }),
        false
    );
    assert.equal(
        hasStaleStageHealthSnapshot(record, { buildingId: '592', hp: 12472, maxHp: 14008 }),
        false
    );
});

test('invalidateDocMetadataCache clears both raw and sanitized building cache keys', () => {
    const start = pbSource.indexOf('const updateDocMetadataCache = new Map');
    const end = pbSource.indexOf('function toDocSnapshot', start);
    assert.ok(start > 0 && end > start);

    const context = {
        sanitizePbId: (id) => `pb_${String(id).replace(/[^a-zA-Z0-9]/g, '')}`,
        Map,
    };
    const snippet = pbSource
        .slice(start, end)
        .replace('export function invalidateDocMetadataCache', 'function invalidateDocMetadataCache') +
        '\nglobalThis.__cache = updateDocMetadataCache;\nglobalThis.__invalidate = invalidateDocMetadataCache;';
    vm.runInNewContext(ts.transpileModule(snippet, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);

    context.__cache.set('buildings:b-1', { ts: 1 });
    context.__cache.set('buildings:pb_b1', { ts: 1 });
    context.__cache.set('buildings:other', { ts: 1 });

    context.__invalidate('buildings', ['b-1']);
    assert.equal(context.__cache.has('buildings:b-1'), false);
    assert.equal(context.__cache.has('buildings:pb_b1'), false);
    assert.equal(context.__cache.has('buildings:other'), true);
});

test('unwrapData reconciles stale-stage full HP from pre-upgrade JSON without healing real damage', () => {
    const knownStart = pbSource.indexOf('const KNOWN_FIELDS_BY_COLLECTION');
    const knownEnd = pbSource.indexOf('// Fields that should be stored', knownStart);
    const unwrapStart = pbSource.indexOf('function unwrapData(');
    const unwrapEnd = pbSource.indexOf('// Pre-declare updateDocMetadataCache', unwrapStart);
    assert.ok(knownStart > 0 && unwrapStart > knownEnd && unwrapEnd > unwrapStart);

    const code = pbSource.slice(knownStart, knownEnd) + '\n' + pbSource.slice(unwrapStart, unwrapEnd) +
        '\nglobalThis.__unwrapData = unwrapData;';
    const context = {
        pb: { authStore: { model: null } },
        ZONE_SIZE: 200,
        hasStaleStageHealthSnapshot,
    };
    vm.runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);

    const phantomDamagedPond = context.__unwrapData({
        collectionName: 'buildings',
        id: '179561377fln6s9',
        buildingId: '592',
        x: 941,
        y: 980,
        zoneId: '4_4',
        data: JSON.stringify({
            buildingId: '591',
            hp: 12472,
            maxHp: 12472,
            workState: 'working',
            workEndTime: 1795912011020,
        }),
    });
    assert.equal(phantomDamagedPond.buildingId, 592);
    assert.equal(phantomDamagedPond.hp, undefined);
    assert.equal(phantomDamagedPond.maxHp, undefined);

    const genuinelyDamagedPond = context.__unwrapData({
        collectionName: 'buildings',
        id: '179561377fln6s9',
        buildingId: '592',
        x: 941,
        y: 980,
        zoneId: '4_4',
        data: JSON.stringify({
            buildingId: '591',
            hp: 10000,
            maxHp: 12472,
            workState: 'working',
        }),
    });
    assert.equal(genuinelyDamagedPond.buildingId, 592);
    assert.equal(genuinelyDamagedPond.hp, 10000);
    assert.equal(genuinelyDamagedPond.maxHp, 12472);
});

test('batch-collect invalidates metadata cache and serializes production starts cleanly', () => {
    assert.match(appSource, /const currentMaxHp = b\.maxHp \?\? \(u\.curInfo\?\.stats\.durability \?\? u\.nextInfo\?\.stats\.durability \?\? 72\);/);
    assert.match(appSource, /invalidateDocMetadataCache\('buildings', batchIds\);/);
    assert.match(appSource, /activeBatchPromise && activeBatchIds\.has\(bId\)/);
});

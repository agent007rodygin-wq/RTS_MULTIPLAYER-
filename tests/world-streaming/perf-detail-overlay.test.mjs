import { test } from 'node:test';
import assert from 'node:assert/strict';
import { perfDiagnostics } from '../../src/game/world/perfDiagnostics.js';

test('F9 shows distinct right-hand timing panel and snapshot counts', () => {
    const originalDocument = globalThis.document;
    const nodes = [];
    globalThis.document = {
        body: { appendChild(node) { nodes.push(node); } },
        createElement() { return { id: '', style: {}, textContent: '' }; },
        getElementsByTagName() { return []; },
        querySelectorAll() { return []; },
        images: [],
        visibilityState: 'visible',
    };
    try {
        perfDiagnostics.enabled = true;
        perfDiagnostics.createOverlay();
        perfDiagnostics.recordPhase('merge:append-server-snapshots', 12);
        perfDiagnostics.recordPhase('merge:local-building-index', 3);
        perfDiagnostics.countEvent('zone-snapshot-batch');
        const report = perfDiagnostics.collectReport();
        assert.equal(report.fps, 0);
        perfDiagnostics._lastReport = report;
        perfDiagnostics.renderOverlay();
        assert.equal(nodes.length, 2);
        assert.equal(nodes[0].id, 'basingse-perf-overlay');
        assert.equal(nodes[1].id, 'basingse-perf-detail-overlay');
        assert.match(nodes[1].style.cssText, /right:8px/);
        assert.match(nodes[1].textContent, /zone-snapshot-batch=1/);
        assert.match(nodes[1].textContent, /merge:append-server-snapshots 12\/12ms/);
        assert.match(nodes[1].textContent, /merge:local-building-index 3\/3ms/);
    } finally {
        perfDiagnostics.enabled = false;
        perfDiagnostics.overlay = null;
        perfDiagnostics.detailOverlay = null;
        if (originalDocument === undefined) delete globalThis.document;
        else globalThis.document = originalDocument;
    }
});

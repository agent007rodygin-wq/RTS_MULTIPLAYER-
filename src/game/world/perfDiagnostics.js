// Developer performance diagnostics for the world-streaming work.
//
// Usage:
//   import { perfCounters, perfDiagnostics } from '.../perfDiagnostics';
//   perfCounters.appRenders++;                 // 1 line at top of App body
//   perfCounters.drawnEntities = visibleCount; // at end of draw()
//   perfDiagnostics.ensureInstalled();         // once from App
//
// Toggled with F9, `?perf=1`, or localStorage['basingse_perf_overlay']='1'.
// `window.__PERF__.report()` returns the aggregated last-second numbers for
// automation. All work is gated by `enabled` — disabled cost is one boolean
// check per frame plus counter increments (nanoseconds).

export const perfCounters = {
    // React render surface
    appRenders: 0,
    placedBuildingStateUpdates: 0,
    placedBuildingFunctionalUpdates: 0,
    placedBuildingsUpdaterInputMax: 0,
    placedBuildingsUpdaterOutputMax: 0,
    flushes: { placedBuildings: 0, arcade: 0, chat: 0, privateMessages: 0 },
    // canvas pipeline
    framesDrawn: 0,
    drawnEntities: 0,
    visibleChunks: 0,
    materializedChunks: 0,
    activeAnimations: 0,
    canvasDrawOps: 0,
    derivedCanvasPixels: 0,
    derivedCanvasEntries: 0,
    treeOnBuildingTiles: 0,
    treeOnBuildingTilesSample: [],
    // simulation
    productionDuePerTick: 0,
    productionSpreadsPerTick: 0,
    gameLoopLogicMs: 0,
    productionEntities: 0,
    visibleBuildings: 0,
    visibleResources: 0,
    visiblePlayers: 0,
    visibleMonsters: 0,
    treeChunksBuiltThisFrame: 0,
    groundSubchunkMisses: 0,
    groundSubchunksReady: 0,
    groundSubchunksCached: 0,
    tileDedupRuns: 0,
    tileDedupReused: 0,
    tileDedupConflicts: 0,
    tileDedupInputMax: 0,
    tileDedupOutputMin: Infinity,
};

const SAMPLE_WINDOW_MS = 1000;

class PerfDiagnostics {
    constructor() {
        this.enabled = false;
        this.installed = false;
        this.chunkOverlay = false;
        this.frames = [];
        this.longTasks = 0;
        this.longTaskMs = 0;
        this.longTaskMaxMs = 0;
        this.longTaskSamples = [];
        this.resourceMetrics = { count: 0, bytes: 0, largest: null };
        this.browserMetrics = { layoutShifts: 0, layoutShiftScore: 0, gcCount: 0, gcMs: 0, eventDurations: 0, eventCount: 0, paints: [] };
        this.peakFrameLogicMs = 0;
        this.peakCanvasJsMs = 0;
        this.phaseTotals = Object.create(null);
        this.phaseEvents = [];
        this.slowFrames = [];
        this.eventCounts = Object.create(null);
        this.frameGaps = [];
        this.lastRafAt = 0;
        this.appRendersPrev = 0;
        this.overlay = null;
        this.detailOverlay = null;
        this._rafId = 0;
        this._timerId = 0;
        this._lastReport = null;
    }

    isRequestedByEnvironment() {
        try {
            if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('perf') === '1') return true;
            if (typeof localStorage !== 'undefined' && localStorage.getItem('basingse_perf_overlay') === '1') return true;
        } catch (e) { /* storage may be unavailable */ }
        return false;
    }

    ensureInstalled() {
        if (this.installed || typeof window === 'undefined') return;
        this.installed = true;
        try {
            new PerformanceObserver((list) => {
                for (const e of list.getEntries()) {
                    this.longTasks++;
                    this.longTaskMs += e.duration;
                    this.longTaskMaxMs = Math.max(this.longTaskMaxMs, e.duration);
                    // LongTask attribution differs across Chromium builds. Preserve every
                    // exposed frame/container field instead of reducing it to a usually-empty name.
                    const attribution = Array.from(e.attribution || []).slice(0, 2).map((a) => ({
                        type: a.containerType || '',
                        name: a.containerName || a.name || '',
                        id: a.containerId || '',
                        src: a.containerSrc || '',
                    }));
                    this.longTaskSamples.push({
                        duration: +e.duration.toFixed(1),
                        ageMs: +Math.max(0, performance.now() - (e.startTime + e.duration)).toFixed(1),
                        attribution,
                    });
                    if (this.longTaskSamples.length > 8) this.longTaskSamples.shift();
                }
            }).observe({ entryTypes: ['longtask'] });
        } catch (e) { /* PerformanceObserver longtask unsupported */ }
        try {
            new PerformanceObserver((list) => {
                if (!this.enabled) return;
                for (const e of list.getEntries()) {
                    const bytes = e.transferSize || e.encodedBodySize || 0;
                    this.resourceMetrics.count++;
                    this.resourceMetrics.bytes += bytes;
                    if (!this.resourceMetrics.largest || bytes > this.resourceMetrics.largest.bytes) {
                        this.resourceMetrics.largest = { type: e.initiatorType || 'other', bytes, duration: +e.duration.toFixed(1) };
                    }
                }
            }).observe({ entryTypes: ['resource'] });
        } catch (e) { /* Resource timing may be unavailable */ }
        for (const [type, consume] of [
            ['layout-shift', (e) => { if (!e.hadRecentInput) { this.browserMetrics.layoutShifts++; this.browserMetrics.layoutShiftScore += e.value || 0; } }],
            ['paint', (e) => { this.browserMetrics.paints.push({ name: e.name, ms: +e.startTime.toFixed(1) }); }],
            ['gc', (e) => { this.browserMetrics.gcCount++; this.browserMetrics.gcMs += e.duration || 0; }],
            ['event', (e) => { this.browserMetrics.eventCount++; this.browserMetrics.eventDurations += e.duration || 0; }],
        ]) {
            try {
                new PerformanceObserver((list) => {
                    if (!this.enabled) return;
                    for (const entry of list.getEntries()) consume(entry);
                }).observe({ type, buffered: true, durationThreshold: 16 });
            } catch (e) { /* Browser does not expose this timing type */ }
        }
        const loop = (t) => {
            if (this.enabled) {
                if (this.lastRafAt) {
                    const gap = t - this.lastRafAt;
                    this.frameGaps.push(gap);
                    if (gap > 33) {
                        const phases = this.phaseEvents
                            .filter(event => event.end >= this.lastRafAt && event.end <= t + 2)
                            .sort((a, b) => b.ms - a.ms)
                            .slice(0, 6)
                            .map(event => `${event.name} ${event.ms.toFixed(1)}ms`);
                        this.slowFrames.push({ gapMs: +gap.toFixed(1), phases });
                        if (this.slowFrames.length > 8) this.slowFrames.shift();
                    }
                }
                this.frames.push({ t });
                if (this.phaseEvents.length > 600) this.phaseEvents.splice(0, this.phaseEvents.length - 300);
            }
            this.lastRafAt = t;
            if (this.frames.length > 4000) this.frames.splice(0, 2000);
            this._rafId = requestAnimationFrame(loop);
        };
        this._rafId = requestAnimationFrame(loop);
        this._timerId = setInterval(() => {
            if (this.enabled) {
                this._lastReport = this.collectReport();
                this.renderOverlay();
            }
        }, SAMPLE_WINDOW_MS);
        window.addEventListener('keydown', (e) => {
            if (e.key === 'F9') {
                e.preventDefault();
                this.setEnabled(!this.enabled);
            }
        });
        if (this.isRequestedByEnvironment()) this.setEnabled(true);
        const api = {
            enable: () => this.setEnabled(true),
            disable: () => this.setEnabled(false),
            toggle: () => this.setEnabled(!this.enabled),
            report: () => this._lastReport || this.collectReport(),
            counters: perfCounters,
            setChunkOverlay: (v) => { this.chunkOverlay = !!v; },
        };
        window.__PERF__ = api;
    }

    setEnabled(v) {
        this.enabled = !!v;
        try { localStorage.setItem('basingse_perf_overlay', this.enabled ? '1' : '0'); } catch (e) { /* ignore */ }
        if (this.enabled && !this.overlay) this.createOverlay();
        for (const overlay of [this.overlay, this.detailOverlay]) {
            if (overlay) overlay.style.display = this.enabled ? 'block' : 'none';
        }
    }

    recordFrameWork(logicMs, canvasJsMs) {
        if (!this.enabled) return;
        this.peakFrameLogicMs = Math.max(this.peakFrameLogicMs, logicMs);
        this.peakCanvasJsMs = Math.max(this.peakCanvasJsMs, canvasJsMs);
    }

    recordPhase(name, durationMs) {
        if (!this.enabled || !Number.isFinite(durationMs)) return;
        const phase = this.phaseTotals[name] ||= { total: 0, count: 0, max: 0 };
        phase.total += durationMs;
        phase.count += 1;
        phase.max = Math.max(phase.max, durationMs);
        if (durationMs >= 1) this.phaseEvents.push({ name, ms: durationMs, end: performance.now() });
    }

    countEvent(name) {
        if (!this.enabled) return;
        this.eventCounts[name] = (this.eventCounts[name] || 0) + 1;
    }

    collectReport() {
        const collectionStartedAt = performance.now();
        const now = performance.now();
        const cutoff = now - SAMPLE_WINDOW_MS;
        const f = this.frames.filter((fr) => fr.t >= cutoff);
        this.frames = this.frames.filter((fr) => fr.t > cutoff - SAMPLE_WINDOW_MS);
        let fps = f.length, avgMs = null, p95Ms = null, worstMs = null;
        if (f.length >= 3) {
            const dts = [];
            for (let i = 1; i < f.length; i++) dts.push(f[i].t - f[i - 1].t);
            dts.sort((a, b) => a - b);
            const n = dts.length;
            avgMs = dts.reduce((a, b) => a + b, 0) / n;
            fps = 1000 / avgMs;
            p95Ms = dts[Math.floor(n * 0.95)];
            worstMs = dts[n - 1];
        }
        const report = {
            ts: Math.round(now),
            peakFrameLogicMs: +this.peakFrameLogicMs.toFixed(2),
            peakCanvasJsMs: +this.peakCanvasJsMs.toFixed(2),
            fps: fps == null ? null : +fps.toFixed(1),
            avgMs: avgMs == null ? null : +avgMs.toFixed(2),
            p95Ms: p95Ms == null ? null : +p95Ms.toFixed(2),
            worstMs: worstMs == null ? null : +worstMs.toFixed(2),
            longTasks: this.longTasks,
            longTaskMs: Math.round(this.longTaskMs),
            longTaskMaxMs: +this.longTaskMaxMs.toFixed(1),
            longTaskSamples: this.longTaskSamples.slice(-4),
            resourceLoading: {
                completed: this.resourceMetrics.count,
                transferKB: +(this.resourceMetrics.bytes / 1024).toFixed(1),
                largest: this.resourceMetrics.largest ? {
                    type: this.resourceMetrics.largest.type,
                    KB: +(this.resourceMetrics.largest.bytes / 1024).toFixed(1),
                    ms: this.resourceMetrics.largest.duration,
                } : null,
            },
            browserMetrics: {
                layoutShifts: this.browserMetrics.layoutShifts,
                layoutShiftScore: +this.browserMetrics.layoutShiftScore.toFixed(3),
                gcCount: this.browserMetrics.gcCount,
                gcMs: +this.browserMetrics.gcMs.toFixed(1),
                eventCount: this.browserMetrics.eventCount,
                eventMs: +this.browserMetrics.eventDurations.toFixed(1),
                paints: this.browserMetrics.paints.slice(-4),
            },
            appRendersPerSec: perfCounters.appRenders - this.appRendersPrev,
            placedBuildingStateUpdates: perfCounters.placedBuildingStateUpdates,
            placedBuildingFunctionalUpdates: perfCounters.placedBuildingFunctionalUpdates,
            placedBuildingsUpdaterInputMax: perfCounters.placedBuildingsUpdaterInputMax,
            placedBuildingsUpdaterOutputMax: perfCounters.placedBuildingsUpdaterOutputMax,
            flushes: { ...perfCounters.flushes },
            drawnEntities: perfCounters.drawnEntities,
            visibleChunks: perfCounters.visibleChunks,
            materializedChunks: perfCounters.materializedChunks,
            activeAnimations: perfCounters.activeAnimations,
            treeOnBuildingTiles: perfCounters.treeOnBuildingTiles,
            treeOnBuildingTilesSample: perfCounters.treeOnBuildingTilesSample.slice(0, 8),
            canvasDrawOps: perfCounters.canvasDrawOps,
            derivedCanvasPixels: perfCounters.derivedCanvasPixels,
            derivedCanvasEntries: perfCounters.derivedCanvasEntries,
            productionEntities: perfCounters.productionEntities,
            visibleBuildings: perfCounters.visibleBuildings,
            visibleResources: perfCounters.visibleResources,
            visiblePlayers: perfCounters.visiblePlayers,
            visibleMonsters: perfCounters.visibleMonsters,
            treeChunksBuiltThisFrame: perfCounters.treeChunksBuiltThisFrame,
            groundSubchunkMisses: perfCounters.groundSubchunkMisses,
            groundSubchunksReady: perfCounters.groundSubchunksReady,
            groundSubchunksCached: perfCounters.groundSubchunksCached,
            tileDedup: {
                runs: perfCounters.tileDedupRuns,
                reused: perfCounters.tileDedupReused,
                conflicts: perfCounters.tileDedupConflicts,
                inputMax: perfCounters.tileDedupInputMax,
                outputMin: Number.isFinite(perfCounters.tileDedupOutputMin) ? perfCounters.tileDedupOutputMin : 0,
            },
            productionDuePerTick: perfCounters.productionDuePerTick,
            productionSpreadsPerTick: perfCounters.productionSpreadsPerTick,
            gameLoopLogicMs: +perfCounters.gameLoopLogicMs.toFixed(2),
            phaseTimings: Object.entries(this.phaseTotals)
                .map(([name, phase]) => ({
                    name,
                    avgMs: +(phase.total / phase.count).toFixed(2),
                    maxMs: +phase.max.toFixed(2),
                    count: phase.count,
                }))
                .sort((a, b) => b.avgMs - a.avgMs)
                .slice(0, 20),
            peakPhaseTimings: Object.entries(this.phaseTotals)
                .map(([name, phase]) => ({ name, avgMs: +(phase.total / phase.count).toFixed(2), maxMs: +phase.max.toFixed(2), count: phase.count }))
                .sort((a, b) => b.maxMs - a.maxMs)
                .slice(0, 20),
            allPhaseTimings: Object.entries(this.phaseTotals)
                .map(([name, phase]) => ({ name, avgMs: +(phase.total / phase.count).toFixed(2), maxMs: +phase.max.toFixed(2), count: phase.count })),
            slowFrames: this.slowFrames.slice(-5),
            eventCounts: { ...this.eventCounts },
            frameP50Ms: this.framePercentile(50),
            frameP95Ms: this.framePercentile(95),
            frameP99Ms: this.framePercentile(99),
            stutters: {
                over33ms: this.frameGaps.filter((x) => x > 33).length,
                over50ms: this.frameGaps.filter((x) => x > 50).length,
                over100ms: this.frameGaps.filter((x) => x > 100).length,
                maxGapMs: this.frameGaps.length ? +Math.max(...this.frameGaps).toFixed(1) : 0,
            },
            heap: this.getHeapInfo(),
            runtime: this.getRuntimeInfo(),
            canvas: this.getCanvasInfo(),
            page: this.getPageComplexity(),
        };
        this.appRendersPrev = perfCounters.appRenders;
        perfCounters.placedBuildingStateUpdates = 0;
        perfCounters.placedBuildingFunctionalUpdates = 0;
        perfCounters.placedBuildingsUpdaterInputMax = 0;
        perfCounters.placedBuildingsUpdaterOutputMax = 0;
        this.longTasks = 0;
        this.longTaskMs = 0;
        this.longTaskMaxMs = 0;
        this.longTaskSamples.length = 0;
        this.resourceMetrics = { count: 0, bytes: 0, largest: null };
        this.browserMetrics = { layoutShifts: 0, layoutShiftScore: 0, gcCount: 0, gcMs: 0, eventDurations: 0, eventCount: 0, paints: [] };
        this.peakFrameLogicMs = 0;
        this.peakCanvasJsMs = 0;
        this.phaseTotals = Object.create(null);
        this.phaseEvents.length = 0;
        this.slowFrames.length = 0;
        this.eventCounts = Object.create(null);
        this.frameGaps.length = 0;
        perfCounters.flushes.placedBuildings = 0;
        perfCounters.flushes.arcade = 0;
        perfCounters.flushes.chat = 0;
        perfCounters.flushes.privateMessages = 0;
        perfCounters.canvasDrawOps = 0;
        perfCounters.productionEntities = 0;
        perfCounters.visibleBuildings = 0;
        perfCounters.visibleResources = 0;
        perfCounters.visiblePlayers = 0;
        perfCounters.visibleMonsters = 0;
        perfCounters.treeChunksBuiltThisFrame = 0;
        perfCounters.groundSubchunkMisses = 0;
        perfCounters.groundSubchunksReady = 0;
        perfCounters.groundSubchunksCached = 0;
        perfCounters.tileDedupRuns = 0;
        perfCounters.tileDedupReused = 0;
        perfCounters.tileDedupConflicts = 0;
        perfCounters.tileDedupInputMax = 0;
        perfCounters.tileDedupOutputMin = Infinity;
        perfCounters.framesDrawn = 0;
        perfCounters.treeOnBuildingTiles = 0;
        perfCounters.treeOnBuildingTilesSample.length = 0;
        report.measurementOverheadMs = +(performance.now() - collectionStartedAt).toFixed(2);
        return report;
    }

    framePercentile(percentile) {
        if (!this.frameGaps.length) return null;
        const sorted = this.frameGaps.slice().sort((a, b) => a - b);
        return +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * percentile / 100))].toFixed(1);
    }

    getHeapInfo() {
        const memory = typeof performance !== 'undefined' ? performance.memory : null;
        if (!memory) return null;
        return {
            usedMB: +(memory.usedJSHeapSize / 1048576).toFixed(1),
            totalMB: +(memory.totalJSHeapSize / 1048576).toFixed(1),
            limitMB: +(memory.jsHeapSizeLimit / 1048576).toFixed(1),
        };
    }

    getRuntimeInfo() {
        const connection = typeof navigator !== 'undefined' ? navigator.connection || navigator.mozConnection || navigator.webkitConnection : null;
        return {
            dpr: typeof devicePixelRatio === 'number' ? +devicePixelRatio.toFixed(2) : null,
            viewport: typeof innerWidth === 'number' ? `${innerWidth}x${innerHeight}` : null,
            hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? null : null,
            deviceMemoryGB: typeof navigator !== 'undefined' ? navigator.deviceMemory ?? null : null,
            visibility: typeof document !== 'undefined' ? document.visibilityState : null,
            online: typeof navigator !== 'undefined' ? navigator.onLine : null,
            connection: connection ? { type: connection.effectiveType || connection.type || null, downlink: connection.downlink ?? null, rtt: connection.rtt ?? null, saveData: !!connection.saveData } : null,
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        };
    }

    getPageComplexity() {
        if (typeof document === 'undefined') return null;
        return { domNodes: document.getElementsByTagName('*').length, images: document.images.length, svgNodes: document.getElementsByTagName('svg').length, canvasNodes: document.getElementsByTagName('canvas').length };
    }

    getCanvasInfo() {
        if (typeof document === 'undefined') return { count: 0, backingMP: 0 };
        const canvases = document.querySelectorAll('canvas');
        let pixels = 0;
        canvases.forEach((canvas) => { pixels += canvas.width * canvas.height; });
        return { count: canvases.length, backingMP: +(pixels / 1e6).toFixed(2) };
    }

    createOverlay() {
        const el = document.createElement('div');
        el.id = 'basingse-perf-overlay';
        el.style.cssText = [
            'position:fixed', 'top:8px', 'left:8px', 'z-index:999999',
            'background:rgba(10,12,18,0.85)', 'color:#7ef7c0', 'font:11px/1.45 monospace',
            'padding:8px 10px', 'border:1px solid rgba(126,247,192,0.35)', 'border-radius:6px',
            'pointer-events:none', 'white-space:pre', 'width:min(680px, calc(50vw - 28px))',
            'max-height:calc(100vh - 24px)', 'overflow:auto', 'display:none',
        ].join(';');
        document.body.appendChild(el);
        this.overlay = el;
        const detail = document.createElement('div');
        detail.id = 'basingse-perf-detail-overlay';
        detail.style.cssText = [
            'position:fixed', 'top:8px', 'right:8px', 'z-index:999999',
            'background:rgba(10,12,18,0.88)', 'color:#ffe29a', 'font:11px/1.45 monospace',
            'padding:8px 10px', 'border:1px solid rgba(255,226,154,0.45)', 'border-radius:6px',
            'pointer-events:none', 'white-space:pre', 'width:min(680px, calc(50vw - 28px))',
            'max-height:calc(100vh - 24px)', 'overflow:auto', 'display:none',
        ].join(';');
        document.body.appendChild(detail);
        this.detailOverlay = detail;
    }

    renderOverlay() {
        if (!this.overlay || !this.enabled) return;
        const r = this._lastReport;
        if (!r) return;
        const heap = r.heap ? `${r.heap.usedMB}/${r.heap.totalMB}MB (limit ${r.heap.limitMB})` : 'n/a';
        const runtime = r.runtime;
        const canvas = r.canvas;
        const stutters = r.stutters;
        const browser = r.browserMetrics;
        const connection = runtime.connection ? `${runtime.connection.type ?? '?'} ${runtime.connection.downlink ?? '?'}Mbps rtt ${runtime.connection.rtt ?? '?'}ms saveData ${runtime.connection.saveData}` : 'n/a';
        const page = r.page;
        const phaseLines = r.phaseTimings.map(p => `${p.name} avg/max ${p.avgMs}/${p.maxMs}ms · ${p.count} samples`);
        const peakPhaseLines = r.peakPhaseTimings
            .filter(p => !r.phaseTimings.some(avg => avg.name === p.name))
            .slice(0, 10)
            .map(p => `${p.name} PEAK avg/max ${p.avgMs}/${p.maxMs}ms · ${p.count}`);
        const longTaskLines = r.longTaskSamples.map((task) => {
            const sources = task.attribution.map((a) => [a.type, a.name, a.id, a.src].filter(Boolean).join('/')).filter(Boolean);
            return `  ${task.duration}ms · ${task.ageMs}ms ago · ${sources.join(', ') || 'no attribution exposed'}`;
        });
        this.overlay.textContent = [
            `FRAME  ${r.fps ?? '…'} FPS · avg/p50/p95/p99 ${r.avgMs ?? '…'}/${r.frameP50Ms ?? '…'}/${r.frameP95Ms ?? '…'}/${r.frameP99Ms ?? '…'}ms · worst ${r.worstMs ?? '…'}ms`,
            `STUTTER >33/50/100ms ${stutters.over33ms}/${stutters.over50ms}/${stutters.over100ms} · max gap ${stutters.maxGapMs}ms`,
            `MAIN JS peak logic/canvas ${r.peakFrameLogicMs}/${r.peakCanvasJsMs}ms · loop logic ${r.gameLoopLogicMs}ms · App renders/s ${r.appRendersPerSec}`,
            `LONG TASKS ${r.longTasks} · total ${r.longTaskMs}ms · max ${r.longTaskMaxMs}ms`,
            ...longTaskLines,
            `LOAD ${r.resourceLoading.completed} resources · ${r.resourceLoading.transferKB}KB transferred this sec · largest ${r.resourceLoading.largest ? `${r.resourceLoading.largest.type} ${r.resourceLoading.largest.KB}KB/${r.resourceLoading.largest.ms}ms` : '—'}`,
            `NETWORK online ${runtime.online} · ${connection}`,
            `HEAP ${heap} · profiler collection overhead ${r.measurementOverheadMs}ms`,
            `BROWSER GC ${browser.gcCount}/${browser.gcMs}ms · events ${browser.eventCount}/${browser.eventMs}ms · layout shifts ${browser.layoutShifts} score ${browser.layoutShiftScore}`,
            `PAGE DOM ${page.domNodes} · img ${page.images} · SVG ${page.svgNodes} · canvas ${page.canvasNodes}`,
            `PAINT ${browser.paints.map((p) => `${p.name} ${p.ms}ms`).join(' · ') || 'no entries'}`,
            `CANVAS ${canvas.count} elements · ${canvas.backingMP}MP backing pixels · entity/chunk draw ops est ${r.canvasDrawOps}`,
            `DERIVED SPRITES ${r.derivedCanvasEntries} cached canvases · ${(r.derivedCanvasPixels / 1e6).toFixed(2)}MP / ~${(r.derivedCanvasPixels * 4 / 1048576).toFixed(1)}MiB backing pixels`,
            `VIEW ${runtime.viewport} · DPR ${runtime.dpr} · CPU cores ${runtime.hardwareConcurrency ?? '?'} · RAM ${runtime.deviceMemoryGB ?? '?'}GB · ${runtime.visibility}`,
            `WORLD drawn ${r.drawnEntities} · buildings/resources/players ${r.visibleBuildings}/${r.visibleResources}/${r.visiblePlayers} · monsters ${r.visibleMonsters}`,
            `ACTIVITY working/finished buildings ${r.productionEntities} · animation candidates ${r.activeAnimations} · visible/tree-cache chunks ${r.visibleChunks}/${r.materializedChunks}`,
            `CACHES tree chunks built/frame ${r.treeChunksBuiltThisFrame} · ground misses/ready/cached ${r.groundSubchunkMisses}/${r.groundSubchunksReady}/${r.groundSubchunksCached}`,
            `STATE setPlacedBuildings ${r.placedBuildingStateUpdates}/s (${r.placedBuildingFunctionalUpdates} functional) · updater ${r.phaseTimings.find((p) => p.name === 'state:placed-buildings-functional-updater')?.avgMs ?? 0}/${r.peakPhaseTimings.find((p) => p.name === 'state:placed-buildings-functional-updater')?.maxMs ?? 0}ms · size ${r.placedBuildingsUpdaterInputMax}→${r.placedBuildingsUpdaterOutputMax} · PB flush ${r.flushes.placedBuildings}`,
            `SAFETY tree/building overlaps ${r.treeOnBuildingTiles} (should be 0)`,
            `SIM prod due/tick ${r.productionDuePerTick} · active updates/tick ${r.productionSpreadsPerTick}`,
            ...phaseLines,
            ...peakPhaseLines,
        ].join('\n');
        if (this.detailOverlay) {
            const groups = ['merge:', 'state:', 'react:', 'draw:', 'gather:', 'logic:'];
            const lines = [
                `F9 DETAIL · same 1s window · FPS ${r.fps ?? '…'} · worst ${r.worstMs ?? '…'}ms`,
                `SLOW FRAMES >33ms ${r.stutters.over33ms} · phases may overlap`,
                `SNAPSHOTS ${Object.entries(r.eventCounts).map(([name, count]) => `${name}=${count}`).join(' · ') || 'none'}`,
                `TILES dedup runs/reused/conflicts ${r.tileDedup.runs}/${r.tileDedup.reused}/${r.tileDedup.conflicts} · size max/min ${r.tileDedup.inputMax}/${r.tileDedup.outputMin}`,
                ...r.slowFrames.slice(-2).reverse().flatMap((frame, index) => [
                    `SPIKE ${index + 1} ${frame.gapMs}ms`,
                    ...(frame.phases.length ? frame.phases.slice(0, 3).map(phase => `  ${phase}`) : ['  no timed JS phase · inspect browser/network']),
                ]),
            ];
            for (const group of groups) {
                const entries = r.allPhaseTimings
                    .filter(phase => phase.name.startsWith(group))
                    .sort((a, b) => b.maxMs - a.maxMs);
                lines.push(`${group.toUpperCase()} ${entries.length} measured stages`);
                for (const phase of entries.slice(0, 5)) {
                    lines.push(`${phase.name} ${phase.avgMs}/${phase.maxMs}ms n=${phase.count}`);
                }
            }
            this.detailOverlay.textContent = lines.slice(0, 48).join('\n');
        }
    }
}

export const perfDiagnostics = new PerfDiagnostics();

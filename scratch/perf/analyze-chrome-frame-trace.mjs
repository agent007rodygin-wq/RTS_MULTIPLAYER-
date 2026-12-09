import fs from 'node:fs';

const path = process.argv[2];
if (!path) {
    console.error('Usage: node scratch/perf/analyze-chrome-frame-trace.mjs /tmp/trace.json');
    process.exit(2);
}

const { traceEvents } = JSON.parse(fs.readFileSync(path, 'utf8'));
const mainThread = traceEvents.find(event =>
    event.name === 'thread_name' && event.args?.name === 'CrRendererMain');
if (!mainThread) throw new Error('CrRendererMain thread not found in trace');

const names = [
    'ProxyMain::BeginMainFrame',
    'WebFrameWidgetImpl::BeginMainFrame',
    'FrameRequestCallbackCollection::ExecuteFrameCallbacks',
    'Commit',
    'LayerTreeHost::DoUpdateLayers',
    'Canvas2DResourceProvider::ProduceCanvasResource',
    'LocalFrameView::RunPaintLifecyclePhase',
    'Decode Image',
];
const events = new Map(names.map(name => [name, { count: 0, totalMs: 0, maxMs: 0 }]));
for (const event of traceEvents) {
    if (event.pid !== mainThread.pid || event.tid !== mainThread.tid || event.ph !== 'X' || !event.dur) continue;
    const row = events.get(event.name);
    if (!row) continue;
    const milliseconds = event.dur / 1000;
    row.count++;
    row.totalMs += milliseconds;
    row.maxMs = Math.max(row.maxMs, milliseconds);
}

console.log(JSON.stringify({
    trace: path,
    rendererPid: mainThread.pid,
    events: Object.fromEntries([...events].map(([name, row]) => [name, {
        count: row.count,
        averageMs: row.count ? +(row.totalMs / row.count).toFixed(2) : 0,
        maxMs: +row.maxMs.toFixed(2),
        totalMs: +row.totalMs.toFixed(1),
    }])),
}, null, 2));

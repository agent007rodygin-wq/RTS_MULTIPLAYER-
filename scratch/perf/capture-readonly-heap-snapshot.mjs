import fs from 'node:fs';

const port = Number(process.env.PROFILE_CDP_PORT || 9342);
const output = process.argv[2];
if (!output) throw new Error('Usage: node scratch/perf/capture-readonly-heap-snapshot.mjs /tmp/heap.heapsnapshot');
const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
const tab = tabs.find(item => item.type === 'page' && item.url.startsWith('https://basingsecryptocity.duckdns.org/'));
if (!tab) throw new Error('Synthetic game tab not found');

const stream = fs.createWriteStream(output);
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let id = 0;
let bytes = 0;
const pending = new Map();
socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) {
        pending.get(message.id)?.(message);
        pending.delete(message.id);
    } else if (message.method === 'HeapProfiler.addHeapSnapshotChunk') {
        const chunk = message.params.chunk;
        bytes += Buffer.byteLength(chunk);
        stream.write(chunk);
    }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id;
    pending.set(requestId, response => response.error ? reject(Error(response.error.message)) : resolve(response.result));
    socket.send(JSON.stringify({ id: requestId, method, params }));
});
try {
    await send('HeapProfiler.enable');
    await send('HeapProfiler.collectGarbage');
    await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    await new Promise((resolve, reject) => stream.end(error => error ? reject(error) : resolve()));
    console.log(JSON.stringify({ output, bytes, tabId: tab.id }));
} finally {
    socket.close();
}

import fs from 'node:fs';

const path = process.argv[2];
const target = Number(process.argv[3]);
if (!path || !Number.isInteger(target)) throw new Error('Usage: node --max-old-space-size=4096 scratch/perf/trace-heap-retainer-path.mjs /tmp/heap.heapsnapshot NODE_INDEX');
const data = fs.readFileSync(path);
const nodeStart = data.indexOf('"nodes":[');
const edgeStart = data.indexOf('"edges":[');
const stringStart = data.indexOf('"strings":[');
const nodeEnd = data.lastIndexOf(93, edgeStart) + 1;
const snapshot = JSON.parse(data.subarray(0, nodeStart).toString('utf8') + '"nodes":[]}').snapshot;
const nodes = JSON.parse(data.subarray(nodeStart + '"nodes":'.length, nodeEnd).toString('utf8'));
const strings = JSON.parse(data.subarray(stringStart + '"strings":'.length, data.length - 1).toString('utf8'));
const nodeWidth = snapshot.meta.node_fields.length;
const nodeCount = snapshot.node_count;
const edgeCountAt = snapshot.meta.node_fields.indexOf('edge_count');
const nodeNameAt = snapshot.meta.node_fields.indexOf('name');
const nodeTypeAt = snapshot.meta.node_fields.indexOf('type');
const weakType = snapshot.meta.edge_types[0].indexOf('weak');
const propertyType = snapshot.meta.edge_types[0].indexOf('property');
const excludedProperties = new Set((process.env.HEAP_EXCLUDE_PROPERTY || '').split(',').filter(Boolean));

function eachEdge(callback) {
    let source = 0, remaining = nodes[edgeCountAt], part = 0, number = 0, type = 0, name = 0;
    const end = data.indexOf('"trace_function_infos":[', edgeStart);
    for (let offset = edgeStart + '"edges":['.length; offset < end; offset++) {
        const byte = data[offset];
        if (byte >= 48 && byte <= 57) { number = number * 10 + byte - 48; continue; }
        if (byte !== 44 && byte !== 93) continue;
        if (part === 0) type = number;
        if (part === 1) name = number;
        if (part === 2) {
            while (remaining === 0) { source++; remaining = nodes[source * nodeWidth + edgeCountAt]; }
            if (type !== weakType && !(type === propertyType && excludedProperties.has(strings[name]))) callback(source, number / nodeWidth, type, name);
            remaining--;
        }
        part = (part + 1) % 3;
        number = 0;
    }
}

const counts = new Uint32Array(nodeCount);
eachEdge((_source, destination) => { counts[destination]++; });
const offsets = new Uint32Array(nodeCount + 1);
for (let i = 0; i < nodeCount; i++) offsets[i + 1] = offsets[i] + counts[i];
const cursors = new Uint32Array(offsets.subarray(0, nodeCount));
const sources = new Uint32Array(offsets[nodeCount]);
eachEdge((source, destination) => { sources[cursors[destination]++] = source; });
const seen = new Uint8Array(nodeCount);
const next = new Uint32Array(nodeCount);
const queue = new Uint32Array(nodeCount);
let head = 0, tail = 0;
queue[tail++] = target; seen[target] = 1;
let root = -1;
while (head < tail) {
    const node = queue[head++];
    if (node === 0) { root = node; break; }
    for (let i = offsets[node]; i < offsets[node + 1]; i++) {
        const source = sources[i];
        if (seen[source]) continue;
        seen[source] = 1; next[source] = node; queue[tail++] = source;
    }
}
const pathNodes = [];
if (root >= 0) {
    for (let node = 0, depth = 0; depth < 30; node = next[node], depth++) {
        pathNodes.push({ node, type: snapshot.meta.node_types[0][nodes[node * nodeWidth + nodeTypeAt]], name: strings[nodes[node * nodeWidth + nodeNameAt]] });
        if (node === target) break;
    }
}
const pathPairs = new Map();
for (let i = 0; i + 1 < pathNodes.length; i++) pathPairs.set(`${pathNodes[i].node}:${pathNodes[i + 1].node}`, i);
eachEdge((source, destination, type, name) => {
    const index = pathPairs.get(`${source}:${destination}`);
    if (index === undefined) return;
    const edgeType = snapshot.meta.edge_types[0][type];
    pathNodes[index].edge = edgeType;
    pathNodes[index].edgeName = ['property','context','shortcut'].includes(edgeType) ? strings[name] : name;
});
console.log(JSON.stringify({ target, visitedNodes: tail, foundRoot: root >= 0, path: pathNodes }, null, 2));

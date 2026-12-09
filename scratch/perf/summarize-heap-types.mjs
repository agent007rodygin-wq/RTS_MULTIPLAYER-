import fs from 'node:fs';

const path = process.argv[2];
if (!path) throw new Error('Usage: node scratch/perf/summarize-heap-types.mjs /tmp/heap.heapsnapshot');
const data = fs.readFileSync(path);
const nodesAt = data.indexOf('"nodes":[');
const edgesAt = data.indexOf('"edges":[');
const stringsAt = data.indexOf('"strings":[');
const nodeEnd = data.lastIndexOf(93, edgesAt) + 1;
const meta = JSON.parse(data.subarray(0, nodesAt).toString('utf8') + '"nodes":[]}').snapshot.meta;
const nodes = JSON.parse(data.subarray(nodesAt + '"nodes":'.length, nodeEnd).toString('utf8'));
const strings = JSON.parse(data.subarray(stringsAt + '"strings":'.length, data.length - 1).toString('utf8'));
const width = meta.node_fields.length;
const nameAt = meta.node_fields.indexOf('name');
const sizeAt = meta.node_fields.indexOf('self_size');
const typeAt = meta.node_fields.indexOf('type');
const totals = new Map();
for (let offset = 0; offset < nodes.length; offset += width) {
    const type = meta.node_types[0][nodes[offset + typeAt]];
    const name = strings[nodes[offset + nameAt]];
    const key = `${type}|${name}`;
    const entry = totals.get(key) || { type, name, count: 0, bytes: 0 };
    entry.count++;
    entry.bytes += nodes[offset + sizeAt];
    totals.set(key, entry);
}
console.log(JSON.stringify({ path, nodeCount: nodes.length / width,
    top: [...totals.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 40).map(x => ({
        ...x, mb: +(x.bytes / 1048576).toFixed(2),
    })),
}, null, 2));

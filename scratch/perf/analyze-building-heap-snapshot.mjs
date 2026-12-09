import fs from 'node:fs';

const path = process.argv[2];
if (!path) throw new Error('Usage: node --max-old-space-size=4096 scratch/perf/analyze-building-heap-snapshot.mjs /tmp/heap.heapsnapshot');
const data = fs.readFileSync(path);
const nodesAt = data.indexOf('"nodes":[');
const edgesAt = data.indexOf('"edges":[');
const stringsAt = data.indexOf('"strings":[');
const nodeEnd = data.lastIndexOf(93, edgesAt) + 1;
const edgeEnd = data.lastIndexOf(93, data.indexOf('"trace_function_infos":[')) + 1;
const metadata = JSON.parse(data.subarray(0, nodesAt).toString('utf8') + '"nodes":[]}').snapshot.meta;
const nodes = JSON.parse(data.subarray(nodesAt + '"nodes":'.length, nodeEnd).toString('utf8'));
const strings = JSON.parse(data.subarray(stringsAt + '"strings":'.length, data.length - 1).toString('utf8'));
const nodeWidth = metadata.node_fields.length;
const nodeCount = nodes.length / nodeWidth;
const propertyType = metadata.edge_types[0].indexOf('property');
const buildingIdName = strings.indexOf('buildingId');
const zoneIdName = strings.indexOf('zoneId');
const nodeNameAt = metadata.node_fields.indexOf('name');
const nodeTypeAt = metadata.node_fields.indexOf('type');
const nodeSizeAt = metadata.node_fields.indexOf('self_size');
const edgeCountAt = metadata.node_fields.indexOf('edge_count');
const nodeTypes = metadata.node_types[0];
const forEachEdge = callback => {
    let node = 0;
    let remaining = nodes[edgeCountAt];
    let value = 0;
    let part = 0;
    let type = 0;
    let name = 0;
    for (let pos = edgesAt + '"edges":['.length; pos < edgeEnd; pos++) {
        const byte = data[pos];
        if (byte >= 48 && byte <= 57) {
            value = value * 10 + byte - 48;
            continue;
        }
        if (byte !== 44 && byte !== 93) continue;
        if (part === 0) type = value;
        else if (part === 1) name = value;
        else {
            while (remaining === 0) {
                node++;
                remaining = nodes[node * nodeWidth + edgeCountAt];
            }
            callback(node, type, name, value);
            remaining--;
        }
        part = (part + 1) % 3;
        value = 0;
    }
};
const flags = new Uint8Array(nodeCount);
forEachEdge((node, type, name) => {
    if (type !== propertyType) return;
    if (name === buildingIdName) flags[node] |= 1;
    if (name === zoneIdName) flags[node] |= 2;
});
let buildingObjects = 0;
let buildingBytes = 0;
let zonedBuildingObjects = 0;
for (let node = 0; node < nodeCount; node++) {
    if (!(flags[node] & 1)) continue;
    buildingObjects++;
    buildingBytes += nodes[node * nodeWidth + nodeSizeAt];
    if (flags[node] & 2) zonedBuildingObjects++;
}
const parents = new Map();
const arraysWithBuildings = new Map();
forEachEdge((node, type, _name, target) => {
    if (!(flags[target / nodeWidth] & 1)) return;
    const parentName = strings[nodes[node * nodeWidth + nodeNameAt]];
    const parentType = nodeTypes[nodes[node * nodeWidth + nodeTypeAt]];
    const key = `${parentType}|${parentName}|${metadata.edge_types[0][type]}`;
    parents.set(key, (parents.get(key) || 0) + 1);
    if (parentType === 'object' && parentName === 'Array') {
        arraysWithBuildings.set(node, (arraysWithBuildings.get(node) || 0) + 1);
    }
});
const largestArrays = [...arraysWithBuildings].sort((a, b) => b[1] - a[1]).slice(0, 20);
const firstTwoArrayNodes = largestArrays.slice(0, 2).map(([node]) => node);
const firstTwoArrayRefs = new Map(firstTwoArrayNodes.map(node => [node, new Set()]));
forEachEdge((node, _type, _name, target) => {
    const refs = firstTwoArrayRefs.get(node);
    if (refs && (flags[target / nodeWidth] & 1)) refs.add(target / nodeWidth);
});
const firstTwoArrayOverlap = firstTwoArrayNodes.length === 2
    ? [...firstTwoArrayRefs.get(firstTwoArrayNodes[0])].filter(node => firstTwoArrayRefs.get(firstTwoArrayNodes[1]).has(node)).length
    : 0;
const largeBuildingArrays = [...arraysWithBuildings.values()].filter(count => count >= 10000);
const largeArrayNodes = new Set([...arraysWithBuildings].filter(([, count]) => count >= 10000).map(([node]) => node));
const selectedArrays = new Set(largestArrays.map(([node]) => node));
const owners = new Map();
const largeArrayOwners = new Map();
const firstArrayOwners = new Set();
forEachEdge((node, type, name, destination) => {
    const target = destination / nodeWidth;
    if (largeArrayNodes.has(target)) {
        const ownerName = strings[nodes[node * nodeWidth + nodeNameAt]];
        const ownerType = nodeTypes[nodes[node * nodeWidth + nodeTypeAt]];
        const kind = metadata.edge_types[0][type];
        const label = kind === 'property' || kind === 'context' ? strings[name] : kind;
        const key = `${ownerType}|${ownerName}|${label}`;
        largeArrayOwners.set(key, (largeArrayOwners.get(key) || 0) + 1);
    }
    if (!selectedArrays.has(target)) return;
    const parentName = strings[nodes[node * nodeWidth + nodeNameAt]];
    const parentType = nodeTypes[nodes[node * nodeWidth + nodeTypeAt]];
    const edgeType = metadata.edge_types[0][type];
    const label = edgeType === 'property' || edgeType === 'context' ? strings[name] : edgeType;
    const key = `${target}|${parentType}|${parentName}|${label}`;
    owners.set(key, (owners.get(key) || 0) + 1);
    if (target === largestArrays[0]?.[0]) firstArrayOwners.add(node);
});
const ownerRetainers = new Map();
const secondLevelOwners = new Set();
forEachEdge((node, type, name, destination) => {
    const target = destination / nodeWidth;
    if (!firstArrayOwners.has(target)) return;
    const parentName = strings[nodes[node * nodeWidth + nodeNameAt]];
    const parentType = nodeTypes[nodes[node * nodeWidth + nodeTypeAt]];
    const edgeType = metadata.edge_types[0][type];
    const label = edgeType === 'property' || edgeType === 'context' ? strings[name] : edgeType;
    const key = `${target}|${parentType}|${parentName}|${label}`;
    ownerRetainers.set(key, (ownerRetainers.get(key) || 0) + 1);
    if (nodeTypes[nodes[target * nodeWidth + nodeTypeAt]] === 'object' &&
        strings[nodes[target * nodeWidth + nodeNameAt]].startsWith('system / Context')) secondLevelOwners.add(node);
});
const thirdLevelRetainers = new Map();
forEachEdge((node, type, name, destination) => {
    const target = destination / nodeWidth;
    if (!secondLevelOwners.has(target)) return;
    const parentName = strings[nodes[node * nodeWidth + nodeNameAt]];
    const parentType = nodeTypes[nodes[node * nodeWidth + nodeTypeAt]];
    const targetName = strings[nodes[target * nodeWidth + nodeNameAt]];
    const edgeType = metadata.edge_types[0][type];
    const label = edgeType === 'property' || edgeType === 'context' ? strings[name] : edgeType;
    const key = `${targetName}<-${parentType}|${parentName}|${label}`;
    thirdLevelRetainers.set(key, (thirdLevelRetainers.get(key) || 0) + 1);
});
console.log(JSON.stringify({ path, nodeCount, buildingObjects, zonedBuildingObjects,
    firstTwoArrayOverlap,
    buildingShallowMB: +(buildingBytes / 1048576).toFixed(2),
    incoming: [...parents].sort((a, b) => b[1] - a[1]).slice(0, 30),
    buildingArrayCount: arraysWithBuildings.size,
    largeBuildingArrayCount: largeBuildingArrays.length,
    largeBuildingArrayReferences: largeBuildingArrays.reduce((total, count) => total + count, 0),
    largeArrayOwners: [...largeArrayOwners].sort((a, b) => b[1] - a[1]).slice(0, 20),
    largestArrays: largestArrays.map(([node, count]) => ({ node, buildingReferences: count,
        ownerEdges: [...owners].filter(([key]) => key.startsWith(`${node}|`)).map(([key, count]) => ({ path: key.slice(String(node).length + 1), count })) })),
    firstArrayOwnerRetainers: [...ownerRetainers].sort((a, b) => b[1] - a[1]).slice(0, 40),
    thirdLevelRetainers: [...thirdLevelRetainers].sort((a, b) => b[1] - a[1]).slice(0, 50),
}, null, 2));

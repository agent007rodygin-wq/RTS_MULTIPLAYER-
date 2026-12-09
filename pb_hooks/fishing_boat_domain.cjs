const catalog = require('./fishing_boat_catalog.cjs');
const automaticFish = 'ordinary';
const prices = new Map([[automaticFish,35], ...catalog.map(fish => [fish.id,fish.price])]);
const boatRules = Object.freeze({
    price:1000000, upgradePrice:300000, shipyardUpgradePrice:1500000,
    capacity:30, health:3000, fleetSize:[3,5], autoCooldownMs:40000, manualCooldownMs:25000,
});
const directions = [[0,-1],[1,0],[0,1],[-1,0]];
const key = (x,y) => x+','+y;
const cellKey = cell => key(cell.x,cell.y);

function neighbors(position,tiles) {
    const cells = [];
    for (const [dx,dy] of directions) {
        const cell = tiles.get(key(position.x+dx,position.y+dy));
        if (cell) cells.push(cell);
    }
    return cells;
}

function search(origin,tiles,stop) {
    const queue = [origin];
    const parent = new Map([[cellKey(origin),null]]);
    for (let i=0;i<queue.length;i++) {
        const cell = queue[i];
        if (stop && stop(cell)) return {queue,parent,found:cell};
        for (const next of neighbors(cell,tiles)) {
            const nextKey = cellKey(next);
            if (parent.has(nextKey)) continue;
            queue.push(next);
            parent.set(nextKey,cell);
        }
    }
    return {queue,parent,found:null};
}

function routeTo(parent,current) {
    const path = [];
    for (let cell=current;cell;cell=parent.get(cellKey(cell))) path.push(cell);
    return path.reverse();
}

function mapConnectedRiver(waterTiles,shipyard) {
    const water = new Map(waterTiles.map(tile=>[cellKey(tile),{x:tile.x,y:tile.y}]));
    const docks = neighbors(shipyard,water);
    const tiles = new Map();
    for (const dock of docks) {
        if (tiles.has(cellKey(dock))) continue;
        for (const cell of search(dock,water).queue) tiles.set(cellKey(cell),cell);
    }
    return {tiles,docks};
}

function mapRiverFromPosition(waterTiles,position) {
    const water = new Map(waterTiles.map(tile=>[cellKey(tile),tile]));
    const origin = water.get(cellKey(position));
    const connected = origin ? search(origin,water).queue : [];
    return {tiles:new Map(connected.map(cell=>[cellKey(cell),cell])),docks:[]};
}

function docksOnRiver(river,shipyard) {
    return neighbors(shipyard,river.tiles);
}

function findDock(river) {
    return river.docks[0] || null;
}

function chooseFishingPath(river,position,random) {
    const origin = river.tiles.get(cellKey(position));
    if (!origin) return null;
    const {queue,parent} = search(origin,river.tiles);
    const first = Math.floor(queue.length*.55);
    const index = first+Math.floor(random()*(queue.length-first));
    return routeTo(parent,queue[index]);
}

function planReturn(river,position) {
    const origin = river.tiles.get(cellKey(position));
    if (!origin) return null;
    const docks = new Set(river.docks.map(cellKey));
    const {parent,found} = search(origin,river.tiles,cell=>docks.has(cellKey(cell)));
    return found ? routeTo(parent,found) : null;
}

function rollManualCatch(strength,random) {
    const spot = Math.max(0,Math.min(1,strength));
    if (random() >= .35+spot*.48) return null;
    const roll = random();
    const tier = roll > 1-spot*.035 ? 4 :
        roll > .95-spot*.10 ? 3 : roll > .80-spot*.19 ? 2 : roll > .55-spot*.23 ? 1 : 0;
    const choices = catalog.filter(fish=>fish.tier===tier);
    return choices[Math.floor(random()*choices.length)].id;
}

function holdCount(cargo) {
    return Object.values(cargo).reduce((total,count)=>total+count,0);
}

function catchFish(cargo,capacity,fish) {
    if (!prices.has(fish) || holdCount(cargo)>=capacity) return null;
    return {...cargo,[fish]:(cargo[fish] || 0)+1};
}

function saleValue(cargo) {
    let gold = 0;
    for (const [fish,count] of Object.entries(cargo)) {
        if (!prices.has(fish) || !Number.isSafeInteger(count) || count<0) throw new Error('INVALID_FISHING_CARGO');
        gold+=prices.get(fish)*count;
    }
    if (!Number.isSafeInteger(gold)) throw new Error('INVALID_FISHING_CARGO');
    return gold;
}

module.exports = {catalog,automaticFish,boatRules,findDock,mapConnectedRiver,mapRiverFromPosition,docksOnRiver,chooseFishingPath,planReturn,rollManualCatch,holdCount,catchFish,saleValue};

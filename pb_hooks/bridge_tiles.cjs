var ROAD_IDS = require('./owned_monster_tile_utils.js').ROAD_IDS;

function axis(id) {
    return [500091, 500093, 500095, 500097, 5000826, 5000828].indexOf(Number(id)) >= 0 ? 'y' : [500092, 500094, 500096, 500098, 5000827, 5000829].indexOf(Number(id)) >= 0 ? 'x' : '';
}

function railBridge(id) {
    return [5000826, 5000827, 5000828, 5000829].indexOf(Number(id)) >= 0;
}

function crossing(id) {
    return [500093, 500094, 500097, 500098].indexOf(Number(id)) >= 0;
}

function pavedConnector(id) {
    return [500095, 500096, 500097, 500098].indexOf(Number(id)) >= 0;
}

function pavement(id) {
    id = Number(id);
    return id === 50006 || id === 500061 || id === 50007 ||
        (id >= 500072 && id <= 500079) || (id >= 5000720 && id <= 5000725);
}

function rail(id) {
    id = Number(id);
    return id === 50008 || (id >= 500081 && id <= 500089) || (id >= 5000810 && id <= 5000825);
}

function base(id, baseId) {
    baseId = Number(baseId);
    return crossing(id)
        ? rail(baseId) && (baseId < 5000811 || (baseId >= 5000819 && baseId <= 5000822))
        : river(baseId);
}

function river(id) {
    return Number(id) === 50004 || Number(id) === 500040;
}

function road(id) {
    id = Number(id);
    return ROAD_IDS.indexOf(id) >= 0 && id !== 50008 &&
        !(id >= 500081 && id <= 500089) && !(id >= 5000810 && id <= 5000825);
}

function at(app, x, y) {
    return app.findRecordsByFilter('buildings', 'x = {:x} && y = {:y}', '', 0, 0, {x:x, y:y});
}

function ready(record, dataOf) {
    var data = dataOf(record);
    var hp = Number(record.get('maxHp')) > 0 ? record.get('hp') : data.hp;
    return (hp == null || Number(hp) > 0) && !record.get('isConstructing') && !record.get('isDestroying') &&
        !data.isConstructing && !data.isDestroying;
}

function canPlace(app, id, x, y, center, dataOf) {
    var dx = axis(id) === 'x' ? 1 : 0;
    var dy = axis(id) === 'y' ? 1 : 0;
    function hasRoad(records) {
        var validSurface = pavedConnector(id) ? pavement : road;
        return records.some(function(row) { return validSurface(row.get('buildingId')) && ready(row, dataOf); });
    }
    if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
    if (railBridge(id)) {
        var domain = require('./railway_domain.cjs');
        function hasRailFacing(records, bit) {
            return records.some(function(row) {
                var type = row.get('buildingId');
                var ports = domain.fixedRailPorts(type);
                return rail(type) && ready(row, dataOf) && (ports == null || Boolean(ports & bit));
            });
        }
        return center.some(function(row) { return river(row.get('buildingId')) && ready(row, dataOf); }) &&
            hasRailFacing(at(app,x-dx,y-dy), dx ? 2 : 4) &&
            hasRailFacing(at(app,x+dx,y+dy), dx ? 8 : 1);
    }
    if (crossing(id)) {
        function hasRail(rows) {
            return rows.some(function(row) { return rail(row.get('buildingId')) && ready(row, dataOf); });
        }
        if (!hasRail(at(app,x-dy,y-dx)) || !hasRail(at(app,x+dy,y+dx))) return false;
        if (hasRail(at(app,x-dx,y-dy)) || hasRail(at(app,x+dx,y+dy))) return false;
    }
    return center.some(function(row) { return base(id, row.get('buildingId')) && ready(row, dataOf); }) &&
        hasRoad(at(app, x-dx, y-dy)) && hasRoad(at(app, x+dx, y+dy));
}

function edge(id, x, y, oldX, oldY) {
    if (axis(id) === 'x') return y === oldY && (Math.abs(x-oldX) === 1 || Math.abs(x-oldX) === 999);
    return x === oldX && (Math.abs(y-oldY) === 1 || Math.abs(y-oldY) === 999);
}

function openBridge(records, dataOf) {
    return records.find(function(row) { return axis(row.get('buildingId')) && !crossing(row.get('buildingId')) && !railBridge(row.get('buildingId')) && ready(row, dataOf); });
}

function monsterPolicy(app, record, original, center, dataOf) {
    var id = Number(record.get('buildingId'));
    var owner = String(record.get('ownerId') || '');
    if (id < 70001 || id > 70012 || !owner || ['0','-1','monster'].indexOf(owner) >= 0 || !original) return {};
    var x = Number(record.get('x')), y = Number(record.get('y'));
    var oldX = Number(original.get('x')), oldY = Number(original.get('y'));
    var enabled = dataOf(original).monsterWalkBridges === true;
    var source = openBridge(at(app, oldX, oldY), dataOf);
    if (source && !edge(source.get('buildingId'),x,y,oldX,oldY)) return {badExit:true};
    var destination = openBridge(center,dataOf);
    var crossing = enabled && destination && edge(destination.get('buildingId'),x,y,oldX,oldY) &&
        center.some(function(row) { return river(row.get('buildingId')) && ready(row,dataOf); });
    if (crossing || source) return {crossing:crossing, bank:Boolean(source)};
    if (!enabled || !center.some(function(row) { return road(row.get('buildingId')); })) return {};
    var ports = [{x:x-1,y:y},{x:x+1,y:y},{x:x,y:y-1},{x:x,y:y+1}];
    var bank = ports.some(function(port) {
        var bridge = openBridge(at(app,port.x,port.y),dataOf);
        return Boolean(bridge && edge(bridge.get('buildingId'),x,y,port.x,port.y));
    });
    return {bank:bank};
}

module.exports={axis:axis,railBridge:railBridge,river:river,rail:rail,base:base,crossing:crossing,pavedConnector:pavedConnector,road:road,canPlace:canPlace,monsterPolicy:monsterPolicy};

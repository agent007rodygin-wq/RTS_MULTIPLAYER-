var ROAD_IDS = require('./owned_monster_tile_utils.js').ROAD_IDS;

function axis(id) {
    return [500091, 500093, 500095, 500097, 500099, 500101, 5000826, 5000828, 5000830].indexOf(Number(id)) >= 0 ? 'y'
        : [500092, 500094, 500096, 500098, 500100, 500102, 5000827, 5000829, 5000831].indexOf(Number(id)) >= 0 ? 'x' : '';
}

function railBridge(id) {
    return [5000826, 5000827, 5000828, 5000829, 5000830, 5000831].indexOf(Number(id)) >= 0;
}

function crossing(id) {
    return [500093, 500094, 500097, 500098, 500101, 500102].indexOf(Number(id)) >= 0;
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
        ? (rail(baseId) && (baseId < 5000811 || (baseId >= 5000819 && baseId <= 5000822))) ||
            (pavedConnector(id) ? pavement(baseId) : road(baseId))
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
    var wx = ((x % 1000) + 1000) % 1000;
    var wy = ((y % 1000) + 1000) % 1000;
    return app.findRecordsByFilter('buildings', 'x = {:x} && y = {:y}', '', 0, 0, {x:wx, y:wy});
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
        return records.some(function(row) {
            var type = row.get('buildingId');
            var roadBridge = axis(type) === axis(id) && !crossing(type) && !railBridge(type) &&
                (!pavedConnector(id) || pavedConnector(type));
            return (validSurface(type) || roadBridge) && ready(row, dataOf);
        });
    }
    if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
    if (railBridge(id)) {
        return center.some(function(row) { return river(row.get('buildingId')) && ready(row, dataOf); });
    }
    if (crossing(id)) {
        function hasRail(rows, direction) {
            return rows.some(function(row) {
                var type = row.get('buildingId');
                return (rail(type) || (railBridge(type) && axis(type) === direction)) && ready(row, dataOf);
            });
        }
        var railDirection = dx ? 'y' : 'x';
        if (!hasRail(at(app,x-dy,y-dx), railDirection) || !hasRail(at(app,x+dy,y+dx), railDirection)) return false;
        if (hasRail(at(app,x-dx,y-dy), axis(id)) || hasRail(at(app,x+dx,y+dy), axis(id))) return false;
    }
    return center.some(function(row) { return base(id, row.get('buildingId')) && ready(row, dataOf); }) &&
        (crossing(id) ? hasRoad(at(app, x-dx, y-dy)) && hasRoad(at(app, x+dx, y+dy)) : true);
}

function edge(id, x, y, oldX, oldY) {
    if (axis(id) === 'x') return y === oldY && (Math.abs(x-oldX) === 1 || Math.abs(x-oldX) === 999);
    return x === oldX && (Math.abs(y-oldY) === 1 || Math.abs(y-oldY) === 999);
}

function openBridge(records, dataOf) {
    return records.find(function(row) { return axis(row.get('buildingId')) && !crossing(row.get('buildingId')) && !railBridge(row.get('buildingId')) && ready(row, dataOf); });
}

function completeMonsterSpan(app, bridge, dataOf) {
    var x=Number(bridge.get('x')), y=Number(bridge.get('y'));
    var direction=axis(bridge.get('buildingId'));
    var dx=direction==='x'?1:0,dy=direction==='y'?1:0;
    for(var sign=-1;sign<=1;sign+=2) {
        var ended=false;
        for(var n=1;n<=1000;n++) {
            var rows=at(app,x+dx*n*sign,y+dy*n*sign);
            if(rows.some(function(row){return axis(row.get('buildingId'))===direction &&
                Math.floor((Number(row.get('buildingId'))-500091)/2)===
                Math.floor((Number(bridge.get('buildingId'))-500091)/2) &&
                !crossing(row.get('buildingId')) && !railBridge(row.get('buildingId')) && ready(row,dataOf);})) continue;
            ended=rows.some(function(row){return road(row.get('buildingId')) && ready(row,dataOf);});
            break;
        }
        if(!ended)return false;
    }
    return true;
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
    var crossing = enabled && destination && completeMonsterSpan(app,destination,dataOf) && edge(destination.get('buildingId'),x,y,oldX,oldY) &&
        center.some(function(row) { return river(row.get('buildingId')) && ready(row,dataOf); });
    if (crossing || source) return {crossing:crossing, bank:Boolean(source && completeMonsterSpan(app,source,dataOf))};
    if (!enabled || !center.some(function(row) { return road(row.get('buildingId')); })) return {};
    var ports = [{x:x-1,y:y},{x:x+1,y:y},{x:x,y:y-1},{x:x,y:y+1}];
    var bank = ports.some(function(port) {
        var bridge = openBridge(at(app,port.x,port.y),dataOf);
        return Boolean(bridge && completeMonsterSpan(app,bridge,dataOf) && edge(bridge.get('buildingId'),x,y,port.x,port.y));
    });
    return {bank:bank};
}

module.exports={axis:axis,railBridge:railBridge,river:river,rail:rail,base:base,crossing:crossing,pavedConnector:pavedConnector,road:road,canPlace:canPlace,monsterPolicy:monsterPolicy};

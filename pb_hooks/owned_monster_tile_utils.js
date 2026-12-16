// Mirrored road identities are contract-tested against the client movement helper.
var ROAD_IDS = [50001, 50009, 500012, 500013, 500014, 500015, 500016, 500017, 500018, 500019, 5000120, 5000121, 5000122, 5000123, 5000124, 5000125, 50006, 500061, 50007, 500072, 500073, 500074, 500075, 500076, 500077, 500078, 500079, 5000720, 5000721, 5000722, 5000723, 5000724, 5000725, 50008, 500081, 500082, 500083, 500084, 500085, 500086, 500087, 500088, 500089, 5000810, 5000811, 5000812, 5000813, 5000814, 5000815, 5000816, 5000817, 5000818, 5000819, 5000820, 5000821, 5000822, 5000823, 5000824, 5000825];
function mobile(id) { id=Number(id);return Number.isInteger(id)&&id>=70001&&id<=70012; }
function canShareOccupiedTile(id,owner,otherId,otherOwner,isMove) {
    id=Number(id);otherId=Number(otherId);owner=String(owner||'');
    if(!mobile(id)||!owner||['0','-1','monster'].indexOf(owner)>=0||owner!==String(otherOwner||''))return false;
    if(ROAD_IDS.indexOf(otherId)>=0)return Boolean(isMove || (id>=70007&&id<=70012));
    return Boolean(isMove&&mobile(otherId));
}
module.exports={ROAD_IDS:ROAD_IDS,canShareOccupiedTile:canShareOccupiedTile};

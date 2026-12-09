var IDS = [7980051, 7980052, 7980053, 7980054];
var ID_FILTER = IDS.map(function (id) { return 'buildingId = "' + id + '"'; }).join(' || ');

function footprint(id) {
  var turn = IDS.indexOf(Number(id));
  if (turn === -1) return null;
  return {width: turn % 2 ? 5 : 12, height: turn % 2 ? 12 : 5};
}

function guard(app, record, parseRecordData) {
  var airport = footprint(record.get("buildingId"));
  var x = Number(record.get("x")), y = Number(record.get("y"));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  var width = airport ? airport.width : 1;
  var height = airport ? airport.height : 1;
  var right = x + width - 1, bottom = y + height - 1;
  if (airport && (!Number.isInteger(x) || !Number.isInteger(y) ||
    x < 0 || y < 0 || right >= 1000 || bottom >= 1000 ||
    Math.floor(x / 200) !== Math.floor(right / 200) || Math.floor(y / 200) !== Math.floor(bottom / 200))) {
    throw new BadRequestError("Аэропорт должен целиком помещаться в одном секторе.");
  }

  var area = "x >= {:left} && x <= {:right} && y >= {:top} && y <= {:bottom}";
  var params = {left: x - 11, right: right, top: y - 11, bottom: bottom};
  var candidates = app.findRecordsByFilter("buildings", area + (airport ? "" : " && (" + ID_FILTER + ")"),
    "", 0, 0, params);
  for (var i = 0; i < candidates.length; i++) {
    var other = candidates[i];
    if (other.id === record.id) continue;
    var otherX = Number(other.get("x")), otherY = Number(other.get("y"));
    var otherFootprint = footprint(other.get("buildingId"));
    if (otherX + (otherFootprint ? otherFootprint.width : 1) <= x ||
        otherY + (otherFootprint ? otherFootprint.height : 1) <= y) continue;
    var data = parseRecordData(other);
    var hp = data.hp != null ? Number(data.hp) : Number(other.get("hp"));
    // A missing HP field is read as zero by some PocketBase collections.
    if (data.hp != null && hp <= 0) continue;
    if (data.hp == null && hp === 0 && other.get("hp") === 0 && Number(other.get("maxHp")) > 0) continue;
    throw new BadRequestError("Участок аэропорта пересекается с другой постройкой.");
  }
  if (!airport) return;
  var resources = app.findRecordsByFilter("map_resources", area, "", 0, 0,
    {left: x, right: right, top: y, bottom: bottom});
  for (var j = 0; j < resources.length; j++) {
    var resource = resources[j], resourceData = parseRecordData(resource);
    var resourceType = resourceData.type || resource.get("type");
    var resourceHp = resourceData.hp != null ? resourceData.hp : resource.get("hp");
    if (resourceType === "tree" && Number(resourceHp) === 0 && (resourceData.hp != null || Number(resource.get("maxHp")) > 0)) continue;
    throw new BadRequestError("Участок аэропорта занят ресурсом.");
  }
}

module.exports = {footprint: footprint, guard: guard};

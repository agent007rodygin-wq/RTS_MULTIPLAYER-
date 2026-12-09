routerAdd('POST', '/api/basingse/building/unload', function(e) {
  var result = require(__hooks + '/building_unload_utils.js').unload(
    $app, e.auth, (e.requestInfo().body || {}).buildingId,
    require(__hooks + '/building_unload_catalog.js')
  );
  return e.json(result.status, result.body);
}, $apis.requireAuth('users'));

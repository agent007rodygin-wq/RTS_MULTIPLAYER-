routerAdd('POST', '/api/basingse/energy-regenerate', function(e) {
    var result = require(__hooks + '/energy_regen_utils.js').regenerateEnergy($app, e.auth.id);
    return e.json(200, result);
}, $apis.requireAuth('users'));

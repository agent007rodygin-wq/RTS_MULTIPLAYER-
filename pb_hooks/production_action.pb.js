routerAdd('POST', '/api/basingse/production-action', function (e) {
    var request = e.requestInfo().body || {};
    var utils = require(__hooks + '/production_action_utils.cjs');
    var garden = require(__hooks + '/garden_theft_utils.cjs');
    var result;
    var startedAt = Date.now();
    var transactionAt;
    var transactionWorkMs;
    var actionName = request.action === 'start' || request.action === 'collect' ? request.action : null;

    try {
        e.app.runInTransaction(function (tx) {
            transactionAt = Date.now();
            var player = tx.findRecordById('users', e.auth.id);
            result = utils.action(tx, player, garden.data(player), request, transactionAt, Math.random, __hooks);
            transactionWorkMs = Date.now() - transactionAt;
        });
    } finally {
        var finishedAt = Date.now();
        if (actionName && (finishedAt - startedAt >= 250 || !result)) {
            console.log('[ProductionActionTiming] ' + JSON.stringify({
                action: actionName,
                confirmed: Boolean(result && result.building),
                totalMs: finishedAt - startedAt,
                transactionWaitMs: transactionAt === undefined ? null : transactionAt - startedAt,
                transactionWorkMs: transactionWorkMs === undefined ? null : transactionWorkMs,
            }));
        }
    }

    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(2048));

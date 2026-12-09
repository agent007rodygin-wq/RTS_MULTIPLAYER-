routerAdd('POST', '/api/basingse/garden-action', function (e) {
    var request = e.requestInfo().body || {};
    var garden = require(__hooks + '/garden_theft_utils.cjs');
    var result;
    var startedAt = Date.now();
    var transactionAt;
    var transactionWorkMs;
    var profile = {};
    var traceId = typeof request.traceId === 'string' && /^[0-9a-f-]{36}$/.test(request.traceId) ? request.traceId : undefined;
    var action = request.action === 'start' || request.action === 'collect' ? request.action : null;
    try {
        e.app.runInTransaction(function (tx) {
            transactionAt = Date.now();
            var player = tx.findRecordById('users',e.auth.id);
            result = garden.action(tx,player,garden.data(player),request,transactionAt,Math.random,__hooks,profile);
            transactionWorkMs = Date.now() - transactionAt;
        });
    } finally {
        var finishedAt = Date.now();
        if (action && (finishedAt - startedAt >= 250 || !result)) {
            console.log('[GardenActionTiming] ' + JSON.stringify({
                action: action,
                traceId: traceId,
                confirmed: Boolean(result && result.building),
                totalMs: finishedAt - startedAt,
                transactionWaitMs: transactionAt === undefined ? null : transactionAt - startedAt,
                transactionWorkMs: transactionWorkMs === undefined ? null : transactionWorkMs,
                phases: profile
            }));
        }
    }
    return e.json(200,result);
}, $apis.requireAuth('users'), $apis.bodyLimit(2048));

// Keep the dedicated harvest transaction authoritative when an older client is still open.
onRecordUpdateRequest(function (e) {
    var body = e.requestInfo().body || {};
    var domain = require(__hooks + '/garden_stage_rules.cjs');
    var timerPolicy = require(__hooks + '/garden_timer_policy.cjs');
    var incomingId = Number(e.record.get('buildingId'));
    if (!domain.isSupportedGarden(incomingId) && body.buildingId === undefined) return e.next();
    var original = e.app;
    try {
        return original.runInTransaction(function (tx) {
            e.app = tx;
            var current = tx.findRecordById('buildings', e.record.id);
            var currentId = Number(current.get('buildingId'));
            if (!domain.isSupportedGarden(currentId)) return e.next();
            var before = JSON.parse(current.getString('data') || '{}') || {};
            var after = JSON.parse(e.record.getString('data') || '{}') || {};
            var changingStage = incomingId !== currentId;
            var currentWorkState = current.get('workState') || before.workState;
            var finalGarden = domain.FINAL_GARDEN_STAGES.has(currentId);
            var lateConstructionCompletion = !changingStage &&
                body.isConstructing === false && body.workState === 'idle' &&
                !current.get('isConstructing') && currentWorkState === 'working';
            if (body.workState === 'finished' && body.workState !== currentWorkState) {
                var activeDeadline = Number(current.get('workEndTime') || before.workEndTime);
                var requestedDeadline = body._workCompletionDeadline === undefined
                    ? activeDeadline
                    : Number(body._workCompletionDeadline);
                var deadlineMatches = Number.isSafeInteger(activeDeadline) && activeDeadline > 0 &&
                    requestedDeadline === activeDeadline && activeDeadline <= Date.now();
                var isOwnerCompletion = e.auth && String(e.auth.id) === current.getString('ownerId');
                if (!deadlineMatches || !isOwnerCompletion ||
                    (finalGarden && timerPolicy.finalGardenPhaseBlocksCompletion(before.gardenHarvestPhase))) {
                    throw new ApiError(409, 'GARDEN_TIMER_STALE');
                }
            }
            if (lateConstructionCompletion) {
                e.record.set('workState',currentWorkState);
                e.record.set('workEndTime',current.get('workEndTime'));
            }
            var legacyCompletion = false;
            if (finalGarden && changingStage) throw new ApiError(409, 'GARDEN_USE_ACTION');
            if (finalGarden && !lateConstructionCompletion && body.workState !== undefined &&
                body.workState !== currentWorkState && body._workCompletionDeadline === undefined) {
                var deadline = Number(current.get('workEndTime') || before.workEndTime);
                legacyCompletion = body.workState === 'finished' && currentWorkState === 'working' &&
                    e.auth && String(e.auth.id) === current.getString('ownerId') &&
                    Number.isSafeInteger(deadline) && deadline > 0 && deadline <= Date.now() &&
                    !before.gardenHarvestPhase;
                if (!legacyCompletion) throw new ApiError(409, 'GARDEN_USE_ACTION');
            }
            for (var key of ['gardenHarvestPhase','gardenWorkerId','gardenBlockedVisitors']) {
                if (!changingStage && before[key] !== undefined) after[key] = before[key];
                else delete after[key];
            }
            if (legacyCompletion) {
                after.workState = 'finished';
                delete after.workEndTime;
                delete after.gardenWorkerId;
                e.record.set('workEndTime', 0);
            } else if (!changingStage && body._workCompletionDeadline === undefined) {
                for (var field of ['workState','workEndTime']) {
                    if (!finalGarden && !lateConstructionCompletion && body[field] !== undefined) continue;
                    if (before[field] !== undefined) after[field] = before[field];
                    else delete after[field];
                }
            }
            e.record.set('data',after);
            return e.next();
        });
    } finally {
        e.app = original;
    }
}, 'buildings');

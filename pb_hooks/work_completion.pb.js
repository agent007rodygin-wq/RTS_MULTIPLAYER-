// Complete only the cycle the client actually observed.
onRecordUpdateRequest(function (e) {
    var body = e.requestInfo().body || {};
    if (body._workCompletionDeadline === undefined) return e.next();
    var deadline = Number(body._workCompletionDeadline);
    var original = e.app;
    var resetResponse;
    try {
        var result = original.runInTransaction(function (tx) {
            e.app = tx;
            var current = tx.findRecordById('buildings', e.record.id);
            if (!e.auth || String(current.get('ownerId')) !== String(e.auth.id)) {
                throw new ForbiddenError('WORK_COMPLETION_FORBIDDEN');
            }
            var garden = require(__hooks + '/garden_theft_utils.cjs');
            var values = garden.data(current);
            var incoming = garden.data(e.record);
            if (!Number.isSafeInteger(deadline) || deadline <= 0 || deadline > Date.now() ||
                garden.read(current,values,'workState') !== 'working' ||
                Number(garden.read(current,values,'workEndTime')) !== deadline ||
                (body.workState || garden.read(e.record,incoming,'workState')) !== 'finished') {
                throw new ApiError(409, 'WORK_CYCLE_CHANGED');
            }
            if (values.gardenHarvestPhase === 'resetting') {
                // Save the authoritative reset directly. The generic request guard
                // rejects stage changes on final beds, including this internal one.
                if (!garden.completeReset(current, values)) throw new ApiError(409, 'WORK_CYCLE_CHANGED');
                tx.save(current);
                resetResponse = current.publicExport();
                return;
            } else {
                values.workState = 'finished';
                delete values.workEndTime;
                delete values.gardenWorkerId;
                e.record.set('data', values);
            }
            return e.next();
        });
        if (resetResponse) return e.json(200, resetResponse);
        return result;
    } finally {
        e.app = original;
    }
}, 'buildings');

// No record/account identifiers: diagnose shared SQLite writer contention only.
function timedTransaction(app, action, work, clock, log) {
    clock = clock || Date.now;
    log = log || function(line) { console.log(line); };
    const started = clock();
    let entered;
    let workMs;
    let ok = false;
    const phases = {};
    try {
        const result = app.runInTransaction(function(tx) {
            entered = clock();
            try { return work(tx, phases); }
            finally { workMs = clock() - entered; }
        });
        ok = true;
        return result;
    } finally {
        const totalMs = clock() - started;
        if (!ok || totalMs >= 250) {
            // Diagnostics must never turn a successful transaction into an error.
            try { log('[FishingTransactionTiming] ' + JSON.stringify({
                action:action, ok:ok, totalMs:totalMs,
                transactionWaitMs:entered === undefined ? null : entered-started,
                transactionWorkMs:workMs === undefined ? null : workMs,
                phases:phases,
            })); } catch (_) {}
        }
    }
}
// Recheck after acquiring the writer: another map request/cron may have advanced it.
function navigationDue(state, now) {
    return state.placement === 'water' && state.phase !== 'idle' &&
        Number(state.nextAt) > 0 && Number(state.nextAt) <= now;
}
module.exports={timedTransaction,navigationDue};

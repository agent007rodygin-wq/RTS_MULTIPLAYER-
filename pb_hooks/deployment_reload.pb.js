// Publish only an explicit reload signal. Frontend releases do not force
// every open client to rejoin at the same minute.
cronAdd('deployment-reload', '* * * * *', function () {
    var releaseTime;
    try {
        releaseTime = Number(toString($os.readFile('/opt/basingsecryptocity/reload-at')));
    } catch (_) {
        return;
    }
    if (!Number.isSafeInteger(releaseTime) || releaseTime <= 0 || releaseTime > Date.now()) return;

    $app.runInTransaction(function (tx) {
        var rows = tx.findRecordsByFilter('map_state', 'gameId = {:id} || id = {:id}', '', 1, 0, {id:'status'});
        if (!rows.length) return;
        var status = rows[0];
        var values = JSON.parse(status.getString('data') || '{}') || {};
        if (Number(values.forceReloadAt || 0) >= releaseTime) return;
        values.forceReloadAt = releaseTime;
        status.set('data', values);
        tx.save(status);
    });
});

// A sparse clan patch must preserve presentation fields omitted from its JSON.
onRecordUpdateRequest(function (e) {
    var body = e.requestInfo().body || {};
    if (body.data === undefined) return e.next();
    var original = e.app;
    try {
        return original.runInTransaction(function (tx) {
            e.app = tx;
            var current = tx.findRecordById('clans', e.record.id);
            var previous = JSON.parse(current.getString('data') || '{}') || {};
            var incoming = JSON.parse(e.record.getString('data') || '{}') || {};
            for (var field of ['avatarUrl', 'coverUrl', 'leaderName']) {
                if (!Object.prototype.hasOwnProperty.call(incoming, field) &&
                    Object.prototype.hasOwnProperty.call(previous, field)) {
                    incoming[field] = previous[field];
                }
            }
            if (Object.prototype.hasOwnProperty.call(incoming, 'membersCount')) {
                var clanId = current.getString('gameId') || current.id;
                var condition = 'clanId = {:id} || clanId = {:recordId} || (clanId = "" && (data.clanId = {:id} || data.clanId = {:numberId} || data.clanId = {:recordId}))';
                incoming.membersCount = tx.findRecordsByFilter('users', condition, '', 0, 0,
                    {id:clanId, recordId:current.id, numberId:Number(clanId) || -1}).length;
            }
            e.record.set('data', incoming);
            return e.next();
        });
    } finally {
        e.app = original;
    }
}, 'clans');

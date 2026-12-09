routerAdd('POST', '/api/basingse/police/deputies', function (e) {
    const { action, uid } = e.requestInfo().body || {};
    if ((action !== 'add' && action !== 'remove') || typeof uid !== 'string' || !uid) {
        return e.json(400, { message: 'Invalid deputy command.' });
    }

    let result;
    e.app.runInTransaction(function (tx) {
        const [election] = tx.findRecordsByFilter(
            'elections', 'gameId = {:id} || id = {:recordId}', '', 1, 0,
            { id: 'police', recordId: 'police000000000' }
        );
        if (!election) {
            result = { status: 404, body: { message: 'Police election not found.' } };
            return;
        }

        const data = JSON.parse(election.getString('data') || 'null') || {};
        const sheriffId = data.sheriffId === undefined ? election.getString('sheriffId') : data.sheriffId;
        if (sheriffId !== e.auth.id) {
            result = { status: 403, body: { message: 'Only the current sheriff can manage deputies.' } };
            return;
        }
        if (uid === sheriffId) {
            result = { status: 400, body: { message: 'The sheriff cannot be a deputy.' } };
            return;
        }

        const stored = data.deputies ?? JSON.parse(election.getString('deputies') || 'null');
        const deputies = Array.isArray(stored) ? stored : [];
        let next = deputies;
        if (action === 'add' && !deputies.includes(uid)) {
            if (deputies.length >= 6) {
                result = { status: 409, body: { message: 'The deputy limit has been reached.' } };
                return;
            }
            if (!tx.findRecordsByFilter('users', 'id = {:id}', '', 1, 0, { id: uid }).length) {
                result = { status: 404, body: { message: 'Player not found.' } };
                return;
            }
            next = [...deputies, uid];
        } else if (action === 'remove' && deputies.includes(uid)) {
            next = deputies.filter(id => id !== uid);
        }

        if (next !== deputies) {
            election.set('deputies', next);
            election.set('data', { ...data, deputies: next });
            tx.save(election);
        }
        result = { status: 200, body: { deputies: next } };
    });
    return e.json(result.status, result.body);
}, $apis.requireAuth('users'), $apis.bodyLimit(1024));

routerAdd('POST', '/api/basingse/building-sign', function (e) {
    const input = e.requestInfo().body || {};
    const editing = input.text !== undefined;
    const alignments = ['left', 'center', 'right'];
    if (typeof input.buildingId !== 'string' || !input.buildingId || input.buildingId.length > 100 ||
        (input.alignment !== undefined && (!editing || !alignments.includes(input.alignment))) ||
        (editing && (typeof input.text !== 'string' || input.text.length > 1000))) {
        throw new BadRequestError('INVALID_BUILDING_SIGN');
    }
    let result;
    e.app.runInTransaction(function (tx) {
        const [sign] = tx.findRecordsByFilter('buildings',
            'buildingId = "300" && (id = {:id} || gameId = {:id})', '', 1, 0, { id: input.buildingId });
        if (!sign) throw new NotFoundError('BUILDING_SIGN_NOT_FOUND');
        const owner = sign.getString('ownerId') === e.auth.id;
        const data = JSON.parse(sign.getString('data') || '{}') || {};
        if (editing) {
            if (!owner) throw new ForbiddenError('BUILDING_SIGN_FORBIDDEN');
            const playerData = JSON.parse(e.auth.getString('data') || '{}') || {};
            if (Math.max(Number(e.auth.get('banEndTime')) || 0, Number(playerData.banEndTime) || 0) > Date.now()) {
                throw new ForbiddenError('BUILDING_SIGN_FORBIDDEN');
            }
            data.signText = input.text.trim();
            if (input.alignment !== undefined) data.signAlignment = input.alignment;
            sign.set('data', data);
            tx.save(sign);
        }
        result = { text: typeof data.signText === 'string' ? data.signText : '', editable: owner,
            alignment: alignments.includes(data.signAlignment) ? data.signAlignment : 'center' };
    });
    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(8192));

// Other building actions can send an older copy of the metadata.
onRecordUpdateRequest(function (e) {
    if (Number(e.record.get('buildingId')) !== 300 || (e.requestInfo().body || {}).data === undefined) return e.next();
    const original = e.app;
    try {
        return original.runInTransaction(function (tx) {
            e.app = tx;
            const live = tx.findRecordById('buildings', e.record.id);
            const saved = JSON.parse(live.getString('data') || '{}') || {};
            const incoming = JSON.parse(e.record.getString('data') || '{}') || {};
            if (typeof saved.signText === 'string') incoming.signText = saved.signText;
            else delete incoming.signText;
            if (typeof saved.signAlignment === 'string') incoming.signAlignment = saved.signAlignment;
            else delete incoming.signAlignment;
            e.record.set('data', incoming);
            return e.next();
        });
    } finally {
        e.app = original;
    }
}, 'buildings');

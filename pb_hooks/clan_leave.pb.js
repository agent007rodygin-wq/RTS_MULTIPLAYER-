routerAdd('POST', '/api/basingse/clan/leave', function (e) {
    var body = e.requestInfo().body || {};
    var expected = String(body.clanId || '');
    if (!/^\d{1,20}$/.test(expected)) throw new BadRequestError('INVALID_CLAN');
    var tools = require(__hooks + '/clan_voice_utils.js');
    var result = {clanId:expected};
    e.app.runInTransaction(function (tx) {
        var actor = tx.findRecordById('users', e.auth.id);
        var clan;
        try { clan = tools.resolveUserClan(tx, actor); }
        catch (error) {
            if (String(error.message) === 'NOT_IN_CLAN') return;
            throw error;
        }
        if (clan.clanId !== expected) throw new BadRequestError('CLAN_CHANGED');
        var record = clan.clanRecord;
        var data = tools.parseRecordJson(record, 'data', {});
        var members = tx.findRecordsByFilter('users', 'clanId = {:id} || clanId = {:recordId} || (clanId = "" && (data.clanId = {:id} || data.clanId = {:numericId} || data.clanId = {:recordId}))', '+created,+id', 0, 0,
            {id:expected,numericId:Number(expected),recordId:record.id}).filter(function (row) { return row.id !== actor.id; });
        function writeMember(user, clanId, rank, permissions) {
            var profile = tools.parseRecordJson(user, 'data', {});
            profile.clanId = clanId || null;
            profile.rank = rank;
            profile.clanPermissions = permissions;
            user.set('clanId', clanId);
            user.set('rank', rank);
            user.set('clanPermissions', permissions);
            user.set('data', profile);
            tx.save(user);
        }
        if (clan.isLeader) {
            members.sort(function (a, b) {
                function rank(row) { return Number(tools.parseRecordJson(row, 'data', {}).rank ?? row.get('rank')) || 0; }
                return rank(b) - rank(a);
            });
            var successor = members[0];
            var leaderId = successor ? successor.id : '';
            record.set('leaderId', leaderId);
            data.leaderId = leaderId;
            data.leaderUid = leaderId;
            data.leaderName = successor ? successor.getString('name') : '';
            if (successor) writeMember(successor, expected, 5, {canInvite:true,canGrantStars:true});
            else data.isPublic = false;
            result.leaderId = leaderId;
            result.leaderName = data.leaderName;
            result.isPublic = data.isPublic !== false;
        }
        data.membersCount = members.length;
        result.membersCount = members.length;
        record.set('data', data);
        tx.save(record);
        writeMember(actor, '', 0, {canInvite:false,canGrantStars:false});
        var profiles = tx.findRecordsByFilter('leaderboard_profiles', 'userId = {:uid}', '', 0, 0, {uid:actor.id});
        for (var profile of profiles) {
            profile.set('clanId', '');
            tx.save(profile);
        }
    });
    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(1024));

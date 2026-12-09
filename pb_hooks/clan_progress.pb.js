routerAdd('POST', '/api/basingse/clan/progress-settings', function (e) {
    var body = e.requestInfo().body || {};
    var tools = require(__hooks + '/clan_voice_utils.js');
    var result;
    e.app.runInTransaction(function (tx) {
        var actor = tx.findRecordById('users', e.auth.id);
        var clan;
        try { clan = tools.resolveUserClan(tx, actor); }
        catch (_) { throw new ForbiddenError('CLAN_MEMBERSHIP_REQUIRED'); }
        if (String(body.clanId) !== clan.clanId) throw new ForbiddenError('CLAN_MEMBERSHIP_REQUIRED');
        var data = tools.parseRecordJson(clan.clanRecord, 'data', {});
        if (body.action === 'add-slot') {
            if (!clan.isLeader) throw new ForbiddenError('CLAN_LEADER_REQUIRED');
            var capacity = Math.max(10, Number(data.memberCapacity) || 0, Number(data.membersCount) || 0);
            data.memberCapacity = capacity + 1;
            clan.clanRecord.set('data', data);
            tx.save(clan.clanRecord);
            result = { memberCapacity: data.memberCapacity };
            return;
        }
        if (body.action !== 'rank' || typeof body.uid !== 'string' ||
            !Number.isInteger(body.rank) || body.rank < 0 || body.rank > 5) {
            throw new BadRequestError('INVALID_CLAN_ACTION');
        }
        var account = tools.parseRecordJson(actor, 'data', {});
        var level = Number(actor.get('level') || account.level || 0);
        if (!clan.isLeader && level < Number(data.starGrantPermissionLevel ?? 5)) {
            throw new ForbiddenError('CLAN_RANK_FORBIDDEN');
        }
        var member = tx.findRecordById('users', body.uid);
        var memberClan;
        try { memberClan = tools.resolveUserClan(tx, member); }
        catch (_) { throw new ForbiddenError('CLAN_RANK_FORBIDDEN'); }
        if (memberClan.clanRecord.id !== clan.clanRecord.id || member.id === actor.id ||
            member.id === clan.leaderId) throw new ForbiddenError('CLAN_RANK_FORBIDDEN');
        var memberData = tools.parseRecordJson(member, 'data', {});
        memberData.rank = body.rank;
        member.set('data', memberData);
        tx.save(member);
        result = { rank: body.rank };
    });
    return e.json(200, result);
}, $apis.requireAuth('users'), $apis.bodyLimit(2048));

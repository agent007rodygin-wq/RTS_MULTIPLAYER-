function addCoins(record, data, amount) {
    var clanId = Number(record.get('clanId') || data.clanId);
    if (!Number.isSafeInteger(clanId) || clanId <= 0 || !Number.isSafeInteger(amount) || amount <= 0) return;
    var key = clanId + ':coins';
    var totals = data.clanContributions || {};
    totals[key] = Math.max(0, Number(totals[key]) || 0) + amount;
    data.clanContributions = totals;
}
function applyAccountPatch(tx, current, record, previousData, nextData, body) {
    var previousClan = String(current.get('clanId') || previousData.clanId || '');
    var incomingClan = String(record.get('clanId') || nextData.clanId || '');
    if (Object.prototype.hasOwnProperty.call(body, 'clanId') && incomingClan &&
        incomingClan !== '0' && incomingClan !== previousClan) {
        var clan = tx.findFirstRecordByFilter('clans', 'gameId = {:clan} || id = {:clan}', {clan:incomingClan});
        var clanData = JSON.parse(clan.getString('data') || '{}') || {};
        var capacity = Math.max(10, Number(clanData.memberCapacity) || 0);
        var members = tx.findRecordsByFilter('users', 'clanId = {:clan}', '', capacity, 0, {clan:incomingClan});
        if (members.length >= capacity && String(clan.get('leaderId') || clanData.leaderUid || '') !== current.id) {
            throw new BadRequestError('В клане нет свободных мест.');
        }
    }
    if (incomingClan === previousClan && previousData.rank !== undefined) nextData.rank = previousData.rank;
    if (previousData.clanContributions) nextData.clanContributions = previousData.clanContributions;
    else delete nextData.clanContributions;
    var deltas = body._clanContributionDeltas || {};
    if (!/^\d+$/.test(previousClan) || previousClan === '0') return;
    var xp = deltas[previousClan + ':xp'];
    var coins = deltas[previousClan + ':coins'];
    if (Number.isSafeInteger(coins) && coins > 0 &&
        (body._economyOperation === 'theft.reward' || body._economyOperation === 'resources.batch') &&
        coins <= Number(record.get('gold')) - Number(current.get('gold'))) addCoins(current, nextData, coins);
    if (Number.isSafeInteger(xp) && xp > 0 && xp <= Number(record.get('glory')) - Number(current.get('glory'))) {
        var totals = nextData.clanContributions || {};
        var key = previousClan + ':xp';
        totals[key] = Math.max(0, Number(totals[key]) || 0) + xp;
        nextData.clanContributions = totals;
    }
}
module.exports = {addCoins:addCoins,applyAccountPatch:applyAccountPatch};

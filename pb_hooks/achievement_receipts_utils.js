// Achievement receipts belong to the server. Ordinary profile JSON saves may
// contain a snapshot taken before a reward transaction committed.
function parseData(record, allowEmpty) {
    var raw;
    if (typeof record.getString === 'function') {
        var json = record.getString('data');
        raw = json ? JSON.parse(json) : {};
    } else {
        raw = record.get('data') || {};
        if (typeof raw === 'string') raw = JSON.parse(raw);
        else raw = JSON.parse(JSON.stringify(raw));
    }
    if (allowEmpty && raw === null) return {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('User data must be a JSON object');
    }
    return raw;
}
function receipts(data) {
    var list = Array.isArray(data.claimedAchievements) ? data.claimedAchievements : [];
    return list.filter(function(id, index) { return typeof id === 'string' && list.indexOf(id) === index; });
}
function protectReceipts(current, incoming, allowServerAdditions) {
    var previous = parseData(current, true);
    var next = parseData(incoming);
    var paid = receipts(previous);
    if (allowServerAdditions) {
        receipts(next).forEach(function(id) { if (paid.indexOf(id) < 0) paid.push(id); });
    }
    next.claimedAchievements = paid;
    // The real column owns currency; stale JSON must never shadow it on load.
    next.rubies = Number(incoming.get('rubies') || 0);
    incoming.set('data', next);
}
module.exports = { protectReceipts: protectReceipts };

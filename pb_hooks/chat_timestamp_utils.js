// Server receipt time keeps incorrect client clocks from pinning chat messages.
function decodeUtf8(raw) {
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw)) {
        try {
            return decodeURIComponent(raw.map(function(byte) {
                return '%' + ('0' + Number(byte).toString(16)).slice(-2);
            }).join(''));
        } catch (_) {
            var out = '';
            for (var i = 0; i < raw.length; i++) out += String.fromCharCode(Number(raw[i]));
            return out;
        }
    }
    return '';
}

function normalizeChatTimestamp(record, now, isCreate) {
    var data = null;
    try {
        var str = record.getString('data');
        if (str) data = JSON.parse(str);
    } catch (_) {}
    if (!data) {
        try {
            var raw = record.get('data');
            if (raw) {
                if (typeof raw === 'object' && !Array.isArray(raw)) data = raw;
                else {
                    var decoded = decodeUtf8(raw);
                    if (decoded) data = JSON.parse(decoded);
                }
            }
        } catch (_) {}
    }
    var column = Number(record.get('timestamp'));
    var nested = data && typeof data === 'object' ? Number(data.timestamp) : 0;
    if (isCreate || column > now || nested > now) {
        record.set('timestamp', now);
        if (data && typeof data === 'object' && !Array.isArray(data)) {
            data.timestamp = now;
            record.set('data', data);
        }
    }
}
module.exports = { normalizeChatTimestamp: normalizeChatTimestamp };

// User PATCH records may have been parsed before another transaction committed.
// Re-read on the write connection and compare only fields the caller intends to change.
var columns = ['gold', 'rubies', 'energy', 'level', 'glory', 'reputation', 'inventory'];
var own = function(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); };

function readObject(record, field) {
    var raw = record.getString(field);
    var parsed = raw && JSON.parse(raw);
    if (parsed == null || raw === '') return null;
    if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid saved ' + field);
    return parsed;
}

function sameInventory(first, second) {
    if (!first || !second || typeof first !== 'object' || typeof second !== 'object' ||
        Array.isArray(first) || Array.isArray(second)) return false;
    var keys = Object.keys(first);
    return keys.length === Object.keys(second).length && keys.every(function(key) {
        return own(second, key) && first[key] === second[key];
    });
}

function guard(current, record, body, admin, reject) {
    var beforeData = readObject(current, 'data') || {};
    var nextData = own(body, 'data') ? readObject(record, 'data') || {} : beforeData;
    var expected = body._economyBefore || {};
    var deltas = body._economyDelta || {};
    var changed = false;
    columns.forEach(function(field) {
        var inventory = field === 'inventory';
        var oldValue = inventory ? readObject(current, field) || beforeData.inventory || {} : current.get(field);
        var equal = inventory ? sameInventory : function(a, b) { return a === b; };
        var value = oldValue;
        if (own(body, field)) {
            value = inventory ? readObject(record, field) : record.get(field);
            if (inventory ? !value : typeof value !== 'number' || !Number.isFinite(value)) return reject(field, 'invalid_value', oldValue, value);
            if (!admin) {
                var invalidAmount = inventory
                    ? Object.keys(value).some(function(key) {
                        return value[key] !== oldValue[key] && (!Number.isFinite(value[key]) || value[key] < 0);
                    })
                    : value < 0 && value !== oldValue;
                if (invalidAmount) return reject(field, 'invalid_value', oldValue, value);
                if (own(expected, field)) {
                    if (!equal(expected[field], oldValue)) return reject(field, 'stale_balance', oldValue, value);
                } else if (!equal(value, oldValue)) {
                    return reject(field, 'missing_precondition', oldValue, value);
                }
                if (field === 'level' && value < oldValue) return reject(field, 'level_downgrade', oldValue, value);
                var starterBalance = (field === 'rubies' && value <= 10) || (field === 'gold' && value <= 100);
                if (starterBalance && value < oldValue && deltas[field] !== value - oldValue) {
                    return reject(field, 'starter_reset', oldValue, value);
                }
            }
            changed = changed || !equal(value, oldValue);
        } else if (own(expected, field)) {
            return reject(field, 'missing_value', oldValue, null);
        }
        record.set(field, inventory ? JSON.stringify(value) : value);
        nextData[field] = value;
    });
    record.set('data', JSON.stringify(nextData));
    return changed;
}
module.exports = { guard: guard };

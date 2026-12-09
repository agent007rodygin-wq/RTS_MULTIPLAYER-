// Avatars are resolved from player profiles. Old notifications may still use
// their snapshot, so only strip inline copies from ordinary mail responses.
onRecordEnrich(function(e) {
    var raw = e.record.getString('data');
    if (raw && raw.indexOf('"senderAvatar"') !== -1) {
        var data = JSON.parse(raw);
        if (data && typeof data.senderAvatar === 'string' && data.senderAvatar.indexOf('data:image/') === 0 &&
            !data.isFriendAddedNotice && String(e.record.get('text') || data.text || '').indexOf('добавил вас в друзья') === -1) {
            delete data.senderAvatar;
            e.record.set('data', data);
        }
    }
    return e.next();
}, 'private_messages');

onRecordCreate(function (e) {
    require(__hooks + '/chat_timestamp_utils.js').normalizeChatTimestamp(e.record, Date.now(), true);
    e.next();
}, 'chat_messages');
onRecordUpdate(function (e) {
    require(__hooks + '/chat_timestamp_utils.js').normalizeChatTimestamp(e.record, Date.now(), false);
    e.next();
}, 'chat_messages');

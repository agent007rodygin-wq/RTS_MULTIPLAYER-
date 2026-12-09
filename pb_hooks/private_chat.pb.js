routerAdd('POST', '/api/basingse/private-chat/edit', function(e) {
    var body = e.requestInfo().body || {};
    try {
        require(__hooks + '/private_chat_utils.js').editMessage($app, e.auth.id, String(body.messageId || ''), body.text);
        return e.json(200, {success: true});
    } catch (err) {
        var code = String(err.message || err);
        var status = code === 'FORBIDDEN' ? 403 : code === 'NOT_FOUND' ? 404 : code === 'BAD_REQUEST' ? 400 : 500;
        return e.json(status, {success: false, error: status === 500 ? 'EDIT_FAILED' : code});
    }
}, $apis.requireAuth('users'));
routerAdd('POST', '/api/basingse/private-chat/delete', function(e) {
    var auth = e.auth;
    if (!auth) {
        var headers = e.requestInfo().headers || {};
        var token = String(headers.authorization || headers.Authorization || '').replace(/^Bearer\s+/i, '');
        if (token) { try { auth = $app.findAuthRecordByToken(token); } catch (_) {} }
    }
    if (!auth || auth.collection().name !== 'users') return e.json(401, {success:false, error:'UNAUTHORIZED'});
    var body = e.requestInfo().body || {};
    try {
        require(__hooks + '/private_chat_utils.js').mutateMessage($app, auth.id, String(body.messageId || ''), String(body.scope || ''));
        return e.json(200, {success:true});
    } catch (err) {
        var code = String(err.message || err);
        var status = code === 'FORBIDDEN' ? 403 : code === 'NOT_FOUND' ? 404 : code === 'BAD_REQUEST' ? 400 : 500;
        return e.json(status, {success:false, error:status === 500 ? 'DELETE_FAILED' : code});
    }
});
// Ordinary read/reaction PATCHes must not clear server-owned hiding metadata
// or change who is allowed to delete a message.
onRecordUpdateRequest(function(e) {
    var originalApp = e.app;
    originalApp.runInTransaction(function(tx) {
        e.app = tx;
        var current = tx.findRecordById('private_messages', e.record.id);
        var utils = require(__hooks + '/private_chat_utils.js');
        var previous = utils.parseData(current);
        var next = utils.parseData(e.record);
        next.hiddenFor = Array.isArray(previous.hiddenFor) ? previous.hiddenFor : [];
        ['senderId','recipientId','text'].forEach(function(key) {
            e.record.set(key, current.get(key));
        });
        ['senderId','receiverId','recipientId','participants','chatId','text','message'].forEach(function(key) {
            if (Object.prototype.hasOwnProperty.call(previous, key)) next[key] = previous[key];
            else delete next[key];
        });
        e.record.set('data', next);
        e.next();
    });
    e.app = originalApp;
}, 'private_messages');
// Protect the native deletion API as well as the custom action.
onRecordDeleteRequest(function(e) {
    var data = require(__hooks + '/private_chat_utils.js').parseData(e.record);
    var sender = String(e.record.get('senderId') || data.senderId || '');
    if (!e.auth || e.auth.id !== sender) throw new ForbiddenError('Only the sender can delete this message.');
    e.next();
}, 'private_messages');

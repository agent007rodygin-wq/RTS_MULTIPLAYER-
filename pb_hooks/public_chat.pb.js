routerAdd('POST', '/api/basingse/public-chat/delete', function(e) {
    var auth = e.auth;
    if (!auth) {
        var headers = e.requestInfo().headers || {};
        var token = String(headers.authorization || headers.Authorization || '').replace(/^Bearer\s+/i, '');
        if (token) { try { auth = $app.findAuthRecordByToken(token); } catch (_) {} }
    }
    if (!auth || auth.collection().name !== 'users') return e.json(401, {success:false, error:'UNAUTHORIZED'});
    var body = e.requestInfo().body || {};
    try {
        require(__hooks + '/public_chat_utils.js').mutateMessage($app, auth.id, String(body.messageId || ''), String(body.scope || ''));
        return e.json(200, {success:true});
    } catch (err) {
        var code = String(err.message || err);
        var status = code === 'FORBIDDEN' ? 403 : code === 'NOT_FOUND' ? 404 : code === 'BAD_REQUEST' ? 400 : 500;
        return e.json(status, {success:false, error:status === 500 ? 'DELETE_FAILED' : code});
    }
});
// Request hooks coexist with timestamp lifecycle hooks and internal server notices.
onRecordCreateRequest(function(e) {
    if (!e.auth || e.auth.collection().name !== 'users') throw new ForbiddenError('Player authentication required.');
    require(__hooks + '/public_chat_utils.js').protectCreate(e.record, e.auth.id);
    e.next();
}, 'chat_messages');
onRecordUpdateRequest(function(e) {
    var originalApp = e.app;
    try {
        originalApp.runInTransaction(function(tx) {
            e.app = tx;
            var current = tx.findRecordById('chat_messages', e.record.id);
            require(__hooks + '/public_chat_utils.js').protectUpdate(e.record, current);
            e.next();
        });
    } finally { e.app = originalApp; }
}, 'chat_messages');
onRecordDeleteRequest(function(e) {
    var utils = require(__hooks + '/public_chat_utils.js');
    if (!e.auth || e.auth.collection().name !== 'users' || !utils.canDeleteMessage(e.record, e.auth.id, Date.now())) throw new ForbiddenError('Only the sender can delete this message.');
    e.next();
}, 'chat_messages');

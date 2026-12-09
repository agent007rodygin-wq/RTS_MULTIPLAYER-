import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateReactionNotifications as create, reconcilePrivateReactionNotifications as reconcile, markPrivateReactionViewed as viewed } from '../../src/game/chat/privateReactionNotifications.js';
const msg = (id, reactions = {}, senderId = 'me') => ({id, senderId, reactions});
test('history is silent; two changed messages count once each and clicks consume one', () => {
 let s = reconcile(create(), [msg('a',{heart:['them']}),msg('b')], 'me');
 assert.deepEqual(s.pendingIds, []);
 s = reconcile(s, [msg('a',{heart:['them','other']}),msg('b',{smile:['them']})], 'me');
 assert.deepEqual(s.pendingIds, ['a','b']);
 s = viewed(s,'a');
 assert.deepEqual(s.pendingIds,['b']);
 s = reconcile(s,[msg('a',{heart:['them','other']}),msg('b',{smile:['them']})],'me');
 assert.deepEqual(s.pendingIds,['b']);
 s = viewed(s,'b');
 assert.deepEqual(s.pendingIds,[]);
});
test('own and incoming reactions ignored; replacement and re-add wake a message', () => {
 let s = reconcile(create(),[msg('a'),msg('b',{},'them')],'me');
 s = reconcile(s,[msg('a',{heart:['me']}),msg('b',{heart:['them']},'them')],'me');
 assert.deepEqual(s.pendingIds,[]);
 s = reconcile(s,[msg('a',{heart:['them']})],'me');
 assert.deepEqual(s.pendingIds,['a']);
 s = viewed(s,'a');
 s = reconcile(s,[msg('a',{smile:['them']})],'me');
 assert.deepEqual(s.pendingIds,['a']);
 s = reconcile(s,[msg('a')],'me');
 assert.deepEqual(s.pendingIds,[]);
 s = reconcile(s,[msg('a',{smile:['them']})],'me');
 assert.deepEqual(s.pendingIds,['a']);
});
test('window snapshots and persisted restoration preserve pending and baseline', () => {
 let s = reconcile(create(),[msg('a'),msg('b')],'me');
 s = reconcile(s,[msg('a',{heart:['them']})],'me');
 s = create(JSON.parse(JSON.stringify(s)));
 s = reconcile(s,[msg('b'),msg('old',{heart:['them']})],'me');
 assert.deepEqual(s.pendingIds,['a']);
 s = reconcile(s,[msg('a',{heart:['them']}),msg('b')],'me');
 assert.deepEqual(s.pendingIds,['a']);
 s = reconcile(s,[msg('b')],'me',{fullSnapshot:true});
 assert.deepEqual(s.pendingIds,[]);
});
test('metadata bounded, pending prioritized; inputs remain unchanged', () => {
 const s = reconcile(create(),[msg('a'),msg('b')],'me');
 const frozen = JSON.stringify(s);
 let next = reconcile(s,[msg('a',{heart:['them']}),msg('c'),msg('d')],'me',{limit:2});
 assert.equal(JSON.stringify(s),frozen);
 assert.equal(next.entries.length,2);
 assert.deepEqual(next.pendingIds,['a']);
 next = viewed(next,'missing');
 assert.deepEqual(next.pendingIds,['a']);
 assert.deepEqual(create({version:2}).entries,[]);
});
test('identical polls, own-only changes and absent acknowledgements retain identity', () => {
 const s = reconcile(create(),[msg('a',{heart:['them']}),msg('b')],'me');
 assert.equal(reconcile(s,[msg('a',{heart:['them']})],'me'),s);
 assert.equal(reconcile(s,[msg('a',{heart:['them','me']}),msg('b')],'me'),s);
 assert.equal(viewed(s,'missing'),s);
});

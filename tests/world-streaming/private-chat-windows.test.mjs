import test from 'node:test';import assert from 'node:assert/strict';
import {conversationKey,openChatWindow,setChatWindowCollapsed,closeChatWindow,isMessageInConversation,countUnread,getMinimizedSlot,isChatOpenRequestForUser} from '../../src/game/chat/privateChatWindows.js';
import {normalizeAppearance,chatSurfaceStyle} from '../../src/game/chat/privateChatAppearance.js';
const a={targetId:'a',chatId:'a_self',mode:'mail',anonymous:false},b={...a,targetId:'b',chatId:'b_self'},c={...a,targetId:'c',chatId:'c_self'};
test('multiple minimized conversations persist while another opens and existing chat restores',()=>{
 let w=openChatWindow([],a);const key=conversationKey(a);w=setChatWindowCollapsed(w,key,true);w=openChatWindow(w,b);w=setChatWindowCollapsed(w,conversationKey(b),true);w=openChatWindow(w,c);
 assert.equal(w.length,3);assert.equal(w.filter(x=>!x.collapsed).length,1);assert.equal(w[0].key,key);
 w=openChatWindow(w,a);assert.equal(w.length,3);assert.equal(w.find(x=>!x.collapsed).key,key);assert.equal(closeChatWindow(w,conversationKey(b)).length,2);
});
test('mail and anonymous windows do not share unread counts or recipients',()=>{
 const messages=[{senderId:'a',receiverId:'self',read:false,messageType:'mail'},{senderId:'a',receiverId:'self',read:false,messageType:'private',chatId:'a_self_anon'},{senderId:'self',receiverId:'a',read:false},{senderId:'a',recipientId:'self',read:false},{senderId:'a',receiverId:'self',read:true}];
 assert.equal(countUnread(messages,a,'self'),2);assert.equal(countUnread(messages,{...a,mode:'private',anonymous:true,chatId:'a_self_anon'},'self'),1);
 assert.equal(isMessageInConversation(messages[0],b,'self'),false);
 assert.notEqual(conversationKey(a),conversationKey({...a,mode:'private',anonymous:true}));
});
test('compact slots stay within viewport and appearance never fades text or blurs minimized windows',()=>{
 for(const size of [[1280,720],[390,310]])for(let i=0;i<3;i++){const p=getMinimizedSlot(i,...size);assert.ok(p.x>=8&&p.x<=size[0]-8);assert.ok(p.y>=8&&p.y<=size[1]-70);}
 assert.deepEqual(normalizeAppearance({opacity:NaN,blur:100}),{opacity:.94,blur:16});
 const style=chatSurfaceStyle({opacity:.3,blur:8},false);assert.equal(style.opacity,undefined);assert.equal(style.backdropFilter,'blur(8px)');assert.equal(chatSurfaceStyle({opacity:.3,blur:8},true).backdropFilter,'none');
});

test('account switch cannot replay old open request and legacy mail IDs share one window',()=>{assert.equal(isChatOpenRequestForUser('new','old'),false);assert.equal(isChatOpenRequestForUser(null,'old'),false);assert.equal(isChatOpenRequestForUser('self','self'),true);assert.equal(conversationKey(a),conversationKey({...a,chatId:'legacy-mail-thread'}));assert.notEqual(conversationKey({...a,mode:'private',chatId:'thread1_anon'}),conversationKey({...a,mode:'private',chatId:'thread2_anon'}));});
